import {
  RHYTHM_MIN_INTERVAL_MS,
  RHYTHM_TOLERANCE_INCLUSIVE,
} from '../core/rhythmConfig';

export interface RhythmPuzzleSpec {
  id: string;
  patternMs: readonly number[];
  toleranceMs: number;
  maxAttempts: number;
}

export interface RhythmAttemptState {
  attemptsUsed: number;
  solved: boolean;
}

export interface RhythmSubmitResult {
  matched: boolean;
  state: RhythmAttemptState;
}

export function createRhythmAttemptState(): RhythmAttemptState {
  return { attemptsUsed: 0, solved: false };
}

function intervalOk(value: number): boolean {
  return Number.isFinite(value) && value >= RHYTHM_MIN_INTERVAL_MS;
}

/** Compare a tapped/recorded rhythm to the sample with a millisecond tolerance. */
export function compareRhythm(spec: RhythmPuzzleSpec, inputMs: readonly number[]): boolean {
  if (inputMs.length !== spec.patternMs.length) return false;
  if (!inputMs.every(intervalOk) || !spec.patternMs.every(intervalOk)) return false;
  return spec.patternMs.every((expected, index) => {
    const actual = inputMs[index] as number;
    const delta = Math.abs(actual - expected);
    return RHYTHM_TOLERANCE_INCLUSIVE ? delta <= spec.toleranceMs : delta < spec.toleranceMs;
  });
}

export function submitManualRhythm(
  spec: RhythmPuzzleSpec,
  attempt: RhythmAttemptState,
  inputMs: readonly number[],
): RhythmSubmitResult {
  if (attempt.solved) return { matched: true, state: attempt };
  if (attempt.attemptsUsed >= spec.maxAttempts) return { matched: false, state: attempt };
  const matched = compareRhythm(spec, inputMs);
  return {
    matched,
    state: {
      attemptsUsed: attempt.attemptsUsed + 1,
      solved: matched,
    },
  };
}

/** Recorded playback does not spend a manual attempt (dictaphone is optional). */
export function submitRecordedRhythm(
  spec: RhythmPuzzleSpec,
  attempt: RhythmAttemptState,
  recordedMs: readonly number[],
): RhythmSubmitResult {
  if (attempt.solved) return { matched: true, state: attempt };
  const matched = compareRhythm(spec, recordedMs);
  return {
    matched,
    state: { attemptsUsed: attempt.attemptsUsed, solved: matched || attempt.solved },
  };
}
