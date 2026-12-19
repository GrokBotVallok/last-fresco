import { HUD_H, HUD_Y, SCREEN_H, SCREEN_W } from '../core/constants';

export const FONT = '"PT Sans", sans-serif';
export const DISPLAY_FONT = '"Pixelify Sans", "PT Sans", sans-serif';
export const MONO_FONT = '"Press Start 2P", monospace';
export const SERIF_FONT = '"PT Serif", Georgia, serif';

export const INK = '#f3e6d0';
export const GOLD = '#e2b14a';
export const MUTED = '#b3a394';
export const DANGER = '#e07060';
export const TEAL = '#2a8f86';
export const GOOD = '#7dba6a';
export const BACKDROP = '#100c0a';
export const PANEL = '#1c1412';

// Screen geometry lives in core/constants.ts so scenes, touch controls and
// tests share one contract (1920x1080 canvas = 480x270 base × SCREEN_SCALE).
export { HUD_H, HUD_Y, SCREEN_H, SCREEN_W };
