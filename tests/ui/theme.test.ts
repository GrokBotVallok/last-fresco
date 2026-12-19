import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as constants from '../../src/core/constants';
import * as theme from '../../src/ui/theme';

describe('ui/theme prototype adaptation', () => {
  it('re-exports the 1920x1080 screen geometry from core/constants instead of duplicating it', () => {
    expect(theme.SCREEN_W).toBe(constants.SCREEN_W);
    expect(theme.SCREEN_H).toBe(constants.SCREEN_H);
    expect(theme.HUD_H).toBe(constants.HUD_H);
    expect(theme.HUD_Y).toBe(constants.HUD_Y);
    expect(theme.HUD_Y + theme.HUD_H).toBe(constants.SCREEN_H);
    expect(theme.SCREEN_W).toBe(1920);
    expect(theme.SCREEN_H).toBe(1080);
  });

  it('re-exports screen geometry from core/constants instead of declaring literals', () => {
    const source = readFileSync(path.resolve('src/ui/theme.ts'), 'utf8');
    // 256 is the world tile size now, so it is not a banned screen literal in theme.ts.
    expect(source).not.toMatch(/\b320\b/);
    expect(source).not.toMatch(/MAP_OX/);
    expect(source).not.toMatch(/export\s+const\s+(SCREEN_W|SCREEN_H|HUD_H|HUD_Y)\b/);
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
