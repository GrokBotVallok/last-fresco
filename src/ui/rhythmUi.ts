import {
  RHYTHM_PUMP_MAX_ATTEMPTS,
  RHYTHM_PUMP_PATTERN_MS,
  RHYTHM_PUMP_TOLERANCE_MS,
} from '../core/rhythmConfig';
import type { RhythmAttemptState } from '../systems/RhythmPuzzleSystem';

/** Pattern length plus the opening tap: N intervals need N+1 beats. */
export const RHYTHM_BEAT_COUNT = RHYTHM_PUMP_PATTERN_MS.length + 1;

export interface RhythmHudInput {
  attempt: RhythmAttemptState;
  taps: readonly number[];
  canPlayRecorded: boolean;
  lastMatched: boolean | null;
}

export interface RhythmHudModel {
  neededBeats: number;
  tapCount: number;
  attemptsLeft: number;
  toleranceMs: number;
  recordedAvailable: boolean;
  statusKey: string;
  solved: boolean;
}

/** Converts absolute tap timestamps into inter-beat intervals in milliseconds. */
export function intervalsFromTaps(taps: readonly number[]): number[] {
  const intervals: number[] = [];
  for (let i = 1; i < taps.length; i += 1) {
    intervals.push((taps[i] as number) - (taps[i - 1] as number));
  }
  return intervals;
}

/** Minimal rhythm HUD: tap count, remaining attempts, recorded playback. No T7 track. */
export function rhythmHudModel(input: RhythmHudInput): RhythmHudModel {
  const attemptsLeft = Math.max(0, RHYTHM_PUMP_MAX_ATTEMPTS - input.attempt.attemptsUsed);
  let statusKey = 'rhythm.tap';
  if (input.attempt.solved) statusKey = 'rhythm.solved';
  else if (input.lastMatched === false) statusKey = 'rhythm.miss';
  else if (attemptsLeft === 0) statusKey = 'rhythm.locked';
  return {
    neededBeats: RHYTHM_BEAT_COUNT,
    tapCount: input.taps.length,
    attemptsLeft,
    toleranceMs: RHYTHM_PUMP_TOLERANCE_MS,
    recordedAvailable: input.canPlayRecorded,
    statusKey,
    solved: input.attempt.solved,
  };
}
