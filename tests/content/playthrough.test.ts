import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateAt } from '../../tools/validate-content';
import { applyBattleResult } from '../../src/battle/applyBattle';
import { BattleEngine, playBattle } from '../../src/battle/BattleEngine';
import { buildBattle } from '../../src/battle/setup';
import type { BattleOutcome, Command } from '../../src/battle/types';
import { SNAPSHOT_MANIFEST_PATH, loadContent, signatureOf, type ContentDB } from '../../src/core/ContentLoader';
import { DIRS, DIR_VEC } from '../../src/core/dir';
import { Rng } from '../../src/core/Rng';
import { isTileBlocked, type RoomRuntime } from '../../src/core/roomRuntime';
import { GameStateSchema, type Dir, type GameState } from '../../src/core/schemas';
import { activeGroup } from '../../src/core/state';
import { materializeTestSave, resolveEnding } from '../../src/systems/EndingSystem';
import { expandEncounter } from '../../src/systems/EncounterSystem';
import {
  eventById,
  runEvent,
  type EventIO,
  type LongActionOutcome,
  type LongActionSpec,
} from '../../src/systems/EventRunner';
import { createNewGame } from '../../src/systems/GameFactory';
import { bagAdd, carriedItems, pickupFloor } from '../../src/systems/InventorySystem';
import { findInteract, planMove, teleportGroup, transitionTo } from '../../src/systems/MovementSystem';
import { killHero } from '../../src/systems/PartySystem';

const snapshotRoot = path.resolve('content-src/prototype');
const SEED = 20261216;
const Z1_Z3_ROOMS = [
  'z1_porch',
  'z1_vestibule',
  'z1_cloakroom',
  'z2_corridor',
  'z2_kitchen',
  'z2_pantry',
  'z3_parlor',
  'z3_dining',
  'z3_east_hall',
] as const;

async function loadRealContent(): Promise<ContentDB> {
  return loadContent(
    async (file) => readFileSync(path.join(snapshotRoot, file), 'utf8'),
    SNAPSHOT_MANIFEST_PATH,
  );
}

/** Deterministic battle policy: attack the first living enemy. */
function attackPolicy(): Command {
  return { type: 'attack', targetIndex: 0 };
}

interface HarnessOptions {
  qte?: (spec: { id: string; keys: string[]; windowMs: number }) => boolean;
  longAction?: (spec: LongActionSpec, state: GameState) => LongActionOutcome;
  policy?: (engine: BattleEngine) => Command;
}

interface BattleRecord {
  encounterId: string;
  outcome: BattleOutcome;
}

/**
 * Drives the real systems the way `Session` does, with synchronous test I/O:
 * MovementSystem (`planMove`/`findInteract`/`transitionTo`), EventRunner
 * (`runEvent`), EncounterSystem (through `planMove`/`rollEncounter`),
 * BattleEngine (`playBattle`) + `applyBattleResult`, InventorySystem
 * (`pickupFloor`) and prototype snapshot content from `content-src/prototype`.
 */
class Playthrough {
  state: GameState;
  readonly says: { speaker: string; key: string }[] = [];
  readonly docs: { kind: 'note' | 'fresco'; id: string; revealed: boolean }[] = [];
  readonly battles: BattleRecord[] = [];
  readonly autosaves: GameState[] = [];
  readonly longActions: LongActionSpec[] = [];
  readonly qteCalls: { id: string; keys: string[]; windowMs: number }[] = [];
  readonly picked: string[] = [];
  readonly fxs: string[] = [];
  prototypeEnds = 0;
  ended = false;

  constructor(
    readonly content: ContentDB,
    state: GameState,
    private readonly options: HarnessOptions = {},
  ) {
    this.state = state;
  }

  /** Runs the onEnter event of the active group's current room. */
  async enterRoom(): Promise<void> {
    const group = activeGroup(this.state);
    if (!group) return;
    const room = this.content.rooms.find((entry) => entry.id === group.roomId);
    if (room?.onEnter) await this.runEventId(room.onEnter);
  }

  async runEventId(id: string): Promise<void> {
    const group = activeGroup(this.state);
    if (!group || this.ended) return;
    const beforeGroupId = group.id;
    const beforeRoom = group.roomId;
    const beforePrototypeEnds = this.prototypeEnds;
    const next = await runEvent(
      this.state,
      eventById(this.content, id),
      {
        groupId: group.id,
        content: this.content,
        rng: Rng.fromState(this.state.rngState),
        god: false,
        signatureOf: (heroId) => signatureOf(this.content, heroId),
        hooks: {},
      },
      this.io(),
    );
    this.state = next;
    if (this.ended || this.prototypeEnds !== beforePrototypeEnds) return;
    const after = activeGroup(this.state);
    if (after && after.id === beforeGroupId && after.roomId !== beforeRoom) {
      await this.enterRoom();
    }
  }

  /** Mirrors `Session.interact`: floor loot, exit transition or event. */
  async interact(): Promise<'floor' | 'locked' | 'exit' | 'event' | 'none'> {
    const found = findInteract(this.state, this.content);
    if (!found) return 'none';
    if (found.floor) {
      const group = activeGroup(this.state);
      if (group) {
        const result = pickupFloor(this.state, this.content, group.id, found.floor.x, found.floor.y);
        this.state = result.state;
        this.picked.push(...result.picked);
      }
      return 'floor';
    }
    if (found.locked) return 'locked';
    if (found.exit) {
      this.state = transitionTo(this.state, this.content, found.exit.to, found.exit.spawn);
      await this.enterRoom();
      return 'exit';
    }
    if (found.eventId) {
      await this.runEventId(found.eventId);
      return 'event';
    }
    return 'none';
  }

  /** Walks the active group to an object, faces it and interacts. */
  async interactWith(objectName: string): Promise<void> {
    const runtime = this.runtime();
    const objects = runtime.objects.filter((obj) => obj.name === objectName);
    const group = activeGroup(this.state);
    if (!group) throw new Error('no active group');
    let best: { x: number; y: number; dir: Dir; path: Dir[] } | null = null;
    for (const obj of objects) {
      for (const dir of DIRS) {
        const vec = DIR_VEC[dir];
        const sx = obj.x - vec.x;
        const sy = obj.y - vec.y;
        if (isTileBlocked(runtime, this.state.flags, sx, sy)) continue;
        const candidate = this.tryPath(sx, sy);
        if (!candidate) continue;
        if (!best || candidate.length < best.path.length) {
          best = { x: sx, y: sy, dir, path: candidate };
        }
      }
    }
    if (!best) throw new Error(`no approach to ${objectName} in ${group.roomId}`);
    await this.walkPath(best.path);
    this.face(best.dir);
    const found = findInteract(this.state, this.content);
    if (!found) throw new Error(`nothing to interact with: ${objectName}`);
    await this.interact();
  }

  async walkTo(tx: number, ty: number): Promise<void> {
    await this.walkPath(this.pathTo(tx, ty));
  }

  /** Executes real MovementSystem steps, handling random encounters from EncounterSystem. */
  private async walkPath(steps: Dir[]): Promise<void> {
    for (const dir of steps) {
      const group = activeGroup(this.state);
      if (!group) throw new Error('group wiped while walking');
      const plan = planMove(this.state, this.content, dir, Rng.fromState(this.state.rngState), {
        encounters: true,
      });
      if (plan.blocked || !plan.moved) {
        throw new Error(`blocked step ${dir} at ${group.x},${group.y} in ${group.roomId}`);
      }
      this.state = plan.state;
      if (plan.encounter) {
        const encounterId = this.encounterIdForMonsters(plan.encounter);
        const fought = await this.fight(this.state, encounterId);
        this.state = fought.state;
        if (fought.outcome !== 'victory') {
          throw new Error(`random encounter ${encounterId}: ${fought.outcome}`);
        }
        const active = activeGroup(this.state);
        if (!active || active.id !== group.id || active.roomId !== group.roomId) {
          throw new Error('party changed during random encounter');
        }
      }
      if (plan.stepEvent && activeGroup(this.state)) await this.runEventId(plan.stepEvent);
    }
  }

  face(dir: Dir): void {
    const group = activeGroup(this.state);
    if (!group) return;
    this.state = {
      ...this.state,
      groups: this.state.groups.map((entry) => (entry.id === group.id ? { ...entry, dir } : entry)),
    };
  }

  private roomRuntime(): RoomRuntime {
    const group = activeGroup(this.state);
    if (!group) throw new Error('no active group');
    const runtime = this.content.runtime.find((room) => room.id === group.roomId);
    if (!runtime) throw new Error(`room:${group.roomId}`);
    return runtime;
  }

  private runtime(): RoomRuntime {
    return this.roomRuntime();
  }

  private pathTo(tx: number, ty: number): Dir[] {
    const path = this.tryPath(tx, ty);
    if (!path) {
      const group = activeGroup(this.state);
      throw new Error(`no path to ${tx},${ty} from ${group?.x},${group?.y} in ${group?.roomId}`);
    }
    return path;
  }

  private tryPath(tx: number, ty: number): Dir[] | null {
    const group = activeGroup(this.state);
    if (!group) return null;
    const runtime = this.runtime();
    if (isTileBlocked(runtime, this.state.flags, tx, ty)) return null;
    const queue: { x: number; y: number; path: Dir[] }[] = [{ x: group.x, y: group.y, path: [] }];
    const seen = new Set([`${group.x},${group.y}`]);
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur) break;
      if (cur.x === tx && cur.y === ty) return cur.path;
      for (const dir of DIRS) {
        const vec = DIR_VEC[dir];
        const nx = cur.x + vec.x;
        const ny = cur.y + vec.y;
        if (isTileBlocked(runtime, this.state.flags, nx, ny)) continue;
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const nextPath = [...cur.path, dir];
        if (nx === tx && ny === ty) return nextPath;
        queue.push({ x: nx, y: ny, path: nextPath });
      }
    }
    return null;
  }

  private encounterIdForMonsters(monsters: string[]): string {
    const signature = monsters.join('+');
    const found = this.content.encounters.find((entry) => expandEncounter(entry).join('+') === signature);
    if (!found) throw new Error(`encounter:${signature}`);
    return found.id;
  }

  private async fight(
    state: GameState,
    encounterId: string,
  ): Promise<{ outcome: BattleOutcome; state: GameState }> {
    const config = buildBattle(state, this.content, encounterId);
    const result = playBattle(config, (engine) => (this.options.policy ?? attackPolicy)(engine));
    const next = applyBattleResult(state, result, this.content, {
      roomId: activeGroup(state)?.roomId,
    });
    this.battles.push({ encounterId, outcome: result.outcome });
    return { outcome: result.outcome, state: next };
  }

  private io(): EventIO {
    return {
      say: async (speaker, textKey) => {
        this.says.push({ speaker, key: textKey });
      },
      qte: async (spec) => {
        this.qteCalls.push({ id: spec.id, keys: [...spec.keys], windowMs: spec.windowMs });
        return this.options.qte ? this.options.qte(spec) : true;
      },
      openNote: async (id) => {
        this.docs.push({ kind: 'note', id, revealed: false });
      },
      openFresco: async (id, revealed) => {
        this.docs.push({ kind: 'fresco', id, revealed });
      },
      startBattle: async (state, encounterId) => this.fight(state, encounterId),
      autosave: async (state) => {
        this.state = state;
        this.autosaves.push(state);
      },
      ending: async (state) => {
        this.state = state;
        this.ended = true;
      },
      sync: (state) => {
        this.state = state;
      },
      prototypeEnd: () => {
        this.prototypeEnds += 1;
      },
      longAction: async (spec) => {
        this.longActions.push({ ...spec });
        return this.options.longAction ? this.options.longAction(spec, this.state) : 'done';
      },
      openMap: () => undefined,
      openSave: () => undefined,
      fx: (spec) => {
        this.fxs.push(spec.kind);
      },
    };
  }
}

function placeActive(content: ContentDB, state: GameState, roomId: string, spawn: string): GameState {
  const group = activeGroup(state);
  if (!group) throw new Error('no active group');
  return teleportGroup(state, content, group.id, roomId, spawn);
}

function freshGame(content: ContentDB, seed = SEED, dead: string[] = []): GameState {
  let state = createNewGame(content, seed);
  for (const heroId of dead) state = killHero(state, heroId);
  return state;
}

/** Full critical path Z1-Z3 on shipped content with the real systems. */
async function runCriticalPath(content: ContentDB, seed: number): Promise<Playthrough> {
  const play = new Playthrough(content, createNewGame(content, seed));
  await play.enterRoom(); // z1_porch: ev_intro_porch

  // z1_porch -> z1_vestibule (ev_enter_house teleports both groups, then ev_intro_vestibule).
  await play.interactWith('front_door');

  // z1_vestibule: fresco_01 (+1 truth), note_01, optional cloakroom detour.
  await play.interactWith('fresco_01');
  await play.interactWith('note_01');
  await play.interactWith('door_cloak');
  await play.interactWith('door_e');
  // note_01 -> tutorial battle -> z1_corridor_open; the second interaction uses the exit.
  await play.interactWith('door_corridor');
  await play.interactWith('door_corridor');

  // z2_corridor: note_02 (+1 truth), then kitchen.
  await play.interactWith('note_02');
  await play.interactWith('door_kitchen');

  // z2_kitchen: thermal_lamp opens the hidden wall; the second interaction uses the exit.
  await play.interactWith('wall_kitchen');
  await play.interactWith('wall_kitchen');

  // z2_pantry: key_parlor -> service door back to the east side of z2_corridor.
  await play.interactWith('pantry_key');
  await play.interactWith('door_corridor');

  // z2_corridor east: key_parlor unlocks the parlor door and moves the party to z3_parlor.
  await play.interactWith('door_parlor');

  // z3_parlor: flash_camera reveals fresco_02 (+1 truth), note_03, then dining.
  await play.interactWith('fresco_02');
  await play.interactWith('note_03');
  await play.interactWith('door_dining');

  // z3_dining: kitchen knife, chandelier rope -> QTE -> boss_butler -> victory + autosave.
  await play.interactWith('buffet_knife');
  await play.interactWith('chandelier_rope');

  // Galoshes drop at boss_spawn (19,10): floor pickup through InventorySystem.
  await play.walkTo(19, 10);
  await play.interact();

  // Boss is dead: the east door works and leads to z3_east_hall.
  await play.interactWith('door_e');

  // z3_east_hall: service window -> lock_east_open -> z4_corridor -> ev_proto_end.
  await play.interactWith('service_window');
  return play;
}

describe('shipped prototype content smoke', () => {
  it('validates the real public tree cleanly', async () => {
    const { errors } = await validateAt('public');
    expect(errors).toEqual([]);
  });
});

describe('prototype Z1-Z3 critical path (playthrough)', () => {
  it('walks z1_porch -> all 9 rooms -> boss_butler -> service window -> ev_proto_end', async () => {
    const content = await loadRealContent();
    const play = await runCriticalPath(content, SEED);
    const { state } = play;

    expect(play.ended).toBe(false);
    expect(play.prototypeEnds).toBe(1);
    expect(GameStateSchema.safeParse(state).success).toBe(true);

    for (const roomId of Z1_Z3_ROOMS) expect(state.roomsVisited).toContain(roomId);
    expect(state.roomsVisited).toContain('z4_corridor');
    expect(activeGroup(state)?.roomId).toBe('z4_corridor');

    expect(state.counters.truth_count).toBe(3);
    expect([...state.notesFound].sort()).toEqual(['fresco_01', 'fresco_02', 'note_01', 'note_02', 'note_03']);
    expect(state.flags).toMatchObject({
      intro_porch_seen: true,
      front_door_sealed: true,
      intro_vestibule_seen: true,
      read_fresco_01: true,
      read_note_01: true,
      tutorial_shadow_done: true,
      z1_corridor_open: true,
      z2_corridor_seen: true,
      z2_plaster_trap_done: true,
      read_note_02: true,
      record_note_02: true,
      z2_wall_found: true,
      z2_pantry_to_corridor_open: true,
      key_parlor_taken: true,
      lock_parlor_open: true,
      read_note_03: true,
      read_fresco_02: true,
      record_fresco_02: true,
      z3_dining_seen: true,
      kitchen_knife_taken: true,
      z3_chandelier_down: true,
      boss_butler_intro_seen: true,
      boss_butler_dead: true,
      z3_easthall_seen: true,
      lock_east_open: true,
      z3_service_window_used: true,
      proto_end_seen: true,
    });
    // Legacy vertical-slice flags/events are gone from the prototype content.
    expect(state.flags.hall_door_open).toBeUndefined();
    expect(state.flags.fresco_truth_seen).toBeUndefined();
    expect(content.events.some((event) => event.id === 'ev_glass')).toBe(false);

    // key_parlor is consumed by the parlor lock; kitchen_knife stays in the bag.
    expect(state.storyBag).not.toContain('key_parlor');
    expect(state.storyBag).toContain('kitchen_knife');

    // Galoshes were picked up from the dining floor and are carried by a living hero.
    expect(play.picked).toContain('galoshes');
    expect(state.heroes.some((hero) => hero.alive && carriedItems(hero).includes('galoshes'))).toBe(true);
    expect(state.floorItems.z3_dining ?? []).not.toContainEqual({ itemId: 'galoshes', x: 19, y: 10 });
    expect(state.heroes.find((hero) => hero.uniqueItem === 'thermal_lamp')?.alive).toBe(true);

    // Real battles: tutorial + boss, both won.
    expect(play.battles.map((battle) => battle.encounterId)).toEqual(
      expect.arrayContaining(['enc_tutorial_shadow', 'enc_butler']),
    );
    expect(play.battles.every((battle) => battle.outcome === 'victory')).toBe(true);

    // QTE ids/windows and long actions from the real events.
    expect(play.qteCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'qte_plaster', windowMs: 1500 }),
        expect.objectContaining({ id: 'qte_chandelier', windowMs: 1200 }),
      ]),
    );
    expect(play.longActions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'cut_rope_kit', durationMs: 600 }),
        expect.objectContaining({
          id: 'climb_window',
          durationMs: 4000,
          fastDurationMs: 1200,
          fastIfSecondGroupInRoom: true,
        }),
      ]),
    );

    // Autosave after boss_butler victory and before the prototype end screen.
    expect(play.autosaves.length).toBeGreaterThanOrEqual(2);
    const bossSave = play.autosaves.find((snapshot) => snapshot.flags.boss_butler_dead === true);
    expect(bossSave).toBeDefined();
    expect(bossSave?.floorItems.z3_dining).toContainEqual({ itemId: 'galoshes', x: 19, y: 10 });
    expect(bossSave?.counters.truth_count).toBe(3);
    const endSave = play.autosaves.find((snapshot) => snapshot.flags.proto_end_seen === true);
    expect(endSave).toBeDefined();
    expect(endSave?.flags.lock_east_open).toBe(true);
    expect(endSave?.flags.z3_service_window_used).toBe(true);
    expect(endSave?.counters.truth_count).toBe(3);
    expect(endSave?.heroes.some((hero) => hero.alive)).toBe(true);

    // Real EndingSystem: ending_0 is the only prototype ending and test saves resolve to it.
    expect(resolveEnding(content.endings, state).id).toBe('ending_0');
    const testSave = content.testSaves[0];
    expect(testSave).toBeDefined();
    if (testSave) {
      expect(resolveEnding(content.endings, materializeTestSave(content, testSave)).id).toBe(
        testSave.endingId,
      );
    }
  });

  it('is reproducible by seed', async () => {
    const content = await loadRealContent();
    const first = await runCriticalPath(content, SEED);
    const second = await runCriticalPath(content, SEED);
    expect(first.state).toEqual(second.state);
    expect(first.battles).toEqual(second.battles);
    expect(first.autosaves.length).toBe(second.autosaves.length);
  });
});

describe('prototype Z1-Z3 alternative branches', () => {
  it('keeps the corridor door closed without note_01', async () => {
    const content = await loadRealContent();
    const state = placeActive(content, freshGame(content), 'z1_vestibule', 'from_corridor');
    const play = new Playthrough(content, state);
    await play.interactWith('door_corridor');

    expect(play.state.flags.read_note_01).toBeUndefined();
    expect(play.state.flags.tutorial_shadow_done).toBeUndefined();
    expect(play.state.flags.z1_corridor_open).toBeUndefined();
    expect(play.battles).toEqual([]);
    expect(play.says.map((line) => line.key)).toContain('ev.z1_corridor_door.locked');
    expect(activeGroup(play.state)?.roomId).toBe('z1_vestibule');
  });

  it('knocks the kitchen wall for 5s without a thermal lamp and opens the passage only on success', async () => {
    const content = await loadRealContent();
    const withoutLamp = placeActive(content, freshGame(content, SEED, ['gleb']), 'z2_kitchen', 'from_corridor');
    const play = new Playthrough(content, withoutLamp);
    await play.interactWith('wall_kitchen');

    expect(play.longActions).toEqual([
      expect.objectContaining({
        id: 'knock_wall',
        durationMs: 5000,
        interruptOnEncounter: true,
      }),
    ]);
    expect(play.state.flags.z2_wall_found).toBe(true);
    expect(play.says.map((line) => line.key)).toContain('ev.kitchen_wall.knock');

    // With the flag set the hidden exit works.
    await play.interactWith('wall_kitchen');
    expect(activeGroup(play.state)?.roomId).toBe('z2_pantry');

    // An interrupted long action stops the branch and leaves the wall closed.
    const interruptedState = placeActive(
      content,
      freshGame(content, SEED, ['gleb']),
      'z2_kitchen',
      'from_corridor',
    );
    const interrupted = new Playthrough(content, interruptedState, { longAction: () => 'interrupted' });
    await interrupted.interactWith('wall_kitchen');
    expect(interrupted.state.flags.z2_wall_found).toBeUndefined();
    expect(interrupted.says.map((line) => line.key)).not.toContain('ev.kitchen_wall.knock');
    expect(activeGroup(interrupted.state)?.roomId).toBe('z2_kitchen');
  });

  it('opens the parlor with key_parlor, lockpicks or lockpicks_spare and refuses otherwise', async () => {
    const content = await loadRealContent();

    // key_parlor: consumed from the bag, no long action.
    const keyState = bagAdd(placeActive(content, freshGame(content), 'z2_corridor', 'from_parlor'), 'key_parlor');
    const keyPlay = new Playthrough(content, keyState);
    await keyPlay.interactWith('door_parlor');
    expect(keyPlay.longActions).toEqual([]);
    expect(keyPlay.state.flags.lock_parlor_open).toBe(true);
    expect(keyPlay.state.storyBag).not.toContain('key_parlor');
    expect(keyPlay.says.map((line) => line.key)).toContain('ev.z2_parlor_door.unlock_key');
    expect(activeGroup(keyPlay.state)?.roomId).toBe('z3_parlor');
    expect(activeGroup(keyPlay.state)).toMatchObject({ x: 1, y: 6 });

    // lockpicks carried by Sonya: 1200 ms long action.
    const picksPlay = new Playthrough(content, placeActive(content, freshGame(content), 'z2_corridor', 'from_parlor'));
    await picksPlay.interactWith('door_parlor');
    expect(picksPlay.longActions).toEqual([
      expect.objectContaining({ id: 'break_lock', durationMs: 1200 }),
    ]);
    expect(picksPlay.state.flags.lock_parlor_open).toBe(true);
    expect(picksPlay.says.map((line) => line.key)).toContain('ev.z2_parlor_door.unlock_picks');
    expect(activeGroup(picksPlay.state)?.roomId).toBe('z3_parlor');

    // Sonya dead: lockpicks_spare from the corridor hook opens the lock with the same 1200 ms action.
    const spareBase = bagAdd(
      placeActive(content, freshGame(content, SEED, ['sonya']), 'z2_corridor', 'from_parlor'),
      'lockpicks_spare',
    );
    const sparePlay = new Playthrough(content, spareBase);
    await sparePlay.interactWith('door_parlor');
    expect(sparePlay.longActions).toEqual([
      expect.objectContaining({ id: 'break_lock', durationMs: 1200 }),
    ]);
    expect(sparePlay.state.flags.lock_parlor_open).toBe(true);
    expect(sparePlay.says.map((line) => line.key)).toContain('ev.z2_parlor_door.unlock_picks');
    expect(activeGroup(sparePlay.state)?.roomId).toBe('z3_parlor');

    // Neither key nor picks: locked reply, door stays closed.
    const lockedPlay = new Playthrough(
      content,
      placeActive(content, freshGame(content, SEED, ['sonya']), 'z2_corridor', 'from_parlor'),
    );
    await lockedPlay.interactWith('door_parlor');
    expect(lockedPlay.longActions).toEqual([]);
    expect(lockedPlay.state.flags.lock_parlor_open).toBeUndefined();
    expect(lockedPlay.says.map((line) => line.key)).toContain('ev.z2_parlor_door.locked');
    expect(activeGroup(lockedPlay.state)?.roomId).toBe('z2_corridor');
  });

  it('climbs the service window in 4000 ms alone and 1200 ms with the second group in the room', async () => {
    const content = await loadRealContent();

    const aloneState = placeActive(content, freshGame(content), 'z3_east_hall', 'from_dining');
    const alone = new Playthrough(content, aloneState);
    await alone.interactWith('service_window');
    expect(alone.longActions).toEqual([
      expect.objectContaining({ id: 'climb_window', durationMs: 4000 }),
    ]);
    expect(alone.state.flags.lock_east_open).toBe(true);
    expect(alone.state.flags.z3_service_window_used).toBe(true);
    expect(activeGroup(alone.state)?.roomId).toBe('z4_corridor');
    expect(alone.prototypeEnds).toBe(1);

    let withSecond = placeActive(content, freshGame(content), 'z3_east_hall', 'from_dining');
    withSecond = teleportGroup(withSecond, content, 'group_b', 'z3_east_hall', 'from_z4');
    const together = new Playthrough(content, withSecond);
    await together.interactWith('service_window');
    expect(together.longActions).toEqual([
      expect.objectContaining({ id: 'climb_window', durationMs: 1200, fastDurationMs: 1200 }),
    ]);
    expect(together.state.flags.lock_east_open).toBe(true);
    expect(together.state.flags.z3_service_window_used).toBe(true);
    expect(activeGroup(together.state)?.roomId).toBe('z4_corridor');
    expect(together.prototypeEnds).toBe(1);
  });

  it('does not read fresco_02 without the flash camera but still allows leaving the parlor', async () => {
    const content = await loadRealContent();
    const state = placeActive(content, freshGame(content, SEED, ['lera']), 'z3_parlor', 'from_corridor');
    const play = new Playthrough(content, state);
    await play.interactWith('fresco_02');

    expect(play.state.flags.read_fresco_02).toBeUndefined();
    expect(play.state.flags.record_fresco_02).toBeUndefined();
    expect(play.state.notesFound).not.toContain('fresco_02');
    expect(play.state.counters.truth_count).toBe(0);
    expect(play.docs).toEqual([]);
    expect(play.says.map((line) => line.key)).toContain('ev.fresco_02.no_flash');

    // The fresco is optional: the dining door still opens.
    await play.interactWith('door_dining');
    expect(activeGroup(play.state)?.roomId).toBe('z3_dining');
  });
});
