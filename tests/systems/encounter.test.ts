import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import { createNewGame } from '../../src/systems/GameFactory';
import { ENCOUNTER_COOLDOWN, rollEncounter } from '../../src/systems/EncounterSystem';
import { dropItem } from '../../src/systems/InventorySystem';
import type { GameState } from '../../src/core/schemas';
import { content } from '../helpers';

function step(state: GameState, encounter: Parameters<typeof rollEncounter>[1], db: Awaited<ReturnType<typeof content>>, roomId: string) {
  return rollEncounter(state, encounter, db.encounters, Rng.fromState(state.rngState), roomId);
}

describe('EncounterSystem', () => {
  it('does not roll until minSteps have passed, then sets the cooldown', async () => {
    const db = await content();
    const room = db.rooms.find((entry) => entry.id === 'hall');
    const encounter = room?.encounter;
    if (!room || !encounter) throw new Error('hall encounter');
    expect(encounter.chancePercent).toBe(6);
    expect(encounter.minSteps).toBe(12);

    let state = createNewGame(db, 42);
    for (let i = 0; i < 11; i += 1) {
      const rngStateBefore = state.rngState;
      const rolled = step(state, encounter, db, room.id);
      expect(rolled.monsters).toBeNull();
      expect(rolled.state.rngState).toBe(rngStateBefore);
      expect(rolled.state.counters.encounter_steps).toBe(i + 1);
      state = rolled.state;
    }

    let hit: ReturnType<typeof step> | null = null;
    for (let seed = 1; seed < 200 && !hit; seed += 1) {
      let candidate = createNewGame(db, seed);
      for (let i = 0; i < 11; i += 1) candidate = step(candidate, encounter, db, room.id).state;
      const rolled = step(candidate, encounter, db, room.id);
      if (rolled.monsters) hit = rolled;
    }
    if (!hit || !hit.monsters) throw new Error('no seed rolled an encounter on the minSteps boundary');
    const monsters = hit.monsters;
    expect(monsters.length).toBeGreaterThan(0);
    expect(hit.state.counters.encounter_cooldown).toBe(ENCOUNTER_COOLDOWN);
    expect(hit.state.counters.encounter_steps).toBe(0);
    for (const monsterId of monsters) {
      expect(db.monsters.some((monster) => monster.id === monsterId)).toBe(true);
    }

    const next = step(hit.state, encounter, db, room.id);
    expect(next.monsters).toBeNull();
    expect(next.state.counters.encounter_cooldown).toBe(ENCOUNTER_COOLDOWN - 1);
    expect(next.state.rngState).toBe(hit.state.rngState);

    const cooling: GameState = { ...createNewGame(db, 1), counters: { truth_count: 0, encounter_cooldown: 2 } };
    const waited = step(cooling, encounter, db, room.id);
    expect(waited.monsters).toBeNull();
    expect(waited.state.counters.encounter_cooldown).toBe(1);
  });

  it('evaluates encounter.when with the shared groupHasItem (including room floor)', async () => {
    const db = await content();
    const room = db.rooms.find((entry) => entry.id === 'hall');
    if (!room?.encounter) throw new Error('hall encounter');
    const gated = { ...room.encounter, chancePercent: 100, minSteps: 0, when: [{ groupHasItem: 'lighter' }] };

    let state = createNewGame(db, 1);
    const dropped = dropItem(state, 'lev', 'lighter');
    if (!dropped.ok) throw new Error('drop');
    state = dropped.state;
    const withFloor = step(state, gated, db, room.id);
    expect(withFloor.monsters).not.toBeNull();

    const without = {
      ...createNewGame(db, 1),
      floorItems: {},
      heroes: createNewGame(db, 1).heroes.map((hero) => (hero.id === 'lev' ? { ...hero, uniqueItem: null } : hero)),
    };
    const missing = step(without, gated, db, room.id);
    expect(missing.monsters).toBeNull();
  });
});
