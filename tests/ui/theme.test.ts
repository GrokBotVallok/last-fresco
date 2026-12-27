import { describe, expect, it } from 'vitest';
import * as constants from '../../src/core/constants';
import * as theme from '../../src/ui/theme';

describe('ui/theme prototype adaptation', () => {
  it('re-exports screen geometry from core/constants and exposes valid palette and font roles', () => {
    expect(theme.SCREEN_W).toBe(constants.SCREEN_W);
    expect(theme.SCREEN_H).toBe(constants.SCREEN_H);
    expect(theme.HUD_H).toBe(constants.HUD_H);
    expect(theme.HUD_Y).toBe(constants.HUD_Y);
    expect(theme.HUD_Y + theme.HUD_H).toBe(constants.SCREEN_H);
    for (const color of [theme.INK, theme.GOLD, theme.MUTED, theme.DANGER, theme.BACKDROP]) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(new Set([theme.INK, theme.GOLD, theme.DANGER]).size).toBe(3);
    expect(theme.DISPLAY_FONT).toContain('Pixelify Sans');
    expect(theme.SERIF_FONT).toContain('PT Serif');
    expect(theme.HOVER_FILL).not.toBe(theme.SELECTED_FILL);
    expect(theme.HOVER_LINE).toBe(theme.GOLD_LINE_FILL);
    expect(theme.HOVER_MARKER).toBe('· ');
  });
});
