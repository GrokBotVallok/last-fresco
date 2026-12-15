import type { EncounterDef, GameState, RoomEncounterDef } from '../core/schemas';
import { Rng } from '../core/Rng';
import { conditionOk } from './Conditions';

export const ENCOUNTER_COOLDOWN = 20;

export function pickWeighted(pool: EncounterDef[], rng: Rng): EncounterDef {
  const total = pool.reduce((sum, entry) => sum + (entry.weight ?? 1), 0);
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

export function rollEncounter(
  state: GameState,
  encounter: RoomEncounterDef | undefined,
  encounters: EncounterDef[],
  rng: Rng,
  roomId?: string,
): { state: GameState; monsters: string[] | null } {
  const counters = { ...state.counters };
  const cooldown = counters.encounter_cooldown ?? 0;
  if (cooldown > 0) {
    return {
      state: { ...state, counters: { ...counters, encounter_cooldown: cooldown - 1 }, rngState: rng.getState() },
      monsters: null,
    };
  }
  if (!encounter || encounter.chancePercent <= 0) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  const steps = (counters.encounter_steps ?? 0) + 1;
  const nextCounters = { ...counters, encounter_steps: steps };
  const minSteps = encounter.minSteps ?? 0;
  if (steps < minSteps) {
    return {
      state: { ...state, counters: nextCounters, rngState: rng.getState() },
      monsters: null,
    };
  }
  if (encounter.when && !encounter.when.every((condition) => conditionOk(state, condition, { groupId: state.activeGroupId }))) {
    return {
      state: { ...state, counters: nextCounters, rngState: rng.getState() },
      monsters: null,
    };
  }
  if (!rng.chance(encounter.chancePercent / 100)) {
    return {
      state: { ...state, counters: nextCounters, rngState: rng.getState() },
      monsters: null,
    };
  }
  const pool = encounters.filter(
    (entry) => entry.kind === 'random' && (roomId == null || entry.rooms.includes(roomId)) && (entry.weight ?? 1) > 0,
  );
  if (pool.length === 0) {
    return {
      state: { ...state, counters: nextCounters, rngState: rng.getState() },
      monsters: null,
    };
  }
  const picked = pickWeighted(pool, rng);
  return {
    state: {
      ...state,
      counters: { ...nextCounters, encounter_steps: 0, encounter_cooldown: ENCOUNTER_COOLDOWN },
      rngState: rng.getState(),
    },
    monsters: expandEncounter(picked),
  };
}
