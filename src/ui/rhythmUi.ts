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

/** Minimal rhythm HUD: tap count, remaining attempts, recorded playback. */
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

export interface RhythmTrackInput {
  taps: readonly number[];
  patternMs: readonly number[];
  toleranceMs: number;
  capacityMs: number;
}

/** Per-interval verdict of the visual track; `pending` until the interval exists. */
export type RhythmTrackVerdict = 'pending' | 'hit' | 'miss';

export interface RhythmTrackRow {
  index: number;
  targetMs: number;
  valueMs: number | null;
  deltaMs: number | null;
  verdict: RhythmTrackVerdict;
  /** The bar is clamped to the rail width (`capacityMs`). */
  clamped: boolean;
}

export interface RhythmTrackModel {
  /** The origin tick is lit once the first tap exists. */
  originLit: boolean;
  rows: RhythmTrackRow[];
}

/**
 * Read-only model of the visual rhythm track (T7 #133, docs/DESIGN-T7-rhythm.md §3.2).
 * One row per interval; `hit` when abs(delta) <= toleranceMs (inclusive, same rule as
 * `compareRhythm`), `pending` until the interval exists, `clamped` when the bar exceeds
 * the rail. Pure: derives everything from taps + pattern + tolerance; changes no rule.
 */
export function rhythmTrackModel(input: RhythmTrackInput): RhythmTrackModel {
  const intervals = intervalsFromTaps(input.taps);
  const rows = input.patternMs.map((targetMs, index): RhythmTrackRow => {
    const valueMs = index < intervals.length ? (intervals[index] as number) : null;
    const deltaMs = valueMs === null ? null : valueMs - targetMs;
    const verdict: RhythmTrackVerdict =
      deltaMs === null ? 'pending' : Math.abs(deltaMs) <= input.toleranceMs ? 'hit' : 'miss';
    return {
      index,
      targetMs,
      valueMs,
      deltaMs,
      verdict,
      clamped: valueMs !== null && valueMs > input.capacityMs,
    };
  });
  return { originLit: input.taps.length > 0, rows };
}

/**
 * Left x of a row's verdict marker (§3.2): it sits just past the input bar but is
 * clamped so it never reaches the delta column (marker + reserve + gap ≤ deltaColumnX).
 */
export function rhythmMarkerX(
  barRightX: number,
  deltaColumnX: number,
  reserveWidth: number,
  gap: number,
): number {
  return Math.min(barRightX + gap, deltaColumnX - reserveWidth - gap);
}
