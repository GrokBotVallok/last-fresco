import type { EndingDef, GameState } from '../core/schemas';
import {
  ENDING_1_ID,
  ENDING_2_ID,
  ENDING_3_ID,
  ENDING_3_VARIANT_FINISHED,
  ENDING_3_VARIANT_LEFT_WITH_TRUTH,
  resolveEnding,
  resolveEndingText,
} from '../systems/EndingSystem';
import { availableFinalChoices, isFinalChoiceAvailable } from '../systems/FinalChoiceSystem';
import type { FinalChoice } from '../core/finalConfig';

export interface EndingViewModel {
  endingId: string;
  titleKey: string;
  bodyKeys: string[];
  extraKeys: string[];
  fallback: boolean;
}

export interface FinalChoiceOptionView {
  id: FinalChoice;
  labelKey: string;
}

export interface FinalChoiceViewModel {
  required: boolean;
  options: FinalChoiceOptionView[];
  /** Mandatory choice cannot be dismissed with Esc/X. */
  cancelCloses: boolean;
}

const ENDING_3_VARIANT_KEYS: Record<number, string> = {
  [ENDING_3_VARIANT_FINISHED]: 'ending.e3.finished',
  [ENDING_3_VARIANT_LEFT_WITH_TRUTH]: 'ending.e3.left',
};

/**
 * Text keys for EndingScene. `ending_3` stays one id; variant lines come from
 * `resolveEndingText`. Missing content falls back to `ending_0`.
 */
export function endingViewModel(state: GameState, endings: EndingDef[]): EndingViewModel {
  const ending = resolveEnding(endings, state);
  const text = resolveEndingText(state, endings);
  const extraKeys: string[] = [];
  if (text.endingId === ENDING_3_ID && text.variant !== null) {
    if (text.mentionFallen) extraKeys.push('ending.e3.left_fallen');
    else extraKeys.push(ENDING_3_VARIANT_KEYS[text.variant] ?? 'ending.e3.unfinished');
  }
  if (text.finishFaceDetail && (text.endingId === ENDING_1_ID || text.endingId === ENDING_2_ID)) {
    extraKeys.push(text.endingId === ENDING_1_ID ? 'ending.e1.finish' : 'ending.e2.finish');
  }
  const known = endings.some((entry) => entry.id === ending.id);
  return {
    endingId: ending.id,
    titleKey: ending.titleKey,
    bodyKeys: [...ending.bodyKeys],
    extraKeys,
    fallback: !known,
  };
}

/** Final-choice screen model: finish/leave after Seversky if truth_count >= 5. */
export function finalChoiceViewModel(state: GameState): FinalChoiceViewModel {
  const required = isFinalChoiceAvailable(state) && state.finalChoice === null;
  const options = required
    ? availableFinalChoices(state).map((id) => ({
        id,
        labelKey: id === 'finish' ? 'final_choice.finish' : 'final_choice.leave',
      }))
    : [];
  return { required, options, cancelCloses: false };
}
