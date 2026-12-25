import { describe, expect, it } from 'vitest';
import {
  RHYTHM_DICTAPHONE_OPTIONAL,
  RHYTHM_MANUAL_ALWAYS_AVAILABLE,
} from '../../src/core/rhythmConfig';
import {
  compareRhythm,
  createRhythmAttemptState,
  submitManualRhythm,
  submitRecordedRhythm,
} from '../../src/systems/RhythmPuzzleSystem';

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
});
