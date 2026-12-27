/**
 * Final-choice contract of the full version (doc3 §6, §8.3;
 * docs/FULL-DESIGN.md §4.1): the only valid choices are `finish` / `leave`
 * (`null` in GameState means "not chosen"). Availability rules and the
 * truth_count threshold are implemented by FinalChoiceSystem in F2 (#91).
 */
export const FINAL_CHOICE_VALUES = ['finish', 'leave'] as const;
export type FinalChoice = (typeof FINAL_CHOICE_VALUES)[number];

/** Counter key for truth progress (01 §2.3; docs/FULL-DESIGN.md §3.2). */
export const TRUTH_COUNT_COUNTER = 'truth_count';

/** Threshold `truth_count >= 5` unlocking the final choice (doc3 §3.1, §6; docs/FULL-DESIGN.md §3.2, §4.1). */
export const TRUTH_COUNT_THRESHOLD = 5;

/**
 * Flag set when the final boss falls (template `boss_<id>_dead`;
 * docs/FULL-DESIGN.md §4.1, §8.1). The choice appears only after that victory.
 */
export const BOSS_SEVERSKY_ID = 'boss_seversky';
/** Canonical `boss_<id>_dead` with id `boss_seversky` (FULL-DESIGN §4.1, §8.1). */
export const BOSS_SEVERSKY_DEAD_FLAG = 'boss_seversky_dead';
