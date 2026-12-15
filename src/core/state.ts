import type { GameState, GroupState, HeroState } from './schemas';

export function heroById(state: GameState, id: string): HeroState {
  const hero = state.heroes.find((h) => h.id === id);
  if (!hero) throw new Error(`hero:${id}`);
  return hero;
}

export function groupById(state: GameState, id: string): GroupState {
  const group = state.groups.find((g) => g.id === id);
  if (!group) throw new Error(`group:${id}`);
  return group;
}

export function activeGroup(state: GameState): GroupState | null {
  return state.groups.find((g) => g.id === state.activeGroupId) ?? null;
}

export function mapHero(state: GameState, id: string, fn: (hero: HeroState) => HeroState): GameState {
  if (!state.heroes.some((h) => h.id === id)) throw new Error(`hero:${id}`);
  return { ...state, heroes: state.heroes.map((h) => (h.id === id ? fn(h) : h)) };
}

export function mapGroup(state: GameState, id: string, fn: (group: GroupState) => GroupState): GameState {
  if (!state.groups.some((g) => g.id === id)) throw new Error(`group:${id}`);
  return { ...state, groups: state.groups.map((g) => (g.id === id ? fn(g) : g)) };
}

export function livingHeroes(state: GameState): HeroState[] {
  return state.heroes.filter((h) => h.alive);
}

export function survivors(state: GameState): number {
  return livingHeroes(state).length;
}

export function groupMembers(state: GameState, groupId: string): HeroState[] {
  const group = groupById(state, groupId);
  return group.members.map((id) => heroById(state, id));
}
