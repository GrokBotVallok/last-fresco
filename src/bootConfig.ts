import { SCREEN_SCALE, SCREEN_W, WORLD_SCALE, WORLD_TILE } from './core/constants';

/**
 * BootScene asset frame sizes and error-screen layout (#53, PLAN.md §1.3).
 * Values are derived from the base 480×270 density via WORLD_SCALE / SCREEN_SCALE;
 * comments name the source so no magic literals live in the scene.
 */

/** Base hero frame width at 480×270 density (план-х16.md, «Мир, ×16»: было 16×24). */
const HERO_FRAME_BASE_W = 16;
/** Base hero frame height at 480×270 density (план-х16.md, «Мир, ×16»: было 16×24). */
const HERO_FRAME_BASE_H = 24;
/** Hero sprite frame in world ×16 density: 256×384 (план-х16.md, «Мир, ×16», #56). */
export const HERO_FRAME_W = HERO_FRAME_BASE_W * WORLD_SCALE;
export const HERO_FRAME_H = HERO_FRAME_BASE_H * WORLD_SCALE;

/**
 * Floor item icon frame: one world tile 256×256 (план-х16.md, «Мир, ×16»).
 * The sheet itself is packed as a 2D grid row-major in #59; Phaser slices
 * any grid by frame size, so the frame stays 256×256 regardless of columns.
 */
export const ICON_FRAME_W = WORLD_TILE;
export const ICON_FRAME_H = WORLD_TILE;

/** Base portrait source size from issue #33 (48×48), scaled to screen ×4 density. */
const PORTRAIT_FRAME_BASE = 48;
/** Portrait source frame 192×192 (план-х16.md, «Экран, ×4», #61: 192×192). */
export const PORTRAIT_FRAME_SIZE = PORTRAIT_FRAME_BASE * SCREEN_SCALE;
export const PORTRAIT_FRAME_W = PORTRAIT_FRAME_SIZE;
export const PORTRAIT_FRAME_H = PORTRAIT_FRAME_SIZE;

/** Spritesheet definitions loaded in BootScene.preload (#53). */
export const BOOT_SPRITESHEETS = {
  heroes: {
    url: 'art/sprites/heroes.png',
    frameWidth: HERO_FRAME_W,
    frameHeight: HERO_FRAME_H,
  },
  portraits: {
    url: 'art/portraits.png',
    frameWidth: PORTRAIT_FRAME_W,
    frameHeight: PORTRAIT_FRAME_H,
  },
  icons: {
    url: 'art/icons.png',
    frameWidth: ICON_FRAME_W,
    frameHeight: ICON_FRAME_H,
  },
} as const;

/** Base BootScene error text inset (16 px at 480×270 density), × SCREEN_SCALE. */
const BOOT_ERROR_BASE_X = 16;
/** Base BootScene error text top inset (16 px at 480×270 density), × SCREEN_SCALE. */
const BOOT_ERROR_BASE_Y = 16;
/** Base BootScene error font size (14 px at 480×270 density), × SCREEN_SCALE. */
const BOOT_ERROR_BASE_FONT_SIZE = 14;

/** Error screen layout scaled ×4 for the 1920×1080 canvas (#53, план-х16.md «Экран, ×4»). */
export const BOOT_ERROR_X = BOOT_ERROR_BASE_X * SCREEN_SCALE;
export const BOOT_ERROR_Y = BOOT_ERROR_BASE_Y * SCREEN_SCALE;
export const BOOT_ERROR_FONT_SIZE = BOOT_ERROR_BASE_FONT_SIZE * SCREEN_SCALE;
/** Base wordWrap was 448 = 480 − 2×16; keep the same side insets on the ×4 canvas. */
export const BOOT_ERROR_WRAP = SCREEN_W - BOOT_ERROR_X * 2;
