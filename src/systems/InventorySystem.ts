import type { ContentDB } from '../core/ContentLoader';
import type { GameState, HeroState, ItemScope } from '../core/schemas';
import { groupById, heroById, mapHero } from '../core/state';

export type ItemResult =
  | { ok: true; state: GameState }
  | { ok: false; state: GameState; error: string };

export function carriedItems(hero: HeroState): string[] {
  return [hero.uniqueItem, hero.slots[0], hero.slots[1]].filter((id): id is string => !!id);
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
export function hasItem(state: GameState, itemId: string, scope: ItemScope): boolean {
  if (scope === 'bag') return bagHasItem(state, itemId);
  if (bagHasItem(state, itemId)) return true;
  const pool =
    scope === 'any'
      ? state.heroes.filter((hero) => hero.alive)
      : state.groups.filter((group) => group.id === state.activeGroupId).flatMap((group) => group.members.map((id) => heroById(state, id)));
  return pool.some((hero) => hero.alive && carriedItems(hero).includes(itemId));
}

export function groupHasItem(state: GameState, groupId: string, itemId: string): boolean {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return false;
  for (const id of group.members) {
    const hero = heroById(state, id);
    if (hero.alive && carriedItems(hero).includes(itemId)) return true;
  }
  // Legacy vertical-slice behaviour: same-room floor loot still solves the puzzle.
  return (state.floorItems[group.roomId] ?? []).some((item) => item.itemId === itemId);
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

export function pickupAt(
  state: GameState,
  groupId: string,
  roomId: string,
  x: number,
  y: number,
  signatureOf: (heroId: string) => string,
): { state: GameState; picked: string[]; left: string[] } {
  const all = state.floorItems[roomId] ?? [];
  const here = all.filter((item) => item.x === x && item.y === y);
  const rest = all.filter((item) => !(item.x === x && item.y === y));
  const floorItems: Record<string, typeof all> = { ...state.floorItems };
  if (rest.length > 0) floorItems[roomId] = rest;
  else delete floorItems[roomId];
  let next: GameState = { ...state, floorItems };
  const picked: string[] = [];
  const left: string[] = [];
  for (const item of here) {
    const granted = grantItem(next, groupId, item.itemId, signatureOf);
    if (granted.ok) {
      next = granted.state;
      picked.push(item.itemId);
    } else {
      left.push(item.itemId);
      next = addFloorItem(next, roomId, item.itemId, item.x, item.y);
    }
  }
  return { state: next, picked, left };
}

export function useFieldItem(
  state: GameState,
  content: ContentDB,
  heroId: string,
  itemId: string,
  targetId: string,
): { state: GameState; error?: string; textKey?: string; vars?: Record<string, string | number> } {
  const hero = heroById(state, heroId);
  if (!hero.alive || !carriedItems(hero).includes(itemId)) return { state, error: 'item.missing' };
  const item = content.items.find((entry) => entry.id === itemId);
  const target = state.heroes.find((entry) => entry.id === targetId && entry.alive);
  if (!item || !target) return { state, error: 'item.missing' };
  const effect = item.battleEffect;
  if (!effect || effect.type !== 'heal') return { state, error: 'item.not_now' };
  let next = state;
  if (item.consume === true || item.consumeOnUse === true) next = removeOne(next, heroId, itemId);
  const power = effect.power ?? 0;
  const hp = Math.min(target.maxHp, target.hp + power);
  const gained = hp - target.hp;
  next = mapHero(next, targetId, (entry) => ({ ...entry, hp }));
  return { state: next, textKey: 'item.healed', vars: { n: gained, name: targetId } };
}
