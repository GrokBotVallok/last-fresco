import { describe, expect, it } from 'vitest';
import { activeGroup, groupById, groupMembers, heroById, livingHeroes, mapGroup, mapHero, survivors } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('state helpers', () => {
  it('finds heroes, groups and the active group', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    const group = activeGroup(state);
    expect(group?.id).toBe(state.activeGroupId);
    expect(heroById(state, state.heroes[0]?.id ?? '').id).toBe(state.heroes[0]?.id);
    expect(groupById(state, group?.id ?? '').id).toBe(group?.id);
    expect(groupMembers(state, group?.id ?? '').map((hero) => hero.id)).toEqual(group?.members);
    expect(() => heroById(state, 'nobody')).toThrow('hero:nobody');
    expect(() => groupById(state, 'none')).toThrow('group:none');
  });

  it('updates heroes and groups immutably', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    const heroId = state.heroes[0]?.id ?? '';
    const nextHero = mapHero(state, heroId, (hero) => ({ ...hero, hp: hero.hp - 1 }));
    expect(nextHero).not.toBe(state);
    expect(heroById(nextHero, heroId).hp).toBe(heroById(state, heroId).hp - 1);
    expect(heroById(state, heroId).hp).toBe(heroById(state, heroId).maxHp);
    expect(() => mapHero(state, 'nobody', (hero) => hero)).toThrow('hero:nobody');

    const groupId = state.activeGroupId;
    const nextGroup = mapGroup(state, groupId, (group) => ({ ...group, dir: 'n' }));
    expect(groupById(nextGroup, groupId).dir).toBe('n');
    expect(groupById(state, groupId).dir).not.toBe('n');
    expect(() => mapGroup(state, 'none', (group) => group)).toThrow('group:none');
  });

  it('counts living heroes and survivors', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    expect(livingHeroes(state)).toHaveLength(state.heroes.length);
    expect(survivors(state)).toBe(state.heroes.length);
    const firstId = state.heroes[0]?.id ?? '';
    const fallen = mapHero(state, firstId, (hero) => ({ ...hero, alive: false, hp: 0 }));
    expect(survivors(fallen)).toBe(state.heroes.length - 1);
    expect(livingHeroes(fallen).some((hero) => hero.id === firstId)).toBe(false);
  });

  it('returns null when the active group is missing', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    expect(activeGroup({ ...state, activeGroupId: 'none' })).toBeNull();
  });
});
