import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as constants from '../../src/core/constants';

describe('core/constants screen and map contract', () => {
  it('defines 30x14 maps, logical 16px tiles, world x16, a 1920x1080 x4 screen and no legacy maps', () => {
    expect(constants.MAP_W).toBe(30);
    expect(constants.MAP_H).toBe(14);
    expect(constants.MAP_OX).toBe(0);
    expect(constants.MAP_OY).toBe(0);
    expect(constants.TILE).toBe(16);
    expect(constants.WORLD_SCALE).toBe(16);
    expect(constants.WORLD_TILE).toBe(256);
    expect(constants.SCREEN_SCALE).toBe(4);
    expect(constants.SCREEN_W).toBe(1920);
    expect(constants.SCREEN_H).toBe(1080);
    expect(constants.TOP_BAR_H).toBe(120);
    expect(constants.HUD_H).toBe(184);
    expect(constants.HUD_Y).toBe(896);
    expect(constants.HUD_Y + constants.HUD_H).toBe(constants.SCREEN_H);
    expect(constants.CAMERA_MARGIN_TOP).toBe(412);
    expect(constants.CAMERA_MARGIN_BOTTOM).toBe(476);
    expect(constants.CAMERA_MARGIN_SIDE).toBe(832);
    // Camera zoom contract (#79, PLAN-NEXT §3.5, requirement 20.12.2026).
    expect(constants.CAMERA_ZOOM_BASE).toBe(0.6);
    expect(constants.CAMERA_ZOOM_MAX).toBe(2);
    expect(constants.CAMERA_ZOOM_STEP).toBe(0.1);
    expect(constants.CAMERA_ZOOM_LERP).toBe(0.2);
    expect(constants.CAMERA_ZOOM_WHEEL_DIRECTION).toBe(-1);
    // Wheel up (deltaY < 0) zooms in, wheel down (deltaY > 0) zooms out.
    expect(Math.sign(constants.CAMERA_ZOOM_WHEEL_DIRECTION * -1)).toBe(1);
    expect(Math.sign(constants.CAMERA_ZOOM_WHEEL_DIRECTION * 1)).toBe(-1);

    const files = readdirSync(path.resolve('public/maps'));
    for (const legacy of ['hall', 'corridor', 'gallery', 'study', 'atelier']) {
      expect(files).not.toContain(`${legacy}.tmj`);
    }
  });
});
