import { describe, expect, it } from 'vitest';
import { activeGroup, heroById } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import { killHero, mergeGroups, splitGroup, switchGroup } from '../../src/systems/PartySystem';
import { content } from '../helpers';

describe('PartySystem', () => {
  it('starts as two groups of at most three', async () => {
    const db = await content();
    const state = createNewGame(db, 3);
    expect(state.groups.map((group) => group.members.length).sort()).toEqual([2, 3]);
    expect(state.groups.every((group) => group.members.length <= 3 && group.members.length >= 1)).toBe(true);
    expect(activeGroup(state)?.id).toBe('group_a');
  });

  it('splits, merges, and refuses a fourth member', async () => {
    const db = await content();
    let state = createNewGame(db, 3);
    const split = splitGroup(state, 'group_a', ['nina']);
    expect(split.ok).toBe(true);
    if (!split.ok) return;
    state = split.state;
    expect(state.groups.find((group) => group.id === 'group_a')?.members).toEqual(['lev', 'asya']);
    const created = state.groups.find((group) => group.members.includes('nina'));
    expect(created?.members).toEqual(['nina']);
    expect(splitGroup(state, 'group_a', ['lev', 'asya']).ok).toBe(false);
    expect(splitGroup(state, 'group_a', []).ok).toBe(false);
    const merged = mergeGroups(state, 'group_b', created?.id ?? '');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    state = merged.state;
    expect(state.groups.find((group) => group.id === 'group_b')?.members.length).toBe(3);
    const tooBig = mergeGroups(state, 'group_a', 'group_b');
    expect(tooBig.ok).toBe(false);
    if (tooBig.ok) return;
    expect(tooBig.error).toBe('party.max');
  });

  it('refuses to merge groups that are in different rooms', async () => {
    const db = await content();
    let state = createNewGame(db, 3);
    state = {
      ...state,
      groups: state.groups.map((group) => (group.id === 'group_b' ? { ...group, roomId: 'corridor' } : group)),
    };
    const merged = mergeGroups(state, 'group_a', 'group_b');
    expect(merged.ok).toBe(false);
    if (merged.ok) return;
    expect(merged.error).toBe('party.different_room');
  });

  it('drops a dead hero tools on the room floor and leaves the group', async () => {
    const db = await content();
    let state = createNewGame(db, 3);
    const group = activeGroup(state);
    if (!group) throw new Error('group');
    state = killHero(state, 'lev');
    const lev = heroById(state, 'lev');
    expect(lev.alive).toBe(false);
    expect(lev.uniqueItem).toBeNull();
    expect(state.floorItems.hall).toContainEqual({ itemId: 'lighter', x: group.x, y: group.y });
    expect(state.groups.find((entry) => entry.id === 'group_a')?.members.includes('lev')).toBe(false);
    state = killHero(state, 'asya');
    state = killHero(state, 'nina');
    expect(state.groups.some((entry) => entry.id === 'group_a')).toBe(false);
    expect(state.activeGroupId).toBe('group_b');
    expect(switchGroup(state, 'group_b').ok).toBe(true);
  });
});
