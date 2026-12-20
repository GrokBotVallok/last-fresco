import uiSpritesheets from '../uiSpritesheets.json';

export const SCHEMA_VERSION = 2;

/** Hero sprite sheet columns = 4 directions per hero row (#56). */
export const HERO_SHEET_COLUMNS = uiSpritesheets.sheets.heroes.targetColumns;

/**
 * World detail scale (×16): world-space art dimensions are base × WORLD_SCALE.
 * Shared with tools/upscale-ui-sprites.mjs through src/uiSpritesheets.json (PLAN.md §1.3).
 */
export const WORLD_SCALE = uiSpritesheets.worldScale;
/**
 * Screen layer scale (×4): the 480×270 base canvas becomes 1920×1080.
 * Shared with tools/upscale-ui-sprites.mjs through src/uiSpritesheets.json (PLAN.md §1.3).
 */
export const SCREEN_SCALE = uiSpritesheets.screenScale;

/**
 * Logical tile size used for tile coordinates (maps, saves, movement).
 * This is NOT the on-screen world tile size: world tiles are
 * TILE * WORLD_SCALE = 256 px. Do not mix the two meanings.
 */
export const TILE = 16;
/** Tile size in world pixels on screen: 16 × 16 = 256. */
export const WORLD_TILE = TILE * WORLD_SCALE;

export const MAP_W = 30;
export const MAP_H = 14;

const BASE_SCREEN_W = 480;
const BASE_SCREEN_H = 270;
export const SCREEN_W = BASE_SCREEN_W * SCREEN_SCALE;
export const SCREEN_H = BASE_SCREEN_H * SCREEN_SCALE;

// Screen layer strips: top bar 120 px (30 × 4), bottom HUD 184 px (46 × 4).
export const TOP_BAR_H = 30 * SCREEN_SCALE;
export const HUD_H = 46 * SCREEN_SCALE;
export const HUD_Y = SCREEN_H - HUD_H;

// Camera bounds padding beyond the map so the hero stays centred and clear of the HUD strips.
export const CAMERA_MARGIN_TOP = 412;
export const CAMERA_MARGIN_BOTTOM = 476;
export const CAMERA_MARGIN_SIDE = 832;

export const MAP_OX = 0;
export const MAP_OY = 0;
export const SAVE_KEY = 'poslednyaya-freska:v1';
