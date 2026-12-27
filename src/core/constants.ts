import uiSpritesheets from '../uiSpritesheets.json';

/**
 * State/save contract version (`GameStateSchema`, `GameState.schemaVersion`;
 * ADR-full-mode §4, PLAN-NEXT §2.2/§3.1). Bumped to 3 for typed
 * `finalChoice`/`repaint`/`timers`; the 2 -> 3 migration lives in SaveSystem.
 */
export const SCHEMA_VERSION = 3;

/**
 * Content manifest contract version (`ManifestSchema.schemaVersion`), kept
 * independent from the save state version so both the full pack and the
 * prototype snapshot stay `schemaVersion: 2` (ADR-full-mode §4.1).
 */
export const CONTENT_SCHEMA_VERSION = 2;

/**
 * Heard flag suffix for cassette documents: `cassette_01` -> `cassette_01_heard`
 * (doc3 §8.3; docs/FULL-DESIGN.md §3.3). A cassette note may override the flag
 * name with `flagOnHeard`.
 */
export const CASSETTE_HEARD_SUFFIX = '_heard';

export function cassetteHeardFlag(cassetteId: string): string {
  return cassetteId.endsWith(CASSETTE_HEARD_SUFFIX) ? cassetteId : `${cassetteId}${CASSETTE_HEARD_SUFFIX}`;
}

/**
 * Hero sprite sheet columns = 12 (#82): idle / step A / step B × 4 directions
 * per hero row. Idle columns 0..3 keep the #56 standing frames.
 */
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

/**
 * Explore camera zoom (P1b, PLAN-NEXT §3.5, требование пользователя 20.12.2026).
 * Base zoom pulls the camera back 1.67× from the old `zoom = 1`: between the
 * strips ~12.5 × 5.05 tiles are visible (was ~7.5 × 3), the hero is ~154×230 px
 * (~21% of screen height instead of ~36%), markers 128 → 77 px and icons
 * 256 → 154 px stay readable. `0.5` was rejected as too small.
 */
export const CAMERA_ZOOM_BASE = 0.6;
/**
 * Maximum zoom ×2 of the old scale (PLAN-NEXT §3.5): at 2 the hero is
 * 512×768 screen px and almost fills the 776 px gap between the strips.
 */
export const CAMERA_ZOOM_MAX = 2;
/**
 * One mouse-wheel notch step in zoom units (PLAN-NEXT §3.5); 0.6 → 2.0 is
 * 14 steps. The exact value is pinned by tests/core/constants.test.ts.
 */
export const CAMERA_ZOOM_STEP = 0.1;
/**
 * Per-frame easing of the current zoom towards the wheel target in
 * `ExploreScene.update()` (PLAN-NEXT §3.5); `reduceAnimations` applies it instantly.
 */
export const CAMERA_ZOOM_LERP = 0.2;
/**
 * Mouse-wheel sign (PLAN-NEXT §3.5): `deltaY < 0` (wheel up) zooms in,
 * `deltaY > 0` (wheel down) zooms out, so the step is `±CAMERA_ZOOM_STEP` in the
 * opposite direction of the scroll delta.
 */
export const CAMERA_ZOOM_WHEEL_DIRECTION = -1;

export const MAP_OX = 0;
export const MAP_OY = 0;
export const SAVE_KEY = 'poslednyaya-freska:v1';
