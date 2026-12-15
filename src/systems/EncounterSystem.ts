import type { Condition, EncounterDef, GameState, RoomEncounterDef } from '../core/schemas';
import { Rng } from '../core/Rng';
import { heroById } from '../core/state';
import { carriedItems, hasItem } from './InventorySystem';

function conditionOk(state: GameState, condition: Condition): boolean {
  if ('flag' in condition) return state.flags[condition.flag] === true;
  if ('flagNot' in condition) return state.flags[condition.flagNot] !== true;
  if ('hasItem' in condition) return hasItem(state, condition.hasItem.item, condition.hasItem.scope);
  if ('groupHasItem' in condition) {
    const group = state.groups.find((entry) => entry.id === state.activeGroupId);
    if (!group) return false;
    return group.members.some((id) => heroById(state, id).alive && carriedItems(heroById(state, id)).includes(condition.groupHasItem));
  }
  if ('heroAlive' in condition) return state.heroes.some((hero) => hero.id === condition.heroAlive && hero.alive);
  if ('heroDead' in condition) return state.heroes.some((hero) => hero.id === condition.heroDead && !hero.alive);
  if ('groupHasFreeSlot' in condition) {
    const group = state.groups.find((entry) => entry.id === state.activeGroupId);
    if (!group) return false;
    return group.members.some((id) => {
      const hero = heroById(state, id);
      return hero.alive && hero.slots.some((slot) => slot == null);
    });
  }
  if ('anyOf' in condition) return condition.anyOf.some((entry) => conditionOk(state, entry));
  if ('allOf' in condition) return condition.allOf.every((entry) => conditionOk(state, entry));
  return !conditionOk(state, condition.not);
}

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
  if (encounter.when && !encounter.when.every((condition) => conditionOk(state, condition))) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  if (!rng.chance(encounter.chancePercent / 100)) {
    return { state: { ...state, rngState: rng.getState() }, monsters: null };
  }
  const pool = encounters.filter(
    (entry) => entry.kind === 'random' && (roomId == null || entry.rooms.includes(roomId)) && (entry.weight ?? 1) > 0,
  );
  if (pool.length === 0) return { state: { ...state, rngState: rng.getState() }, monsters: null };
  const picked = pickWeighted(pool, rng);
  return {
    state: { ...state, counters, rngState: rng.getState() },
    monsters: expandEncounter(picked),
  };
}
