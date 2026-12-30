import type { EndingDef, GameState, HeroDef } from '../core/schemas';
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
import { portraitFrame, type PortraitExpression } from './portraits';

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

/**
 * Epilogue wall of the five (T4 #130, docs/DESIGN-T4-epilogues.md §3):
 * `ending.epilogue.<heroId>.<state>.pN` plus the step-2 lead line and the two
 * footer labels. Key segments follow the existing `ending.zero.*` / `ending.e5.*` style.
 */
export const EPILOGUE_KEY_BASE = 'ending.epilogue';
export const EPILOGUE_LEAD_BASE = `${EPILOGUE_KEY_BASE}.lead`;
/** Step-1 footer label: «Пятеро» — opens the wall. */
export const EPILOGUE_ENTER_KEY = `${EPILOGUE_KEY_BASE}.enter`;
/** Step-2 footer label: «К тексту» — returns to the ending text (user decision 30.12.2026). */
export const EPILOGUE_OPEN_KEY = `${EPILOGUE_KEY_BASE}.open`;
export const EPILOGUE_STATE_ALIVE = 'alive';
export const EPILOGUE_STATE_DEAD = 'dead';
/** Fate paragraphs of one card, in render order (§3). */
export const EPILOGUE_PARAGRAPHS = ['p1', 'p2'] as const;

/** Ending id → i18n segment, matching the shipped `ending.zero` / `ending.e1..e5` keys. */
export const ENDING_KEY_SEGMENT: Record<string, string> = {
  ending_0: 'zero',
  ending_1: 'e1',
  ending_2: 'e2',
  ending_3: 'e3',
  ending_4: 'e4',
  ending_5: 'e5',
};

/** Root page of EndingScene has two steps (§2): the ending text and the epilogue wall. */
export type EndingStep = 'text' | 'epilogue';

export interface EpilogueCardView {
  heroId: string;
  nameKey: string;
  alive: boolean;
  /** `portraits` spritesheet frame: `normal` for the living, `hurt` for the fallen. */
  frame: number;
  /** Fate paragraphs, rendered up to `EPILOGUE_MAX_LINES`. */
  textKeys: string[];
}

/**
 * One card per content hero in `content.heroes` order (never by alphabet or outcome);
 * the state comes from `state.heroes`. Cards are pure data — the scene only draws them.
 */
export function epilogueCards(state: GameState, heroes: readonly HeroDef[]): EpilogueCardView[] {
  return heroes.map((def) => {
    const alive = state.heroes.find((hero) => hero.id === def.id)?.alive === true;
    const expression: PortraitExpression = alive ? 'normal' : 'hurt';
    const condition = alive ? EPILOGUE_STATE_ALIVE : EPILOGUE_STATE_DEAD;
    return {
      heroId: def.id,
      nameKey: def.nameKey,
      alive,
      frame: portraitFrame(def.spriteRow, expression),
      textKeys: EPILOGUE_PARAGRAPHS.map(
        (paragraph) => `${EPILOGUE_KEY_BASE}.${def.id}.${condition}.${paragraph}`,
      ),
    };
  });
}

/** Lead line of the epilogue step; unknown ids fall back to the game-over line (§1.2). */
export function epilogueLeadKey(endingId: string): string {
  const segment = ENDING_KEY_SEGMENT[endingId] ?? ENDING_KEY_SEGMENT.ending_0;
  return `${EPILOGUE_LEAD_BASE}.${segment}`;
}

export type EndingRootRowId = 'enter' | 'open' | 'menu' | 'load';

export interface EndingRootRow {
  id: EndingRootRowId;
  labelKey: string;
}

/**
 * Footer rows of the root page (§2.1). The first row follows the step — «Пятеро»
 * on step 1, «К тексту» on step 2 — and `Enter` always activates the focused row,
 * so no key is overloaded. The wall is skipped when there is no hero to show (§4.4).
 */
export function endingRows(step: EndingStep, epilogueAvailable = true): EndingRootRow[] {
  const action: EndingRootRow =
    step === 'epilogue'
      ? { id: 'open', labelKey: EPILOGUE_OPEN_KEY }
      : { id: 'enter', labelKey: EPILOGUE_ENTER_KEY };
  const rows: EndingRootRow[] = epilogueAvailable ? [action] : [];
  rows.push({ id: 'menu', labelKey: 'ending.buttons.menu' });
  rows.push({ id: 'load', labelKey: 'ending.buttons.load' });
  return rows;
}
