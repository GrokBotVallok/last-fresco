import type { GameState, GroupState } from '../core/schemas';
import { activeGroup, groupById, heroById, mapHero } from '../core/state';

export type PartyResult =
  | { ok: true; state: GameState }
  | { ok: false; state: GameState; error: string };

function nextGroupId(state: GameState): string {
  let n = 1;
  const ids = new Set(state.groups.map((g) => g.id));
  while (ids.has(`g${n}`)) n += 1;
  return `g${n}`;
}

export function switchGroup(state: GameState, groupId: string): PartyResult {
  if (!state.groups.some((g) => g.id === groupId)) {
    return { ok: false, state, error: 'party.missing' };
  }
  return { ok: true, state: { ...state, activeGroupId: groupId } };
}

export function splitGroup(state: GameState, groupId: string, movingIds: string[]): PartyResult {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return { ok: false, state, error: 'party.missing' };
  if (movingIds.length < 1) return { ok: false, state, error: 'party.none' };
  const unique = [...new Set(movingIds)];
  if (unique.length !== movingIds.length) return { ok: false, state, error: 'party.missing' };
  if (unique.some((id) => !group.members.includes(id))) return { ok: false, state, error: 'party.missing' };
  const stay = group.members.filter((id) => !unique.includes(id));
  if (stay.length < 1) return { ok: false, state, error: 'party.keep_one' };
  if (stay.length > 3 || unique.length > 3) return { ok: false, state, error: 'party.max' };
  const newId = nextGroupId(state);
  const created: GroupState = {
    id: newId,
    members: unique,
    roomId: group.roomId,
    x: group.x,
    y: group.y,
    dir: group.dir,
  };
  const groups = state.groups
    .map((g) => (g.id === group.id ? { ...g, members: stay } : g))
    .concat(created);
  const heroes = state.heroes.map((h) => (unique.includes(h.id) ? { ...h, groupId: newId } : h));
  return { ok: true, state: { ...state, groups, heroes } };
}

export function mergeGroups(state: GameState, keepId: string, absorbId: string): PartyResult {
  if (keepId === absorbId) return { ok: false, state, error: 'party.missing' };
  const keep = state.groups.find((g) => g.id === keepId);
  const absorb = state.groups.find((g) => g.id === absorbId);
  if (!keep || !absorb) return { ok: false, state, error: 'party.missing' };
  if (keep.roomId !== absorb.roomId) return { ok: false, state, error: 'party.different_room' };
  if (keep.members.length + absorb.members.length > 3) return { ok: false, state, error: 'party.max' };
  const members = [...keep.members, ...absorb.members];
  const heroes = state.heroes.map((h) => (absorb.members.includes(h.id) ? { ...h, groupId: keepId } : h));
  const groups = state.groups
    .filter((g) => g.id !== absorbId)
    .map((g) => (g.id === keepId ? { ...g, members } : g));
  const activeGroupId = state.activeGroupId === absorbId ? keepId : state.activeGroupId;
  return { ok: true, state: { ...state, heroes, groups, activeGroupId } };
}

/** Dead hero leaves the group. Their tools drop on the group's tile. */
export function killHero(state: GameState, heroId: string): GameState {
  const hero = heroById(state, heroId);
  if (!hero.alive) return state;
  const group = state.groups.find((g) => g.id === hero.groupId);
  const carried = [hero.uniqueItem, hero.slots[0], hero.slots[1]].filter((id): id is string => !!id);
  const floorItems = group
    ? {
        ...state.floorItems,
        [group.roomId]: [
          ...(state.floorItems[group.roomId] ?? []),
          ...carried.map((itemId) => ({ itemId, x: group.x, y: group.y })),
        ],
      }
    : state.floorItems;
  let next = mapHero(state, heroId, (h) => ({
    ...h,
    alive: false,
    hp: 0,
    uniqueItem: null,
    slots: [null, null],
    groupId: '',
  }));
  next = { ...next, floorItems, flags: { ...next.flags, [`hero_${heroId}_dead`]: true } };
  if (!group) return next;
  const members = group.members.filter((id) => id !== heroId);
  let groups = next.groups.map((g) => (g.id === group.id ? { ...g, members } : g));
  groups = groups.filter((g) => g.members.length > 0);
  let activeGroupId = next.activeGroupId;
  if (!groups.some((g) => g.id === activeGroupId)) activeGroupId = groups[0]?.id ?? '';
  return { ...next, groups, activeGroupId };
}

export function leaderId(state: GameState): string | null {
  const group = activeGroup(state);
  if (!group) return null;
  const living = group.members.find((id) => heroById(state, id).alive);
  return living ?? null;
}

export function regroupAt(
  state: GameState,
  roomId: string,
  at: { x: number; y: number },
): GameState {
  const living = state.heroes.filter((h) => h.alive).map((h) => h.id);
  const groups: GroupState[] = [];
  for (let i = 0; i < living.length; i += 3) {
    const members = living.slice(i, i + 3);
    groups.push({
      id: `g${groups.length + 1}`,
      members,
      roomId,
      x: at.x,
      y: at.y,
      dir: 'n',
    });
  }
  const memberGroup = new Map<string, string>();
  for (const group of groups) for (const id of group.members) memberGroup.set(id, group.id);
  const heroes = state.heroes.map((h) =>
    h.alive ? { ...h, groupId: memberGroup.get(h.id) ?? '' } : { ...h, groupId: '' },
  );
  return {
    ...state,
    heroes,
    groups,
    activeGroupId: groups[0]?.id ?? '',
    roomsVisited: state.roomsVisited.includes(roomId) ? state.roomsVisited : [...state.roomsVisited, roomId],
  };
}

export function sameRoomGroups(state: GameState, groupId: string): GroupState[] {
  const group = groupById(state, groupId);
  return state.groups.filter((g) => g.roomId === group.roomId && g.id !== group.id);
}
