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
