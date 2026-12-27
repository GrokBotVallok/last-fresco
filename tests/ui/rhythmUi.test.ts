import { describe, expect, it } from 'vitest';
import {
  RHYTHM_PUMP_MAX_ATTEMPTS,
  RHYTHM_PUMP_PATTERN_MS,
  RHYTHM_PUMP_TOLERANCE_MS,
} from '../../src/core/rhythmConfig';
import { createRhythmAttemptState } from '../../src/systems/RhythmPuzzleSystem';
import { intervalsFromTaps, rhythmHudModel } from '../../src/ui/rhythmUi';

describe('rhythm puzzle UI model (#116)', () => {
  it('turns tap timestamps into intervals without a visual track', () => {
    expect(intervalsFromTaps([1000, 1400, 1800, 2600])).toEqual([400, 400, 800]);
    expect(intervalsFromTaps([1000])).toEqual([]);
  });

  it('exposes attempts, recorded playback and text status', () => {
    const hud = rhythmHudModel({
      attempt: createRhythmAttemptState(),
      taps: [0, 400],
      canPlayRecorded: true,
      lastMatched: null,
    });
    expect(hud.neededBeats).toBe(RHYTHM_PUMP_PATTERN_MS.length + 1);
    expect(hud.attemptsLeft).toBe(RHYTHM_PUMP_MAX_ATTEMPTS);
    expect(hud.toleranceMs).toBe(RHYTHM_PUMP_TOLERANCE_MS);
    expect(hud.statusKey).toBe('rhythm.tap');
    expect(hud.recordedAvailable).toBe(true);
  });
});
