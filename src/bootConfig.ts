import { SCREEN_SCALE, SCREEN_W, WORLD_SCALE } from './core/constants';
import {
  BLOOD_DECAL_TEXTURE_KEYS,
  bloodDecalAssetUrl,
  corpseAssetUrl,
  corpseTextureKey,
} from './core/deathConfig';
import { HERO_IDS } from './systems/PrototypeSpec';
import uiSpritesheets from './uiSpritesheets.json';

/**
 * BootScene asset frame sizes, loading-progress layout and error-screen layout
 * (#53, #63, PLAN.md §1.3).
 * Values are derived from the base 480×270 density via WORLD_SCALE / SCREEN_SCALE;
 * sheet grids and base frames come from src/uiSpritesheets.json, shared with
 * tools/upscale-ui-sprites.mjs so the upscaler and BootScene cannot drift.
 */

const { heroes, portraits, icons } = uiSpritesheets.sheets;

/** Hero sprite frame in world ×16 density: 256×384 (план-х16.md, «Мир, ×16», #56). */
export const HERO_FRAME_W = heroes.targetBaseFrameW * WORLD_SCALE;
export const HERO_FRAME_H = heroes.targetBaseFrameH * WORLD_SCALE;

/**
 * Floor item icon frame: one world tile 256×256 (план-х16.md, «Мир, ×16»).
 * The sheet itself is packed as a 2D grid row-major in #59; Phaser slices
 * any grid by frame size, so the frame stays 256×256 regardless of columns.
 */
export const ICON_FRAME_W = icons.targetBaseFrameW * WORLD_SCALE;
export const ICON_FRAME_H = icons.targetBaseFrameH * WORLD_SCALE;
/** Painted icon slots in `icons.webp`: prototype 0..12 plus cassette (13) and tower lens (14). */
export const ICON_SLOT_COUNT = 15;
/** First unused cell of the 4×4 icon grid after slot 14. */
export const ICON_GRID_COLUMNS = icons.targetColumns;
export const ICON_GRID_ROWS = icons.targetRows;

/** Portrait source frame 192×192 (план-х16.md, «Экран, ×4», #61: 192×192). */
export const PORTRAIT_FRAME_SIZE = portraits.targetBaseFrameW * SCREEN_SCALE;
export const PORTRAIT_FRAME_W = PORTRAIT_FRAME_SIZE;
export const PORTRAIT_FRAME_H = portraits.targetBaseFrameH * SCREEN_SCALE;

/**
 * Spritesheet definitions loaded in BootScene.preload (#53).
 * Images are WebP (lossless) since #63; target browsers: Chrome/Edge 32+,
 * Firefox 65+, Safari 14+/iOS 14+, Android Chrome/WebView.
 */
export const BOOT_SPRITESHEETS = {
  heroes: {
    url: heroes.url,
    frameWidth: HERO_FRAME_W,
    frameHeight: HERO_FRAME_H,
  },
  portraits: {
    url: portraits.url,
    frameWidth: PORTRAIT_FRAME_W,
    frameHeight: PORTRAIT_FRAME_H,
  },
  icons: {
    url: icons.url,
    frameWidth: ICON_FRAME_W,
    frameHeight: ICON_FRAME_H,
  },
} as const;

/** Single images loaded in BootScene.preload (WebP since #63). */
export const BOOT_IMAGES: ReadonlyArray<readonly [key: string, url: string]> = [
  ['wet_shadow', 'art/sprites/wet_shadow.webp'],
  ['mold_rat', 'art/sprites/mold_rat.webp'],
  ['rag_doll', 'art/sprites/rag_doll.webp'],
  ['boss_butler', 'art/sprites/boss_butler.webp'],
  ['wall_crawler', 'art/sprites/wall_crawler.webp'],
  ['garden_scarecrow', 'art/sprites/garden_scarecrow.webp'],
  ['boss_damp', 'art/sprites/boss_damp.webp'],
  ['knight_mannequin', 'art/sprites/knight_mannequin.webp'],
  ['boss_keeper', 'art/sprites/boss_keeper.webp'],
  ['boss_seversky', 'art/sprites/boss_seversky.webp'],
  ['note_01', 'art/notes/note_01.webp'],
  ['note_02', 'art/notes/note_02.webp'],
  ['note_03', 'art/notes/note_03.webp'],
  ['note_04', 'art/notes/note_04.webp'],
  ['note_05', 'art/notes/note_05.webp'],
  ['note_06', 'art/notes/note_06.webp'],
  ['note_07', 'art/notes/note_07.webp'],
  ['note_08', 'art/notes/note_08.webp'],
  ['cassette_01', 'art/notes/cassette_01.webp'],
  ['cassette_02', 'art/notes/cassette_02.webp'],
  ['fresco_01', 'art/frescoes/fresco_01.webp'],
  ['fresco_02', 'art/frescoes/fresco_02.webp'],
  ['fresco_02_revealed', 'art/frescoes/fresco_02_revealed.webp'],
  ['fresco_03', 'art/frescoes/fresco_03.webp'],
  ['fresco_04', 'art/frescoes/fresco_04.webp'],
  ['fresco_04_revealed', 'art/frescoes/fresco_04_revealed.webp'],
  ['fresco_05', 'art/frescoes/fresco_05.webp'],
  ['fresco_06', 'art/frescoes/fresco_06.webp'],
  ['fresco_07', 'art/frescoes/fresco_07.webp'],
  ['fresco_07_revealed', 'art/frescoes/fresco_07_revealed.webp'],
  ['marker_inspect', 'art/world/marker_inspect.webp'],
  ['marker_door', 'art/world/marker_door.webp'],
  ['marker_item', 'art/world/marker_item.webp'],
  // #32: painted hero corpses and blood decals in world ×16 (#58).
  ...HERO_IDS.map((id) => [corpseTextureKey(id), corpseAssetUrl(id)] as const),
  ...BLOOD_DECAL_TEXTURE_KEYS.map((key) => [key, bloodDecalAssetUrl(key)] as const),
];

/**
 * Loading progress bar layout on the 480×270 base canvas, scaled ×SCREEN_SCALE
 * (1920×1080) for issue #63: centered 240×8 base bar, 12 base font label.
 */
const BOOT_PROGRESS_BASE_X = 120;
const BOOT_PROGRESS_BASE_Y = 132;
const BOOT_PROGRESS_BASE_W = 240;
const BOOT_PROGRESS_BASE_H = 8;
const BOOT_PROGRESS_BASE_BORDER = 1;
const BOOT_PROGRESS_BASE_FONT_SIZE = 12;
const BOOT_PROGRESS_BASE_LABEL_GAP = 10;
const BOOT_PROGRESS_PERCENT_SCALE = 100;
/** Boot runs before content/i18n loads; the prototype ships a single ru UI. */
const BOOT_PROGRESS_LABEL = 'Загрузка';

export const BOOT_PROGRESS_X = BOOT_PROGRESS_BASE_X * SCREEN_SCALE;
export const BOOT_PROGRESS_Y = BOOT_PROGRESS_BASE_Y * SCREEN_SCALE;
export const BOOT_PROGRESS_W = BOOT_PROGRESS_BASE_W * SCREEN_SCALE;
export const BOOT_PROGRESS_H = BOOT_PROGRESS_BASE_H * SCREEN_SCALE;
export const BOOT_PROGRESS_BORDER = BOOT_PROGRESS_BASE_BORDER * SCREEN_SCALE;
export const BOOT_PROGRESS_FONT_SIZE = BOOT_PROGRESS_BASE_FONT_SIZE * SCREEN_SCALE;
export const BOOT_PROGRESS_LABEL_X = BOOT_PROGRESS_X + BOOT_PROGRESS_W / 2;
export const BOOT_PROGRESS_LABEL_Y =
  BOOT_PROGRESS_Y - BOOT_PROGRESS_BASE_LABEL_GAP * SCREEN_SCALE - BOOT_PROGRESS_FONT_SIZE;

/** Clamps Phaser loader progress (0..1) for display. */
export function clampBootProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** Progress label text, e.g. `Загрузка 42%`. */
export function bootProgressText(progress: number): string {
  return `${BOOT_PROGRESS_LABEL} ${Math.round(clampBootProgress(progress) * BOOT_PROGRESS_PERCENT_SCALE)}%`;
}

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
