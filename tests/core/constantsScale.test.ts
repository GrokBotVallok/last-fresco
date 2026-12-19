import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as constants from '../../src/core/constants';
import * as theme from '../../src/ui/theme';

describe('x16 detail scales and 1920x1080 canvas', () => {
  it('defines world ×16 and screen ×4 scales with separate logical and world tiles', () => {
    expect(constants.WORLD_SCALE).toBe(16);
    expect(constants.SCREEN_SCALE).toBe(4);
    expect(constants.TILE).toBe(16);
    expect(constants.WORLD_TILE).toBe(256);
    expect(constants.WORLD_TILE).toBe(constants.TILE * constants.WORLD_SCALE);
  });

  it('uses a 1920x1080 canvas with 120/184 strips and HUD_Y 896', () => {
    expect(constants.SCREEN_W).toBe(1920);
    expect(constants.SCREEN_H).toBe(1080);
    expect(constants.TOP_BAR_H).toBe(120);
    expect(constants.HUD_H).toBe(184);
    expect(constants.HUD_Y).toBe(896);
    expect(constants.HUD_Y + constants.HUD_H).toBe(constants.SCREEN_H);
  });

  it('provides camera margin constants 412/476/832', () => {
    expect(constants.CAMERA_MARGIN_TOP).toBe(412);
    expect(constants.CAMERA_MARGIN_BOTTOM).toBe(476);
    expect(constants.CAMERA_MARGIN_SIDE).toBe(832);
  });

  it('re-exports screen geometry through ui/theme and uses SCREEN_W/H in main.ts', () => {
    expect(theme.SCREEN_W).toBe(constants.SCREEN_W);
    expect(theme.SCREEN_H).toBe(constants.SCREEN_H);
    expect(theme.HUD_Y).toBe(constants.HUD_Y);
    expect(theme.HUD_H).toBe(constants.HUD_H);
    const main = readFileSync(path.resolve('src/main.ts'), 'utf8');
    expect(main).toContain('width: SCREEN_W');
    expect(main).toContain('height: SCREEN_H');
  });
});
