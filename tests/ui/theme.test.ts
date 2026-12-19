import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as constants from '../../src/core/constants';
import * as theme from '../../src/ui/theme';

describe('ui/theme prototype adaptation', () => {
  it('re-exports screen geometry from core/constants instead of duplicating it', () => {
    expect(theme.SCREEN_W).toBe(constants.SCREEN_W);
    expect(theme.SCREEN_H).toBe(constants.SCREEN_H);
    expect(theme.HUD_Y).toBe(constants.HUD_Y);
    expect(theme.HUD_Y + constants.HUD_H).toBe(constants.SCREEN_H);
    expect(theme.SCREEN_W).toBe(480 * constants.SCREEN_SCALE);
    expect(theme.SCREEN_H).toBe(270 * constants.SCREEN_SCALE);
  });

  it('keeps old screen literals out of theme.ts', () => {
    const source = readFileSync(path.resolve('src/ui/theme.ts'), 'utf8');
    expect(source).not.toMatch(/\b320\b|\b256\b/);
    expect(source).not.toMatch(/MAP_OX/);
    expect(source).toContain("from '../core/constants'");
  });

  it('provides prototype palette and font roles for new scenes', () => {
    expect(theme.INK).toBeTruthy();
    expect(theme.GOLD).toBeTruthy();
    expect(theme.DANGER).toBeTruthy();
    expect(theme.DISPLAY_FONT).toContain('Pixelify Sans');
    expect(theme.SERIF_FONT).toContain('PT Serif');
  });
});
