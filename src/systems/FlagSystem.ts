import type { GameState } from '../core/schemas';

export function hasFlag(state: GameState, flag: string): boolean {
  return state.flags[flag] === true;
}

export function setFlag(state: GameState, flag: string, value = true): GameState {
  if (state.flags[flag] === value) return state;
  return { ...state, flags: { ...state.flags, [flag]: value } };
}

export function clearFlag(state: GameState, flag: string): GameState {
  return setFlag(state, flag, false);
}
