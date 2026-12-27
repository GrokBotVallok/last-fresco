/**
 * Z5 pump rhythm puzzle contract (docs/FULL-DESIGN.md §5.2).
 * F0 confirmed the mechanic. The concrete pump pattern, millisecond tolerance
 * and attempt count N are not in the sources (FULL-DESIGN §9.3 #11) and stay
 * content/F5 parameters of `RhythmPuzzleSpec`; this module only names the rules
 * that F0 did fix.
 */

/** Manual tapping is always available; the recorder is optional (doc2 RhythmPuzzle; doc3 §5.1). */
export const RHYTHM_MANUAL_ALWAYS_AVAILABLE = true;

/** Mark's dictaphone or the studio spare may play the recorded rhythm (docs/FULL-DESIGN.md §5.2). */
export const RHYTHM_DICTAPHONE_OPTIONAL = true;

/** Inclusive comparison: an interval matches when abs(delta) <= toleranceMs. */
export const RHYTHM_TOLERANCE_INCLUSIVE = true;

/** Interval values must be strictly positive milliseconds. */
export const RHYTHM_MIN_INTERVAL_MS = 1;

/**
 * F5 pump pattern for `z5_pumproom` (FULL-DESIGN §5.2, §9.3 #11).
 * Sources leave the beat, tolerance and N open; these values are the F5
 * content contract used by events and `tests/content/full/z6z7.test.ts`.
 */
export const RHYTHM_PUMP_ID = 'rhythm_pump';
export const RHYTHM_PUMP_PATTERN_MS = [400, 400, 800] as const;
export const RHYTHM_PUMP_TOLERANCE_MS = 80;
export const RHYTHM_PUMP_MAX_ATTEMPTS = 5;
export const RHYTHM_PUMP_SOLVED_FLAG = 'z5_pump_solved';
