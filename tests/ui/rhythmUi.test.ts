import { describe, expect, it } from 'vitest';
import {
  RHYTHM_PUMP_MAX_ATTEMPTS,
  RHYTHM_PUMP_PATTERN_MS,
  RHYTHM_PUMP_TOLERANCE_MS,
} from '../../src/core/rhythmConfig';
import { createRhythmAttemptState } from '../../src/systems/RhythmPuzzleSystem';
import { intervalsFromTaps, rhythmHudModel, rhythmTrackModel } from '../../src/ui/rhythmUi';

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

describe('rhythm track model (T7 #133, docs/DESIGN-T7-rhythm.md §3.2)', () => {
  const PATTERN = [400, 400, 800];
  const CAPACITY = 1040;
  const model = (taps: number[], toleranceMs = 80) =>
    rhythmTrackModel({ taps, patternMs: PATTERN, toleranceMs, capacityMs: CAPACITY });

  it('starts empty: no taps means no origin and pending rows', () => {
    const track = model([]);
    expect(track.originLit).toBe(false);
    expect(track.rows).toHaveLength(3);
    expect(track.rows.map((row) => row.verdict)).toEqual(['pending', 'pending', 'pending']);
    expect(track.rows.every((row) => row.valueMs === null && row.deltaMs === null)).toBe(true);
  });

  it('lights the origin and fills intervals as they appear', () => {
    const track = model([1000, 1400]);
    expect(track.originLit).toBe(true);
    expect(track.rows[0]).toMatchObject({ targetMs: 400, valueMs: 400, deltaMs: 0, verdict: 'hit' });
    expect(track.rows[1]?.verdict).toBe('pending');
    expect(track.rows[2]?.verdict).toBe('pending');
  });

  it('accepts the inclusive tolerance boundary and flags a miss outside it', () => {
    // +80 ms on the first two intervals is a hit (inclusive), +120 ms on the third is a miss.
    const track = model([0, 480, 960, 1880]);
    expect(track.rows.map((row) => row.deltaMs)).toEqual([80, 80, 120]);
    expect(track.rows.map((row) => row.verdict)).toEqual(['hit', 'hit', 'miss']);
    expect(track.rows.some((row) => row.clamped)).toBe(false);
  });

  it('clamps a bar wider than the rail to capacityMs', () => {
    const track = model([0, 2000, 2400, 3200]);
    expect(track.rows[0]).toMatchObject({ valueMs: 2000, deltaMs: 1600, verdict: 'miss', clamped: true });
    expect(track.rows[1]).toMatchObject({ valueMs: 400, verdict: 'hit', clamped: false });
  });
});
