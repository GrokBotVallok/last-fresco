import { describe, expect, it } from 'vitest';
import { HERO_SHEET_COLUMNS } from '../../src/core/constants';
import {
  HERO_WALK_BEAT_MS,
  HERO_WALK_CYCLE,
  HERO_WALK_DIR_COUNT,
  HERO_WALK_POSE_IDLE,
  HERO_WALK_POSE_STEP_A,
  HERO_WALK_POSE_STEP_B,
  HERO_WALK_STOP_MS,
  heroIdleFrame,
  heroSheetFrame,
  heroWalkBeatIndex,
  heroWalkPoseAt,
} from '../../src/core/heroWalkConfig';

describe('hero walk sheet contract (#82)', () => {
  it('indexes frames as row * 12 + pose * 4 + dirFrame', () => {
    expect(HERO_SHEET_COLUMNS).toBe(12);
    expect(HERO_WALK_DIR_COUNT).toBe(4);
    expect(heroSheetFrame(0, 0, HERO_WALK_POSE_IDLE)).toBe(0);
    expect(heroSheetFrame(0, 3, HERO_WALK_POSE_IDLE)).toBe(3);
    expect(heroSheetFrame(0, 0, HERO_WALK_POSE_STEP_A)).toBe(4);
    expect(heroSheetFrame(0, 3, HERO_WALK_POSE_STEP_A)).toBe(7);
    expect(heroSheetFrame(0, 0, HERO_WALK_POSE_STEP_B)).toBe(8);
    expect(heroSheetFrame(1, 2, HERO_WALK_POSE_STEP_B)).toBe(12 + 8 + 2);
    expect(heroIdleFrame(4, 1)).toBe(4 * 12 + 1);
  });

  it('plays the four-beat cycle idle → stepA → idle → stepB and returns to idle when stopped', () => {
    expect([...HERO_WALK_CYCLE]).toEqual([
      HERO_WALK_POSE_IDLE,
      HERO_WALK_POSE_STEP_A,
      HERO_WALK_POSE_IDLE,
      HERO_WALK_POSE_STEP_B,
    ]);
    expect(heroWalkPoseAt(0, true)).toBe(HERO_WALK_POSE_IDLE);
    expect(heroWalkPoseAt(1, true)).toBe(HERO_WALK_POSE_STEP_A);
    expect(heroWalkPoseAt(2, true)).toBe(HERO_WALK_POSE_IDLE);
    expect(heroWalkPoseAt(3, true)).toBe(HERO_WALK_POSE_STEP_B);
    expect(heroWalkPoseAt(4, true)).toBe(HERO_WALK_POSE_IDLE);
    expect(heroWalkPoseAt(1, false)).toBe(HERO_WALK_POSE_IDLE);
    expect(heroWalkBeatIndex(0)).toBe(0);
    expect(heroWalkBeatIndex(HERO_WALK_BEAT_MS)).toBe(1);
    expect(HERO_WALK_STOP_MS).toBe(170);
  });
});
