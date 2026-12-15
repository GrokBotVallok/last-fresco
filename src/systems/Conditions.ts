import type { Condition, GameState } from '../core/schemas';
import { heroById } from '../core/state';
import { groupHasItem, hasItem } from './InventorySystem';

export interface ConditionContext {
  groupId?: string;
}

/** Shared evaluator for EventRunner and EncounterSystem (`when` conditions). */
export function conditionOk(state: GameState, condition: Condition, ctx: ConditionContext = {}): boolean {
  const groupId = ctx.groupId ?? state.activeGroupId;
  if ('groupHasItem' in condition) return groupHasItem(state, groupId, condition.groupHasItem);
  if ('flag' in condition) return state.flags[condition.flag] === true;
  if ('flagNot' in condition) return state.flags[condition.flagNot] !== true;
  if ('hasItem' in condition) return hasItem(state, condition.hasItem.item, condition.hasItem.scope, groupId);
  if ('heroAlive' in condition) return state.heroes.some((hero) => hero.id === condition.heroAlive && hero.alive);
  if ('heroDead' in condition) return state.heroes.some((hero) => hero.id === condition.heroDead && !hero.alive);
  if ('groupHasFreeSlot' in condition) {
    const group = state.groups.find((entry) => entry.id === groupId);
    if (!group) return false;
    return group.members.some((id) => {
      const hero = heroById(state, id);
      return hero.alive && hero.slots.some((slot) => slot == null);
    });
  }
  if ('anyOf' in condition) return condition.anyOf.some((entry) => conditionOk(state, entry, ctx));
  if ('allOf' in condition) return condition.allOf.every((entry) => conditionOk(state, entry, ctx));
  return !conditionOk(state, condition.not, ctx);
}

export function conditionsOk(state: GameState, conditions: Condition[], ctx: ConditionContext = {}): boolean {
  return conditions.every((condition) => conditionOk(state, condition, ctx));
}
