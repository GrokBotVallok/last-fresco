import type { EncounterDef, GameState, RoomEncounterDef } from '../core/schemas';
import { Rng } from '../core/Rng';
import { conditionsOk } from './Conditions';

/** Cooldown applied after an encounter triggers and after any battle. */
export const ENCOUNTER_COOLDOWN = 20;

/** Real-time interval for virtual steps inside an interruptible long action. */
export const VIRTUAL_STEP_MS = 800;

export function pickWeighted(pool: EncounterDef[], rng: Rng): EncounterDef {
  const total = pool.reduce((sum, entry) => sum + (entry.weight ?? 1), 0);
  if (total <= 0) throw new Error('encounter:empty');
  let roll = rng.int(1, total);
  for (const entry of pool) {
    roll -= entry.weight ?? 1;
    if (roll <= 0) return entry;
  }
  const last = pool[pool.length - 1];
  if (!last) throw new Error('encounter:empty');
  return last;
}

export function expandEncounter(def: EncounterDef): string[] {
  const monsters: string[] = [];
  for (const entry of def.enemies) {
    for (let i = 0; i < entry.count; i += 1) monsters.push(entry.monsterId);
  }
  return monsters;
}

export function encounterCooldown(state: GameState): number {
  return state.counters.encounter_cooldown ?? 0;
}

/** Called after any battle (victory, flee, retreat or group wipe). */
export function resetEncounterCooldown(state: GameState, value = ENCOUNTER_COOLDOWN): GameState {
  return { ...state, counters: { ...state.counters, encounter_cooldown: value } };
}

/** Random encounters that can happen in a room, in content order. */
export function randomEncounterPool(encounters: EncounterDef[], roomId?: string): EncounterDef[] {
  return encounters.filter(
    (entry) =>
      entry.kind === 'random' &&
      (entry.weight ?? 1) > 0 &&
      (roomId === undefined || entry.rooms.includes(roomId)),
  );
}

/**
 * One exploration step against the encounter rules:
 * 1. cooldown > 0 -> decrement, no RNG draw;
 * 2. chancePercent === 0 or room `when` fails -> no RNG draw;
 * 3. roll room chance, then pick a weighted `kind:'random'` encounter for the room.
 * On success the cooldown is set to ENCOUNTER_COOLDOWN. Legacy `minSteps` is
 * accepted by the schema but no step counters are kept or read.
 */
export function rollEncounter(
  state: GameState,
  encounter: RoomEncounterDef | undefined,
  encounters: EncounterDef[],
  rng: Rng,
  roomId?: string,
): { state: GameState; monsters: string[] | null } {
  const cooldown = encounterCooldown(state);
  if (cooldown > 0) {
    return {
      state: {
        ...state,
        counters: { ...state.counters, encounter_cooldown: cooldown - 1 },
        rngState: rng.getState(),
      },
      monsters: null,
    };
  }
  if (!encounter || encounter.chancePercent <= 0) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  const conditionCtx = { groupId: state.activeGroupId };
  if (encounter.when && !conditionsOk(state, encounter.when, conditionCtx)) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  if (!rng.chance(encounter.chancePercent / 100)) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  const pool = randomEncounterPool(encounters, roomId);
  if (pool.length === 0) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  const picked = pickWeighted(pool, rng);
  return {
    state: {
      ...state,
      counters: { ...state.counters, encounter_cooldown: ENCOUNTER_COOLDOWN },
      rngState: rng.getState(),
    },
    monsters: expandEncounter(picked),
  };
}

export interface VirtualStepResult {
  state: GameState;
  monsters: string[] | null;
  accumulatorMs: number;
  steps: number;
}

/**
 * Virtual steps for `longAction` with `interruptOnEncounter`: every
 * VIRTUAL_STEP_MS of real time the same encounter algorithm runs. When an
 * encounter triggers, the accumulated progress is dropped and the caller
 * cancels the long action.
 */
export function virtualSteps(
  state: GameState,
  encounter: RoomEncounterDef | undefined,
  encounters: EncounterDef[],
  rng: Rng,
  roomId: string | undefined,
  elapsedMs: number,
  accumulatorMs = 0,
): VirtualStepResult {
  let accumulator = accumulatorMs + Math.max(0, elapsedMs);
  let current = state;
  let monsters: string[] | null = null;
  let steps = 0;
  while (accumulator >= VIRTUAL_STEP_MS && monsters === null) {
    accumulator -= VIRTUAL_STEP_MS;
    const rolled = rollEncounter(current, encounter, encounters, rng, roomId);
    current = rolled.state;
    monsters = rolled.monsters;
    steps += 1;
  }
  if (monsters !== null) accumulator = 0;
  return {
    state: { ...current, rngState: rng.getState() },
    monsters,
    accumulatorMs: accumulator,
    steps,
  };
}
