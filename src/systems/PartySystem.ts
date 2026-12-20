import type { GameState, GroupState } from '../core/schemas';
import { activeGroup, groupById, heroById, mapHero } from '../core/state';
import { ENCOUNTER_COOLDOWN } from './EncounterSystem';
import { spawnDeath, type DeathPoint } from './DeathSystem';
import { GROUP_IDS } from './GameFactory';
import { deathDropItems, dropItemsAt } from './InventorySystem';

export type PartyResult =
  | { ok: true; state: GameState }
  | { ok: false; state: GameState; error: string };

export interface BecomeActiveInfo {
  groupId: string;
  roomId: string;
  previousGroupId: string | null;
}

export interface GroupWipeInfo {
  groupId: string;
  roomId: string;
  activatedGroupId: string | null;
}

export interface PartyHooks {
  onBecomeActive?: (info: BecomeActiveInfo) => void;
  onGroupWipe?: (info: GroupWipeInfo) => void;
}

export interface PartyOperationOptions {
  /** Session mode; merge/split/transfer are refused outside exploration/groups. */
  mode?: string;
}

export interface KillHeroOptions {
  /** The room where the hero died (battle/QTE/event); defaults to the group room. */
  roomId?: string;
  hooks?: PartyHooks;
  onBecomeActive?: PartyHooks['onBecomeActive'];
  onGroupWipe?: PartyHooks['onGroupWipe'];
}

export interface BecomeActiveResult {
  state: GameState;
  groupId: string | null;
  roomId: string | null;
  previousGroupId: string | null;
  becameActive: boolean;
}

/** Session modes where party operations are allowed (old `party` menu and future `groups` scene). */
const ALLOWED_PARTY_MODES = new Set(['explore', 'party', 'groups']);

function modeAllowed(options?: PartyOperationOptions | string): boolean {
  const mode = typeof options === 'string' ? options : options?.mode;
  return mode === undefined || ALLOWED_PARTY_MODES.has(mode);
}

function livingCount(state: GameState, group: GroupState): number {
  let count = 0;
  for (const id of group.members) {
    const hero = state.heroes.find((entry) => entry.id === id);
    if (hero?.alive) count += 1;
  }
  return count;
}

function isGroupAlive(state: GameState, group: GroupState): boolean {
  return livingCount(state, group) > 0;
}

function resetCooldown(state: GameState, value = ENCOUNTER_COOLDOWN): GameState {
  const current = state.counters.encounter_cooldown ?? 0;
  if (current === value) return state;
  return { ...state, counters: { ...state.counters, encounter_cooldown: value } };
}

function freeGroupId(state: GameState): string | null {
  return GROUP_IDS.find((id) => !state.groups.some((group) => group.id === id)) ?? null;
}

/**
 * Switches the active group. Only allowed after the vestibule introduction and
 * while two living groups exist; otherwise refuses with `party.no_second`.
 */
export function switchGroup(state: GameState, groupId: string): PartyResult {
  const target = state.groups.find((group) => group.id === groupId);
  if (!target) return { ok: false, state, error: 'party.missing' };
  if (state.flags.intro_vestibule_seen !== true) {
    return { ok: false, state, error: 'party.no_second' };
  }
  const livingGroups = state.groups.filter((group) => isGroupAlive(state, group));
  if (livingGroups.length < 2 || !isGroupAlive(state, target)) {
    return { ok: false, state, error: 'party.no_second' };
  }
  return { ok: true, state: { ...state, activeGroupId: groupId } };
}

/**
 * Moves a living hero between two living groups standing in the same room.
 * The hero is appended to the destination members; positions and the active
 * group are left unchanged.
 */
export function transferHero(
  state: GameState,
  heroId: string,
  fromGroupId: string,
  toGroupId: string,
  options?: PartyOperationOptions | string,
): PartyResult {
  if (!modeAllowed(options)) return { ok: false, state, error: 'party.now' };
  if (fromGroupId === toGroupId) return { ok: false, state, error: 'party.missing' };
  const from = state.groups.find((group) => group.id === fromGroupId);
  const to = state.groups.find((group) => group.id === toGroupId);
  if (!from || !to) return { ok: false, state, error: 'party.missing' };
  const hero = state.heroes.find((entry) => entry.id === heroId);
  if (!hero || !hero.alive || hero.groupId !== fromGroupId || !from.members.includes(heroId)) {
    return { ok: false, state, error: 'party.missing' };
  }
  if (!isGroupAlive(state, from) || !isGroupAlive(state, to)) {
    return { ok: false, state, error: 'party.missing' };
  }
  if (from.roomId !== to.roomId) return { ok: false, state, error: 'party.different_room' };
  if (livingCount(state, from) <= 1) return { ok: false, state, error: 'party.keep_one' };
  if (livingCount(state, to) >= 3 || to.members.length >= 3) {
    return { ok: false, state, error: 'party.max' };
  }
  const groups = state.groups.map((group) => {
    if (group.id === from.id) {
      return { ...group, members: group.members.filter((id) => id !== heroId) };
    }
    if (group.id === to.id) {
      return { ...group, members: [...group.members, heroId] };
    }
    return group;
  });
  const heroes = state.heroes.map((entry) => (entry.id === heroId ? { ...entry, groupId: to.id } : entry));
  return { ok: true, state: { ...state, groups, heroes } };
}

/**
 * Splits a single living group (at least two living members) into two groups.
 * The new group takes the free canonical id (`group_a`/`group_b`), stays on
 * the same tile/direction and is not active; `activeGroupId` is unchanged.
 */
export function splitGroup(
  state: GameState,
  groupId: string,
  movingIds: string[],
  options?: PartyOperationOptions | string,
): PartyResult {
  if (!modeAllowed(options)) return { ok: false, state, error: 'party.now' };
  const group = state.groups.find((entry) => entry.id === groupId);
  if (!group) return { ok: false, state, error: 'party.missing' };
  if (state.groups.filter((entry) => isGroupAlive(state, entry)).length !== 1 || !isGroupAlive(state, group)) {
    return { ok: false, state, error: 'party.now' };
  }
  if (movingIds.length < 1) return { ok: false, state, error: 'party.none' };
  const unique = [...new Set(movingIds)];
  if (unique.length !== movingIds.length) return { ok: false, state, error: 'party.missing' };
  for (const id of unique) {
    const hero = state.heroes.find((entry) => entry.id === id);
    if (!hero || !hero.alive || hero.groupId !== groupId || !group.members.includes(id)) {
      return { ok: false, state, error: 'party.missing' };
    }
  }
  const stay = group.members.filter((id) => !unique.includes(id));
  if (stay.length < 1) return { ok: false, state, error: 'party.keep_one' };
  if (stay.length > 3 || unique.length > 3) return { ok: false, state, error: 'party.max' };
  const newId = freeGroupId(state);
  if (!newId) return { ok: false, state, error: 'party.now' };
  const created: GroupState = {
    id: newId,
    members: unique,
    roomId: group.roomId,
    x: group.x,
    y: group.y,
    dir: group.dir,
  };
  const groups = state.groups
    .map((entry) => (entry.id === group.id ? { ...entry, members: stay } : entry))
    .concat(created);
  const heroes = state.heroes.map((entry) => (unique.includes(entry.id) ? { ...entry, groupId: newId } : entry));
  return { ok: true, state: { ...state, groups, heroes } };
}

/**
 * Merges two groups in the same room (total at most three heroes). The active
 * group always survives with its id/position/order; the other group's heroes
 * are appended to its members and that group is removed. Refused before
 * `intro_vestibule_seen` and outside exploration/groups mode.
 */
export function mergeGroups(
  state: GameState,
  keepId: string,
  absorbId: string,
  options?: PartyOperationOptions | string,
): PartyResult {
  if (!modeAllowed(options)) return { ok: false, state, error: 'party.now' };
  if (state.flags.intro_vestibule_seen !== true) {
    return { ok: false, state, error: 'party.now' };
  }
  if (keepId === absorbId) return { ok: false, state, error: 'party.missing' };
  const keep = state.groups.find((group) => group.id === keepId);
  const absorb = state.groups.find((group) => group.id === absorbId);
  if (!keep || !absorb) return { ok: false, state, error: 'party.missing' };
  if (!isGroupAlive(state, keep) || !isGroupAlive(state, absorb)) {
    return { ok: false, state, error: 'party.missing' };
  }
  if (keep.roomId !== absorb.roomId) return { ok: false, state, error: 'party.different_room' };
  if (keep.members.length + absorb.members.length > 3) {
    return { ok: false, state, error: 'party.max' };
  }
  const active = state.groups.find((group) => group.id === state.activeGroupId);
  const survivor = active && (active.id === keepId || active.id === absorbId) ? active : keep;
  const other = survivor.id === keepId ? absorb : keep;
  const members = [...survivor.members, ...other.members];
  const heroes = state.heroes.map((hero) =>
    other.members.includes(hero.id) ? { ...hero, groupId: survivor.id } : hero,
  );
  const groups = state.groups
    .filter((group) => group.id !== other.id)
    .map((group) => (group.id === survivor.id ? { ...group, members } : group));
  return { ok: true, state: { ...state, heroes, groups, activeGroupId: survivor.id } };
}

function deathRoomFor(
  state: GameState,
  group: GroupState | undefined,
  heroId: string,
  options?: KillHeroOptions | string,
): DeathPoint | null {
  const override = typeof options === 'string' ? options : options?.roomId;
  if (group) return { roomId: override ?? group.roomId, x: group.x, y: group.y, dir: group.dir };
  if (override) {
    const fallback = activeGroup(state);
    if (fallback) return { roomId: override, x: fallback.x, y: fallback.y, dir: fallback.dir };
  }
  void heroId;
  return null;
}

function hooksOf(options?: KillHeroOptions | string): PartyHooks {
  if (!options || typeof options === 'string') return {};
  return {
    onBecomeActive: options.hooks?.onBecomeActive ?? options.onBecomeActive,
    onGroupWipe: options.hooks?.onGroupWipe ?? options.onGroupWipe,
  };
}

/**
 * Kills a hero:
 * - sets `flags.hero_<id>_dead`, `alive = false`, `hp = 0`;
 * - removes the hero from `group.members` and clears carried items;
 * - drops `uniqueItem` + non-empty slots on the group's tile (not `*_spare`,
 *   `storyBag` untouched);
 * - records the corpse and a deterministic blood decal at the death tile
 *   (`state.deaths`, #32; `roomId` override from battle/QTE/event is honoured);
 * - deletes an emptied group, switches `activeGroupId` to the other living
 *   group (calling `onBecomeActive`) or leaves no groups when the party is dead;
 * - applies the encounter cooldown when a group is wiped.
 */
export function killHero(
  state: GameState,
  heroId: string,
  options?: KillHeroOptions | string,
): GameState {
  const hero = state.heroes.find((entry) => entry.id === heroId);
  if (!hero || !hero.alive) return state;
  const group =
    state.groups.find((entry) => entry.members.includes(heroId)) ??
    state.groups.find((entry) => entry.id === hero.groupId);
  const hooks = hooksOf(options);
  const deathPoint = deathRoomFor(state, group, heroId, options);
  const carried = deathDropItems(hero);
  let next = mapHero(state, heroId, (entry) => ({
    ...entry,
    alive: false,
    hp: 0,
    uniqueItem: null,
    slots: [null, null],
    groupId: '',
  }));
  if (deathPoint) {
    next = spawnDeath(next, heroId, deathPoint).state;
  }
  if (deathPoint && carried.length > 0) {
    next = dropItemsAt(next, deathPoint.roomId, deathPoint.x, deathPoint.y, carried);
  }
  next = { ...next, flags: { ...next.flags, [`hero_${heroId}_dead`]: true } };
  if (!group) return next;

  const previousActiveId = next.activeGroupId;
  const previousActiveGroup = next.groups.find((entry) => entry.id === previousActiveId);
  const groups = next.groups
    .map((entry) =>
      entry.id === group.id ? { ...entry, members: entry.members.filter((id) => id !== heroId) } : entry,
    )
    .filter((entry) => entry.members.length > 0 && isGroupAlive(next, entry));
  const groupRemoved = !groups.some((entry) => entry.id === group.id);
  let activeGroupId = previousActiveId;
  if (!groups.some((entry) => entry.id === activeGroupId)) {
    activeGroupId = groups[0]?.id ?? '';
  }
  next = { ...next, groups, activeGroupId };
  if (groupRemoved) {
    next = resetCooldown(next);
    hooks.onGroupWipe?.({
      groupId: group.id,
      roomId: deathPoint?.roomId ?? group.roomId,
      activatedGroupId: activeGroupId.length > 0 ? activeGroupId : null,
    });
  }
  if (activeGroupId.length > 0 && activeGroupId !== previousActiveId) {
    const active = groups.find((entry) => entry.id === activeGroupId);
    if (previousActiveGroup && active) {
      hooks.onBecomeActive?.({
        groupId: active.id,
        roomId: active.roomId,
        previousGroupId: previousActiveId,
      });
    }
  }
  return next;
}

/** Kills every living member of a group (GroupWipe) and resets the encounter cooldown. */
export function groupWipe(
  state: GameState,
  groupId = state.activeGroupId,
  options?: KillHeroOptions | string,
): GameState {
  let next = state;
  const group = state.groups.find((entry) => entry.id === groupId);
  if (!group) return state;
  for (const heroId of [...group.members]) {
    const current = next.groups.find((entry) => entry.id === groupId);
    if (!current?.members.includes(heroId)) continue;
    const hero = next.heroes.find((entry) => entry.id === heroId);
    if (!hero?.alive) continue;
    next = killHero(next, heroId, options);
  }
  if (next.groups.some((entry) => entry.id === groupId)) {
    const previousActiveId = next.activeGroupId;
    const groups = next.groups.filter((entry) => entry.id !== groupId && isGroupAlive(next, entry));
    const activeGroupId = groups.some((entry) => entry.id === previousActiveId)
      ? previousActiveId
      : groups[0]?.id ?? '';
    next = { ...next, groups, activeGroupId };
    const hooks = hooksOf(options);
    hooks.onGroupWipe?.({
      groupId,
      roomId: group.roomId,
      activatedGroupId: activeGroupId.length > 0 ? activeGroupId : null,
    });
    if (activeGroupId.length > 0 && activeGroupId !== previousActiveId) {
      const active = groups.find((entry) => entry.id === activeGroupId);
      if (active) {
        hooks.onBecomeActive?.({
          groupId: active.id,
          roomId: active.roomId,
          previousGroupId: previousActiveId,
        });
      }
    }
  }
  return resetCooldown(next);
}

/** Alias used by callers that prefer the verb-first name. */
export const wipeGroup = groupWipe;

/**
 * Resolves the active group after a switch or a GroupWipe. Returns the active
 * group's room so Session can re-run its `onEnter` event (`onBecomeActive`).
 */
export function onBecomeActive(state: GameState, previousActiveGroupId?: string): BecomeActiveResult {
  const explicitPrevious = previousActiveGroupId !== undefined;
  const living = state.groups.filter((group) => isGroupAlive(state, group));
  const current =
    living.find((group) => group.id === state.activeGroupId) ?? living[0] ?? null;
  const next =
    current && current.id !== state.activeGroupId ? { ...state, activeGroupId: current.id } : state;
  return {
    state: next,
    groupId: current?.id ?? null,
    roomId: current?.roomId ?? null,
    previousGroupId: explicitPrevious ? previousActiveGroupId : state.activeGroupId,
    becameActive: current !== null && (!explicitPrevious || current.id !== previousActiveGroupId),
  };
}

export function becomeActiveRoom(state: GameState): string | null {
  return onBecomeActive(state).roomId;
}

/** Checks the group invariants from PLAN §2.2; returns a list of violations. */
export function validatePartyInvariants(state: GameState): string[] {
  const errors: string[] = [];
  const ids = state.groups.map((group) => group.id);
  if (new Set(ids).size !== ids.length) errors.push('duplicate group id');
  if (state.groups.length > GROUP_IDS.length) errors.push('too many groups');
  for (const id of ids) {
    if (!(GROUP_IDS as readonly string[]).includes(id)) errors.push(`non-canonical group id: ${id}`);
  }
  const seen = new Map<string, number>();
  for (const group of state.groups) {
    if (group.members.length < 1 || group.members.length > 3) {
      errors.push(`group ${group.id}: members out of range`);
    }
    for (const heroId of group.members) {
      seen.set(heroId, (seen.get(heroId) ?? 0) + 1);
      const hero = state.heroes.find((entry) => entry.id === heroId);
      if (!hero) {
        errors.push(`group ${group.id}: unknown hero ${heroId}`);
        continue;
      }
      if (!hero.alive) errors.push(`group ${group.id}: dead hero ${heroId}`);
      if (hero.groupId !== group.id) errors.push(`hero ${heroId}: groupId mismatch`);
    }
  }
  for (const hero of state.heroes) {
    if (hero.alive) {
      if ((seen.get(hero.id) ?? 0) !== 1) errors.push(`living hero ${hero.id}: not in exactly one group`);
      const group = state.groups.find((entry) => entry.id === hero.groupId);
      if (!group || !group.members.includes(hero.id)) errors.push(`living hero ${hero.id}: invalid groupId`);
    } else {
      if ((seen.get(hero.id) ?? 0) > 0) errors.push(`dead hero ${hero.id}: still in a group`);
      if (hero.groupId !== '') errors.push(`dead hero ${hero.id}: groupId not cleared`);
    }
  }
  if (state.groups.length === 0) {
    if (state.activeGroupId !== '') errors.push('activeGroupId must be empty without groups');
  } else if (!ids.includes(state.activeGroupId)) {
    errors.push('activeGroupId does not reference an existing group');
  }
  return errors;
}

/** Same as `validatePartyInvariants` under a shorter name. */
export const partyInvariants = validatePartyInvariants;

export function assertPartyInvariants(state: GameState): void {
  const errors = validatePartyInvariants(state);
  if (errors.length > 0) throw new Error(`party invariants: ${errors.join('; ')}`);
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
  const living = state.heroes.filter((hero) => hero.alive).map((hero) => hero.id);
  const groups: GroupState[] = [];
  for (let i = 0; i < living.length; i += 3) {
    const id = GROUP_IDS[groups.length];
    if (!id) throw new Error('group:count');
    const members = living.slice(i, i + 3);
    groups.push({
      id,
      members,
      roomId,
      x: at.x,
      y: at.y,
      dir: 'n',
    });
  }
  const memberGroup = new Map<string, string>();
  for (const group of groups) for (const id of group.members) memberGroup.set(id, group.id);
  const heroes = state.heroes.map((hero) =>
    hero.alive ? { ...hero, groupId: memberGroup.get(hero.id) ?? '' } : { ...hero, groupId: '' },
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
