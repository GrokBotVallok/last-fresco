import type { EncounterTable, GameState } from '../core/schemas';
import { Rng } from '../core/Rng';

export interface EncounterDef {
  table: string;
  rate: number;
  minSteps: number;
}

export function pickWeighted(table: EncounterTable, rng: Rng): string[] {
  const total = table.groups.reduce((sum, group) => sum + group.weight, 0);
  let roll = rng.int(1, total);
  for (const group of table.groups) {
    roll -= group.weight;
    if (roll <= 0) return [...group.monsters];
  }
  const last = table.groups[table.groups.length - 1];
  if (!last) throw new Error(`encounter:${table.id}`);
  return [...last.monsters];
}

export function rollEncounter(
  state: GameState,
  encounter: EncounterDef | undefined,
  tables: EncounterTable[],
  rng: Rng,
): { state: GameState; monsters: string[] | null } {
  if (!encounter) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  const steps = state.stepsSinceEncounter + 1;
  if (steps < encounter.minSteps) {
    return {
      state: { ...state, stepsSinceEncounter: steps, rngState: rng.getState() },
      monsters: null,
    };
  }
  const table = tables.find((entry) => entry.id === encounter.table);
  if (!table) throw new Error(`encounter:${encounter.table}`);
  if (!rng.chance(encounter.rate)) {
    return {
      state: { ...state, stepsSinceEncounter: steps, rngState: rng.getState() },
      monsters: null,
    };
  }
  const monsters = pickWeighted(table, rng);
  return {
    state: { ...state, stepsSinceEncounter: 0, rngState: rng.getState() },
    monsters,
  };
}
