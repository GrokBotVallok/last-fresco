import { describe, expect, it } from 'vitest';
import {
  RHYTHM_DICTAPHONE_OPTIONAL,
  RHYTHM_MANUAL_ALWAYS_AVAILABLE,
  RHYTHM_PUMP_ID,
  RHYTHM_PUMP_MAX_ATTEMPTS,
  RHYTHM_PUMP_PATTERN_MS,
  RHYTHM_PUMP_TOLERANCE_MS,
} from '../../src/core/rhythmConfig';
import {
  compareRhythm,
  createRhythmAttemptState,
  submitManualRhythm,
  submitRecordedRhythm,
} from '../../src/systems/RhythmPuzzleSystem';
import { RHYTHM_LAYOUT } from '../../src/ui/rhythmLayout';
import { rhythmTrackModel } from '../../src/ui/rhythmUi';

/** Fixture pattern: F0 leaves the pump rhythm, tolerance and N to F2/F5 content. */
const FIXTURE_SPEC = {
  id: 'rhythm_fixture',
  patternMs: [400, 400, 800],
  toleranceMs: 50,
  maxAttempts: 3,
};

describe('RhythmPuzzleSystem', () => {
  it('keeps manual input available and dictaphone playback optional', () => {
    expect(RHYTHM_MANUAL_ALWAYS_AVAILABLE).toBe(true);
    expect(RHYTHM_DICTAPHONE_OPTIONAL).toBe(true);
  });

  it('accepts a matching rhythm within the millisecond tolerance', () => {
    expect(compareRhythm(FIXTURE_SPEC, [410, 390, 820])).toBe(true);
    expect(compareRhythm(FIXTURE_SPEC, [400, 400, 800])).toBe(true);
  });

  it('rejects a rhythm outside tolerance, wrong length or invalid intervals', () => {
    expect(compareRhythm(FIXTURE_SPEC, [400, 400, 900])).toBe(false);
    expect(compareRhythm(FIXTURE_SPEC, [400, 400])).toBe(false);
    expect(compareRhythm(FIXTURE_SPEC, [400, -1, 800])).toBe(false);
  });

  it('counts failed manual attempts and succeeds on a later match', () => {
    let attempt = createRhythmAttemptState();
    const fail = submitManualRhythm(FIXTURE_SPEC, attempt, [100, 100, 100]);
    expect(fail.matched).toBe(false);
    expect(fail.state.attemptsUsed).toBe(1);
    attempt = fail.state;
    const ok = submitManualRhythm(FIXTURE_SPEC, attempt, [400, 400, 800]);
    expect(ok.matched).toBe(true);
    expect(ok.state.solved).toBe(true);
  });

  it('locks further manual input after maxAttempts failures', () => {
    let attempt = createRhythmAttemptState();
    for (let i = 0; i < FIXTURE_SPEC.maxAttempts; i += 1) {
      attempt = submitManualRhythm(FIXTURE_SPEC, attempt, [1, 1, 1]).state;
    }
    const blocked = submitManualRhythm(FIXTURE_SPEC, attempt, [400, 400, 800]);
    expect(blocked.matched).toBe(false);
    expect(blocked.state.solved).toBe(false);
  });

  it('solves from a matching dictaphone recording without spending a manual attempt', () => {
    const recorded = submitRecordedRhythm(FIXTURE_SPEC, createRhythmAttemptState(), [400, 400, 800]);
    expect(recorded.matched).toBe(true);
    expect(recorded.state.solved).toBe(true);
    expect(recorded.state.attemptsUsed).toBe(0);
  });

  it('agrees with compareRhythm on the pump pattern: the track is read-only (T7 #133)', () => {
    const spec = {
      id: RHYTHM_PUMP_ID,
      patternMs: RHYTHM_PUMP_PATTERN_MS,
      toleranceMs: RHYTHM_PUMP_TOLERANCE_MS,
      maxAttempts: RHYTHM_PUMP_MAX_ATTEMPTS,
    };
    const track = (taps: readonly number[]) =>
      rhythmTrackModel({
        taps,
        patternMs: RHYTHM_PUMP_PATTERN_MS,
        toleranceMs: RHYTHM_PUMP_TOLERANCE_MS,
        capacityMs: RHYTHM_LAYOUT.track.capacityMs,
      });

    // Intervals [420, 380, 760]: every delta is within ±80 ms.
    expect(compareRhythm(spec, [420, 380, 760])).toBe(true);
    expect(track([0, 420, 800, 1560]).rows.map((row) => row.verdict)).toEqual(['hit', 'hit', 'hit']);

    // Intervals [500, 400, 800]: the first one is off by 100 ms.
    expect(compareRhythm(spec, [500, 400, 800])).toBe(false);
    expect(track([0, 500, 900, 1700]).rows.map((row) => row.verdict)).toEqual(['miss', 'hit', 'hit']);
  });
});
