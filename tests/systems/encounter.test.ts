import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import type { GameState, RoomEncounterDef } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { dropItem } from '../../src/systems/InventorySystem';
import {
  ENCOUNTER_COOLDOWN,
  VIRTUAL_STEP_MS,
  encounterCooldown,
  pickWeighted,
  resetEncounterCooldown,
  rollEncounter,
  virtualSteps,
} from '../../src/systems/EncounterSystem';
import { content } from '../helpers';

function step(
  state: GameState,
  encounter: RoomEncounterDef | undefined,
  db: Awaited<ReturnType<typeof content>>,
  roomId: string,
) {
  return rollEncounter(state, encounter, db.encounters, Rng.fromState(state.rngState), roomId);
}

function signature(monsters: string[]): string {
  return [...monsters].sort().join('+');
}

describe('EncounterSystem', () => {
  it('counts cooldown down without drawing from Rng, then sets 20 after an encounter', async () => {
    const db = await content();
    const encounter: RoomEncounterDef = { chancePercent: 100 };
    const base: GameState = {
      ...createNewGame(db, 42),
      counters: { truth_count: 0, encounter_cooldown: 2 },
    };

    const first = step(base, encounter, db, 'hall');
    expect(first.monsters).toBeNull();
    expect(first.state.counters.encounter_cooldown).toBe(1);
    expect(first.state.rngState).toBe(base.rngState);
    expect('encounter_steps' in first.state.counters).toBe(false);

    const second = step(first.state, encounter, db, 'hall');
    expect(second.monsters).toBeNull();
    expect(second.state.counters.encounter_cooldown).toBe(0);
    expect(second.state.rngState).toBe(base.rngState);

    const hit = step(second.state, encounter, db, 'hall');
    expect(hit.monsters).not.toBeNull();
    expect(hit.monsters?.length ?? 0).toBeGreaterThan(0);
    expect(hit.state.counters.encounter_cooldown).toBe(ENCOUNTER_COOLDOWN);
    expect('encounter_steps' in hit.state.counters).toBe(false);
    expect(hit.state.counters).toEqual({ truth_count: 0, encounter_cooldown: ENCOUNTER_COOLDOWN });
    for (const monsterId of hit.monsters ?? []) {
      expect(db.monsters.some((monster) => monster.id === monsterId)).toBe(true);
    }

    const cooling = step(hit.state, encounter, db, 'hall');
    expect(cooling.monsters).toBeNull();
    expect(cooling.state.counters.encounter_cooldown).toBe(ENCOUNTER_COOLDOWN - 1);
    expect(cooling.state.rngState).toBe(hit.state.rngState);
  });

  it('does not spend Rng for 0% chance or failed room conditions', async () => {
    const db = await content();
    const state = createNewGame(db, 7);

    const zero = step(state, { chancePercent: 0 }, db, 'hall');
    expect(zero.monsters).toBeNull();
    expect(zero.state.rngState).toBe(state.rngState);
    expect(encounterCooldown(zero.state)).toBe(0);

    const gated: RoomEncounterDef = { chancePercent: 100, when: [{ flag: 'gate_open' }] };
    const blocked = step(state, gated, db, 'hall');
    expect(blocked.monsters).toBeNull();
    expect(blocked.state.rngState).toBe(state.rngState);
    expect(encounterCooldown(blocked.state)).toBe(0);

    const opened: GameState = { ...state, flags: { gate_open: true } };
    const allowed = step(opened, gated, db, 'hall');
    expect(allowed.monsters).not.toBeNull();
    expect(allowed.state.counters.encounter_cooldown).toBe(ENCOUNTER_COOLDOWN);
  });

  it('evaluates encounter.when with the shared group scope without room floor', async () => {
    const db = await content();
    const gated: RoomEncounterDef = { chancePercent: 100, when: [{ groupHasItem: 'lighter' }] };

    const state = createNewGame(db, 1);
    const carried = step(state, gated, db, 'hall');
    expect(carried.monsters).not.toBeNull();

    const dropped = dropItem(state, 'lev', 'lighter');
    if (!dropped.ok) throw new Error('drop');
    const withFloor = step(dropped.state, gated, db, 'hall');
    expect(withFloor.monsters).toBeNull();
    expect(withFloor.state.rngState).toBe(dropped.state.rngState);

    const without = {
      ...createNewGame(db, 1),
      floorItems: {},
      heroes: createNewGame(db, 1).heroes.map((hero) => (hero.id === 'lev' ? { ...hero, uniqueItem: null } : hero)),
    };
    const missing = step(without, gated, db, 'hall');
    expect(missing.monsters).toBeNull();
    expect(missing.state.rngState).toBe(without.rngState);

    const fromBag = step({ ...without, storyBag: ['lighter'] }, gated, db, 'hall');
    expect(fromBag.monsters).not.toBeNull();
  });

  it('picks a weighted random encounter for the room from encounters.json deterministically', async () => {
    const db = await content();
    const encounter: RoomEncounterDef = { chancePercent: 100 };
    const pool = db.encounters.filter((entry) => entry.kind === 'random' && entry.rooms.includes('hall'));
    const ids = new Set(pool.map((entry) => entry.id));
    expect(ids.size).toBeGreaterThan(1);

    const a = step(createNewGame(db, 123), encounter, db, 'hall');
    const b = step(createNewGame(db, 123), encounter, db, 'hall');
    expect(a.monsters).toEqual(b.monsters);
    expect(a.state.rngState).toBe(b.state.rngState);
    expect(a.monsters).not.toBeNull();

    const signatures = new Set(pool.map((entry) => signature(entry.enemies.flatMap((enemy) => Array(enemy.count).fill(enemy.monsterId)))));
    expect(signatures.has(signature(a.monsters ?? []))).toBe(true);

    const counts = new Map<string, number>();
    const seeds = 900;
    for (let seed = 1; seed <= seeds; seed += 1) {
      const rolled = step(createNewGame(db, seed), encounter, db, 'hall');
      const key = signature(rolled.monsters ?? []);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect([...counts.values()].reduce((sum, value) => sum + value, 0)).toBe(seeds);
    // Hall weights are 3 / 3 / 2 / 1: the 1-weight pair must be rarest.
    const soot = counts.get('soot') ?? 0;
    const draft = counts.get('draft') ?? 0;
    const shard = counts.get('shard') ?? 0;
    const pair = counts.get('draft+soot') ?? 0;
    expect(soot).toBeGreaterThan(pair * 2);
    expect(draft).toBeGreaterThan(pair * 2);
    expect(shard).toBeGreaterThan(pair);
    expect(pair).toBeGreaterThan(0);
  });

  it('never picks scripted/boss encounters or encounters from another room', async () => {
    const db = await content();
    const encounter: RoomEncounterDef = { chancePercent: 100 };
    const hallMonsters = new Set(
      db.encounters
        .filter((entry) => entry.kind === 'random' && entry.rooms.includes('hall'))
        .flatMap((entry) => entry.enemies.map((enemy) => enemy.monsterId)),
    );
    for (let seed = 1; seed <= 50; seed += 1) {
      const rolled = step(createNewGame(db, seed), encounter, db, 'hall');
      for (const monsterId of rolled.monsters ?? []) expect(hallMonsters.has(monsterId)).toBe(true);
    }

    const atelier = step(createNewGame(db, 1), encounter, db, 'atelier');
    expect(atelier.monsters).toBeNull();
    expect(encounterCooldown(atelier.state)).toBe(0);
  });

  it('maps weighted rolls exactly from the Rng sequence', async () => {
    const db = await content();
    const pool = db.encounters.filter((entry) => entry.kind === 'random' && entry.rooms.includes('hall'));
    const total = pool.reduce((sum, entry) => sum + (entry.weight ?? 1), 0);
    const expectedId = (probe: Rng): string | undefined => {
      let roll = probe.int(1, total);
      for (const entry of pool) {
        roll -= entry.weight ?? 1;
        if (roll <= 0) return entry.id;
      }
      return pool[pool.length - 1]?.id;
    };
    for (let seed = 1; seed <= 100; seed += 1) {
      const picked = expectedId(new Rng(seed));
      expect(pickWeighted(pool, new Rng(seed)).id).toBe(picked);

      const rollProbe = new Rng(seed);
      rollProbe.nextU32(); // the 100% room chance roll
      const expectedRolled = expectedId(rollProbe);
      const rolled = rollEncounter(createNewGame(db, seed), { chancePercent: 100 }, db.encounters, new Rng(seed), 'hall');
      const expectedDef = pool.find((entry) => entry.id === expectedRolled);
      expect(rolled.monsters).toEqual(
        expectedDef ? expectedDef.enemies.flatMap((enemy) => Array(enemy.count).fill(enemy.monsterId)) : null,
      );
    }
  });

  it('resets the cooldown to 20 after any battle', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    const reset = resetEncounterCooldown({ ...state, counters: { truth_count: 2, encounter_cooldown: 3 } });
    expect(reset.counters).toEqual({ truth_count: 2, encounter_cooldown: ENCOUNTER_COOLDOWN });
    expect(encounterCooldown(reset)).toBe(ENCOUNTER_COOLDOWN);
    expect('encounter_steps' in reset.counters).toBe(false);
  });

  it('runs virtual steps for interruptible long actions every 800 ms', async () => {
    const db = await content();
    const encounter: RoomEncounterDef = { chancePercent: 100 };
    const base = createNewGame(db, 5);

    const partial = virtualSteps(
      { ...base, counters: { truth_count: 0, encounter_cooldown: 0 } },
      encounter,
      db.encounters,
      Rng.fromState(base.rngState),
      'hall',
      VIRTUAL_STEP_MS - 100,
    );
    expect(partial.steps).toBe(0);
    expect(partial.monsters).toBeNull();
    expect(partial.accumulatorMs).toBe(VIRTUAL_STEP_MS - 100);
    expect(partial.state.rngState).toBe(base.rngState);

    const due = virtualSteps(
      partial.state,
      encounter,
      db.encounters,
      Rng.fromState(partial.state.rngState),
      'hall',
      100,
      partial.accumulatorMs,
    );
    expect(due.steps).toBe(1);
    expect(due.monsters).not.toBeNull();
    expect(due.state.counters.encounter_cooldown).toBe(ENCOUNTER_COOLDOWN);
    expect(due.accumulatorMs).toBe(0);

    const cooling = virtualSteps(
      { ...base, counters: { truth_count: 0, encounter_cooldown: 1 } },
      encounter,
      db.encounters,
      Rng.fromState(base.rngState),
      'hall',
      VIRTUAL_STEP_MS,
    );
    expect(cooling.steps).toBe(1);
    expect(cooling.monsters).toBeNull();
    expect(cooling.state.counters.encounter_cooldown).toBe(0);
    expect(cooling.state.rngState).toBe(base.rngState);

    const ticked = virtualSteps(cooling.state, { chancePercent: 0 }, db.encounters, Rng.fromState(base.rngState), 'hall', VIRTUAL_STEP_MS * 2);
    expect(ticked.steps).toBe(2);
    expect(ticked.monsters).toBeNull();
    expect(ticked.state.rngState).toBe(base.rngState);
  });
});
