import type { ContentDB } from '../core/ContentLoader';
import type { GameState, HeroState, ItemScope } from '../core/schemas';
import { activeGroup, groupById, heroById, mapHero } from '../core/state';

export type ItemResult =
  | { ok: true; state: GameState }
  | { ok: false; state: GameState; error: string };

export interface PickupResult {
  state: GameState;
  picked: string[];
  left: string[];
}

export function carriedItems(hero: HeroState): string[] {
  return [hero.uniqueItem, hero.slots[0], hero.slots[1]].filter((id): id is string => !!id);
}

/**
 * Items a dying hero leaves on the floor: `uniqueItem` plus non-empty slots.
 * Spare items (`*_spare`) never drop; the story bag is handled separately.
 */
export function deathDropItems(hero: HeroState): string[] {
  return [hero.uniqueItem, hero.slots[0], hero.slots[1]].filter(
    (id): id is string => typeof id === 'string' && id.length > 0 && !id.endsWith('_spare'),
  );
}

export function bagHasItem(state: GameState, itemId: string): boolean {
  return state.storyBag.includes(itemId);
}

export function bagAdd(state: GameState, itemId: string): GameState {
  if (state.storyBag.includes(itemId)) return state;
  return { ...state, storyBag: [...state.storyBag, itemId] };
}

export function bagRemove(state: GameState, itemId: string): GameState {
  if (!state.storyBag.includes(itemId)) return state;
  return { ...state, storyBag: state.storyBag.filter((id) => id !== itemId) };
}

/** 02 §1.3: `group` does not include floor loot; `any` includes every living hero. */
export function hasItem(state: GameState, itemId: string, scope: ItemScope, groupId = state.activeGroupId): boolean {
  if (scope === 'bag') return bagHasItem(state, itemId);
  if (bagHasItem(state, itemId)) return true;
  const pool =
    scope === 'any'
      ? state.heroes.filter((hero) => hero.alive)
      : state.groups
          .filter((group) => group.id === groupId)
          .flatMap((group) => group.members.map((id) => heroById(state, id)));
  return pool.some((hero) => hero.alive && carriedItems(hero).includes(itemId));
}

/** True when a living member of the group has a free normal slot. */
export function groupHasFreeSlot(state: GameState, groupId = state.activeGroupId): boolean {
  const group = state.groups.find((entry) => entry.id === groupId);
  if (!group) return false;
  return group.members.some((id) => {
    const hero = heroById(state, id);
    return hero.alive && hero.slots.some((slot) => slot == null);
  });
}

export function grantToHero(state: GameState, heroId: string, itemId: string, signature: string): ItemResult {
  const hero = heroById(state, heroId);
  if (!hero.alive) return { ok: false, state, error: 'item.dead' };
  if (signature === itemId && !hero.uniqueItem) {
    return { ok: true, state: mapHero(state, heroId, (h) => ({ ...h, uniqueItem: itemId })) };
  }
  const index = hero.slots.findIndex((slot) => slot == null);
  if (index < 0) return { ok: false, state, error: 'item.full' };
  const slots: [string | null, string | null] = [hero.slots[0], hero.slots[1]];
  slots[index] = itemId;
  return { ok: true, state: mapHero(state, heroId, (h) => ({ ...h, slots })) };
}

export function grantItem(
  state: GameState,
  groupId: string,
  itemId: string,
  signatureOf: (heroId: string) => string,
): ItemResult {
  const group = groupById(state, groupId);
  for (const id of group.members) {
    const hero = heroById(state, id);
    if (hero.alive && signatureOf(id) === itemId && !hero.uniqueItem) {
      return grantToHero(state, id, itemId, signatureOf(id));
    }
  }
  for (const id of group.members) {
    const hero = heroById(state, id);
    if (!hero.alive) continue;
    if (hero.slots.some((slot) => slot == null)) return grantToHero(state, id, itemId, signatureOf(id));
  }
  return { ok: false, state, error: 'item.full' };
}

export function removeOne(state: GameState, heroId: string, itemId: string): GameState {
  return mapHero(state, heroId, (hero) => {
    if (hero.uniqueItem === itemId) return { ...hero, uniqueItem: null };
    const slots: [string | null, string | null] = [hero.slots[0], hero.slots[1]];
    const index = slots.findIndex((slot) => slot === itemId);
    if (index >= 0) slots[index] = null;
    return { ...hero, slots };
  });
}

export function holderOf(state: GameState, groupId: string, itemId: string): string | null {
  const group = groupById(state, groupId);
  for (const id of group.members) {
    const hero = heroById(state, id);
    if (hero.alive && carriedItems(hero).includes(itemId)) return id;
  }
  return null;
}

export function addFloorItem(state: GameState, roomId: string, itemId: string, x: number, y: number): GameState {
  return {
    ...state,
    floorItems: {
      ...state.floorItems,
      [roomId]: [...(state.floorItems[roomId] ?? []), { itemId, x, y }],
    },
  };
}

/** Adds several loose items to one tile in a single immutable update. */
export function dropItemsAt(
  state: GameState,
  roomId: string,
  x: number,
  y: number,
  itemIds: string[],
): GameState {
  if (itemIds.length === 0) return state;
  const list = state.floorItems[roomId] ?? [];
  return {
    ...state,
    floorItems: {
      ...state.floorItems,
      [roomId]: [...list, ...itemIds.map((itemId) => ({ itemId, x, y }))],
    },
  };
}

export function dropItem(state: GameState, heroId: string, itemId: string): ItemResult {
  const hero = heroById(state, heroId);
  if (!hero.alive) return { ok: false, state, error: 'item.dead' };
  if (!carriedItems(hero).includes(itemId)) return { ok: false, state, error: 'item.missing' };
  const group = state.groups.find((g) => g.id === hero.groupId);
  if (!group) return { ok: false, state, error: 'party.missing' };
  const next = removeOne(state, heroId, itemId);
  return { ok: true, state: addFloorItem(next, group.roomId, itemId, group.x, group.y) };
}

export function transferItem(
  state: GameState,
  fromId: string,
  toId: string,
  itemId: string,
  signatureOf: (heroId: string) => string,
): ItemResult {
  const from = heroById(state, fromId);
  if (!carriedItems(from).includes(itemId)) return { ok: false, state, error: 'item.missing' };
  if (from.groupId !== heroById(state, toId).groupId) return { ok: false, state, error: 'party.different_room' };
  const removed = removeOne(state, fromId, itemId);
  const granted = grantToHero(removed, toId, itemId, signatureOf(toId));
  if (!granted.ok) return { ok: false, state, error: granted.error };
  return granted;
}

/**
 * Interaction-driven floor pickup (Enter/Z on the group's tile, or the
 * `pickupFloor` event action). There is no automatic pickup on movement.
 * - `unique` / `spare` / `story` -> `storyBag` (`bagAdd` is idempotent);
 * - `normal` -> first living member of the group (in `members` order) with a
 *   free slot; when nobody has a free slot the item stays on the floor (`left`).
 */
export function pickupFloor(
  state: GameState,
  content: ContentDB,
  groupId: string,
  x: number,
  y: number,
  itemFilter?: string,
): PickupResult {
  const group = state.groups.find((entry) => entry.id === groupId);
  if (!group) return { state, picked: [], left: [] };
  const list = state.floorItems[group.roomId] ?? [];
  const indices: number[] = [];
  list.forEach((item, index) => {
    if (item.x === x && item.y === y && (!itemFilter || item.itemId === itemFilter)) indices.push(index);
  });
  let next = state;
  const picked: string[] = [];
  const left: string[] = [];
  const removed = new Set<number>();
  for (const index of indices) {
    const item = list[index];
    if (!item) continue;
    const def = content.items.find((entry) => entry.id === item.itemId);
    const category = def?.category ?? 'normal';
    if (category === 'unique' || category === 'spare' || category === 'story') {
      next = bagAdd(next, item.itemId);
      removed.add(index);
      picked.push(item.itemId);
      continue;
    }
    const currentGroup = next.groups.find((entry) => entry.id === groupId);
    const hero = currentGroup?.members
      .map((id) => heroById(next, id))
      .find((entry) => entry.alive && entry.slots.some((slot) => slot == null));
    if (!hero) {
      left.push(item.itemId);
      continue;
    }
    const slots: [string | null, string | null] = [hero.slots[0], hero.slots[1]];
    const slotIndex = slots.findIndex((slot) => slot == null);
    if (slotIndex < 0) {
      left.push(item.itemId);
      continue;
    }
    slots[slotIndex] = item.itemId;
    next = mapHero(next, hero.id, (entry) => ({ ...entry, slots }));
    removed.add(index);
    picked.push(item.itemId);
  }
  if (removed.size > 0) {
    const rest = list.filter((_, index) => !removed.has(index));
    const floorItems = { ...next.floorItems };
    if (rest.length > 0) floorItems[group.roomId] = rest;
    else delete floorItems[group.roomId];
    next = { ...next, floorItems };
  }
  return { state: next, picked, left };
}

/** Backwards-compatible alias used by EventRunner's `pickupFloor` action. */
export const pickupFloorAction = pickupFloor;

/**
 * Uses a held item outside combat. Healing items (the medkit) heal any living
 * hero of the active group, clamped to `maxHp`, and are consumed. At full HP
 * the item is not spent.
 */
export function useFieldItem(
  state: GameState,
  content: ContentDB,
  heroId: string,
  itemId: string,
  targetId: string,
): { state: GameState; error?: string; textKey?: string; vars?: Record<string, string | number> } {
  const hero = state.heroes.find((entry) => entry.id === heroId);
  if (!hero || !hero.alive || !carriedItems(hero).includes(itemId)) return { state, error: 'item.missing' };
  const item = content.items.find((entry) => entry.id === itemId);
  const target = state.heroes.find((entry) => entry.id === targetId && entry.alive);
  if (!item || !target) return { state, error: 'item.missing' };
  const effect = item.battleEffect;
  if (!effect || effect.type !== 'heal') return { state, error: 'item.not_now' };
  const active = activeGroup(state);
  if (!active || hero.groupId !== active.id || target.groupId !== active.id) {
    return { state, error: 'item.not_now' };
  }
  if (target.hp >= target.maxHp) return { state, error: 'item.not_now' };
  let next = state;
  if (item.consume === true || item.consumeOnUse === true) next = removeOne(next, heroId, itemId);
  const power = effect.power ?? 0;
  const hp = Math.min(target.maxHp, target.hp + power);
  const gained = hp - target.hp;
  next = mapHero(next, targetId, (entry) => ({ ...entry, hp }));
  return { state: next, textKey: 'item.healed', vars: { n: gained, name: targetId } };
}
