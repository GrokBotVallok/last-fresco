import {
  BOSS_SEVERSKY_DEAD_FLAG,
  FINAL_CHOICE_VALUES,
  TRUTH_COUNT_COUNTER,
  TRUTH_COUNT_THRESHOLD,
  type FinalChoice,
} from '../core/finalConfig';
import type { GameState } from '../core/schemas';

export function isValidFinalChoice(value: unknown): value is FinalChoice {
  return typeof value === 'string' && (FINAL_CHOICE_VALUES as readonly string[]).includes(value);
}

/** Choice appears after `boss_seversky` falls and only if `truth_count >= 5`. */
export function isFinalChoiceAvailable(state: GameState): boolean {
  const truth = state.counters[TRUTH_COUNT_COUNTER] ?? 0;
  return state.flags[BOSS_SEVERSKY_DEAD_FLAG] === true && truth >= TRUTH_COUNT_THRESHOLD;
}

export function availableFinalChoices(state: GameState): FinalChoice[] {
  return isFinalChoiceAvailable(state) ? [...FINAL_CHOICE_VALUES] : [];
}

/**
 * Writes `finish`/`leave` when the choice is available.
 * Repeating the same value is a no-op; a later different value is ignored.
 */
export function applyFinalChoice(state: GameState, choice: unknown): GameState {
  if (!isValidFinalChoice(choice) || !isFinalChoiceAvailable(state)) return state;
  if (state.finalChoice === choice) return state;
  if (state.finalChoice !== null) return state;
  return { ...state, finalChoice: choice };
}
