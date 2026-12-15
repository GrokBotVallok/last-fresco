import type { ContentDB } from '../core/ContentLoader';
import type { GameState, HeroState } from '../core/schemas';
import { groupById, heroById, mapHero } from '../core/state';

export type ItemResult =
  | { ok: true; state: GameState }
  | { ok: false; state: GameState; error: string };

export function carriedItems(hero: HeroState): string[] {
  return [hero.uniqueItem, hero.slots[0], hero.slots[1]].filter((id): id is string => !!id);
}

export function groupHasItem(state: GameState, groupId: string, itemId: string): boolean {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return false;
  for (const id of group.members) {
    const hero = heroById(state, id);
    if (hero.alive && carriedItems(hero).includes(itemId)) return true;
  }
  // Same-room floor loot still solves the puzzle, so a full pack cannot softlock this room.
  return state.floorItems.some((item) => item.roomId === group.roomId && item.itemId === itemId);
}

export function grantToHero(
  state: GameState,
  heroId: string,
  itemId: string,
  signature: string,
): ItemResult {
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

export function dropItem(state: GameState, heroId: string, itemId: string): ItemResult {
  const hero = heroById(state, heroId);
  if (!hero.alive) return { ok: false, state, error: 'item.dead' };
  if (!carriedItems(hero).includes(itemId)) return { ok: false, state, error: 'item.missing' };
  const group = state.groups.find((g) => g.id === hero.groupId);
  if (!group) return { ok: false, state, error: 'party.missing' };
  const next = removeOne(state, heroId, itemId);
  return {
    ok: true,
    state: {
      ...next,
      floorItems: [...next.floorItems, { itemId, roomId: group.roomId, x: group.x, y: group.y }],
    },
  };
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
  const here = state.floorItems.filter((item) => item.roomId === roomId && item.x === x && item.y === y);
  const rest = state.floorItems.filter((item) => !(item.roomId === roomId && item.x === x && item.y === y));
  let next: GameState = { ...state, floorItems: rest };
  const picked: string[] = [];
  const left: string[] = [];
  for (const item of here) {
    const granted = grantItem(next, groupId, item.itemId, signatureOf);
    if (granted.ok) {
      next = granted.state;
      picked.push(item.itemId);
    } else {
      left.push(item.itemId);
      next = { ...next, floorItems: [...next.floorItems, item] };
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
  if (item.battle !== 'heal') return { state, error: 'item.not_now' };
  let next = state;
  if (item.initialCharges != null) {
    const left = next.charges[itemId] ?? 0;
    if (left <= 0) return { state, error: 'item.empty' };
    next = { ...next, charges: { ...next.charges, [itemId]: left - 1 } };
  }
  if (item.consume) next = removeOne(next, heroId, itemId);
  const hp = Math.min(target.maxHp, target.hp + item.power);
  const gained = hp - target.hp;
  next = mapHero(next, targetId, (entry) => ({ ...entry, hp }));
  return { state: next, textKey: 'item.healed', vars: { n: gained, name: targetId } };
}
