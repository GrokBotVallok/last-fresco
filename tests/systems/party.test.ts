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
    expect(activeGroup(state)?.id).toBe('g1');
  });

  it('splits, merges, and refuses a fourth member', async () => {
    const db = await content();
    let state = createNewGame(db, 3);
    const split = splitGroup(state, 'g1', ['nina']);
    expect(split.ok).toBe(true);
    if (!split.ok) return;
    state = split.state;
    expect(state.groups.find((group) => group.id === 'g1')?.members).toEqual(['lev', 'asya']);
    const created = state.groups.find((group) => group.members.includes('nina'));
    expect(created?.members).toEqual(['nina']);
    expect(splitGroup(state, 'g1', ['lev', 'asya']).ok).toBe(false);
    expect(splitGroup(state, 'g1', []).ok).toBe(false);
    const merged = mergeGroups(state, 'g2', created?.id ?? '');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    state = merged.state;
    expect(state.groups.find((group) => group.id === 'g2')?.members.length).toBe(3);
    const tooBig = mergeGroups(state, 'g1', 'g2');
    expect(tooBig.ok).toBe(false);
    if (tooBig.ok) return;
    expect(tooBig.error).toBe('party.max');
  });

  it('refuses to merge groups that are in different rooms', async () => {
    const db = await content();
    let state = createNewGame(db, 3);
    state = {
      ...state,
      groups: state.groups.map((group) => (group.id === 'g2' ? { ...group, roomId: 'corridor' } : group)),
    };
    const merged = mergeGroups(state, 'g1', 'g2');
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
    expect(state.floorItems).toContainEqual({ itemId: 'lighter', roomId: 'hall', x: group.x, y: group.y });
    expect(state.groups.find((entry) => entry.id === 'g1')?.members.includes('lev')).toBe(false);
    state = killHero(state, 'asya');
    state = killHero(state, 'nina');
    expect(state.groups.some((entry) => entry.id === 'g1')).toBe(false);
    expect(state.activeGroupId).toBe('g2');
    expect(switchGroup(state, 'g2').ok).toBe(true);
  });
});
