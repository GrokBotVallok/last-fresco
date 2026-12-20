import {
  CAMERA_MARGIN_BOTTOM,
  CAMERA_MARGIN_SIDE,
  CAMERA_MARGIN_TOP,
  MAP_H,
  MAP_W,
  SCREEN_H,
  SCREEN_SCALE,
  SCREEN_W,
  WORLD_SCALE,
  WORLD_TILE,
} from './core/constants';

/**
 * ExploreScene world ×16 layout (#44, PLAN.md §1.3, план-х16.md «Мир, ×16»).
 *
 * World-space positions and sizes keep the old 480×270/TILE=16 values and
 * multiply them by WORLD_SCALE (×16); the hero-name font is the screen-layer
 * 10 px font multiplied by SCREEN_SCALE (×4), so it reads like UI text.
 * Every scene dimension, offset, font size, depth and colour lives here; the
 * scene itself contains no magic layout literals.
 */
const w = (base: number): number => base * WORLD_SCALE;

/** Tile centre anchor along x (old TILE / 2 = 8, ×16 = 128). */
export const TILE_CENTER_X = WORLD_TILE / 2;
/** Feet rest on the bottom edge of their tile (old TILE, ×16 = 256). */
export const TILE_FLOOR_Y = WORLD_TILE;

/** Floor item stacking: up to 3 items per tile, 5 px (×16 = 80) apart. */
export const FLOOR_ITEM_COLUMNS = 3;
export const FLOOR_ITEM_STEP_X = w(5);
/** Floor item vertical offset inside its tile (old 10, ×16 = 160). */
export const FLOOR_ITEM_OFFSET_Y = w(10);
/** Floor item icon display size: one world tile 256×256 (план-х16.md «Мир, ×16»). */
export const FLOOR_ITEM_SIZE = WORLD_TILE;

/** Party member offsets inside a tile: [0, 8, -8] and [0, 2, 3] at base, ×16. */
export const GROUP_OFFSETS_X = [0, w(8), w(-8)] as const;
export const GROUP_OFFSETS_Y = [0, w(2), w(3)] as const;
/** Inactive party group shifts right by +3 at base (×16 = 48). */
export const INACTIVE_GROUP_SHIFT_X = w(3);
/** Inactive party group dimming (kept from the 480×270 prototype). */
export const INACTIVE_GROUP_ALPHA = 0.8;

/** Hero name sits 26 px (×16 = 416) above the feet. */
export const HERO_NAME_OFFSET_Y = w(26);
/** Hero name font is the 10 px screen font ×4 (план-х16.md «Мир, ×16»). */
export const HERO_NAME_FONT_SIZE = 10 * SCREEN_SCALE;

/** Painted world markers are 128×128 (#58): 8 base px × WORLD_SCALE, centred on the tile. */
export const MARKER_SIZE = w(8);
export const MARKER_OFFSET_X = (WORLD_TILE - MARKER_SIZE) / 2;
export const MARKER_OFFSET_Y = (WORLD_TILE - MARKER_SIZE) / 2;
export const MARKER_INSPECT = 'marker_inspect';
export const MARKER_DOOR = 'marker_door';
export const MARKER_ITEM = 'marker_item';

/** Texture key for a map-object marker. Floor items use `MARKER_ITEM` separately. */
export function markerTextureKey(type: string): string {
  if (type === 'exit') return MARKER_DOOR;
  if (type === 'item') return MARKER_ITEM;
  return MARKER_INSPECT;
}

/** Corpse decal: old 24×16 base × WORLD_SCALE = 384×256 (#58, план-х16.md). */
export const CORPSE_W = w(24);
export const CORPSE_H = w(16);
/** Blood decal: old 16×16 base × WORLD_SCALE = 256×256 (#58, план-х16.md). */
export const BLOOD_DECAL_SIZE = w(16);

/** Depth stays keyed by tile y as before (план-х16.md «Логика»). */
export const EXPLORE_DEPTH = {
  markers: 1,
  tileStep: 10,
  decalOffset: 0,
  corpseOffset: 1,
  floorItemOffset: 2,
  heroOffset: 5,
  activeGroupBonus: 3,
  heroName: 400,
  overlay: 900,
} as const;

/** Screen-space flash/fade overlay stretched across the 1920×1080 canvas. */
export const FX_OVERLAY = {
  x: SCREEN_W / 2,
  y: SCREEN_H / 2,
  width: SCREEN_W,
  height: SCREEN_H,
  depth: EXPLORE_DEPTH.overlay,
} as const;

/** Room change camera fade (kept from the 480×270 prototype; #0e1116 backdrop). */
export const ROOM_FADE_MS = 250;
export const ROOM_FADE_COLOR = { r: 14, g: 17, b: 22 } as const;

/**
 * ExploreScene camera (#45, PLAN.md §1.3, план-х16.md «Камера»).
 * Smooth follow ~0.15 with a ~64 px dead zone, no zoom; margins 412/476/832
 * come from core/constants and keep the hero centred clear of the HUD strips.
 */
export const CAMERA_LERP = 0.15;
export const CAMERA_DEADZONE = 64;

/**
 * Camera bounds: the loaded room map (runtime width/height in tiles) plus the
 * 412/476/832 margins. Falls back to the 30×14 map constants without runtime.
 */
export function cameraBounds(room?: { width: number; height: number }): Rect {
  const mapW = (room?.width ?? MAP_W) * WORLD_TILE;
  const mapH = (room?.height ?? MAP_H) * WORLD_TILE;
  return {
    x: -CAMERA_MARGIN_SIDE,
    y: -CAMERA_MARGIN_TOP,
    width: mapW + CAMERA_MARGIN_SIDE * 2,
    height: mapH + CAMERA_MARGIN_TOP + CAMERA_MARGIN_BOTTOM,
  };
}

/** World point of the active group (tile centre x, feet on the lower tile edge). */
export function groupFocusPoint(tileX: number, tileY: number): Point {
  return heroPosition(tileX, tileY, 0, true);
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  width: number;
  height: number;
}

/** World position of a floor item inside its logical tile. */
export function floorItemPosition(tileX: number, tileY: number, index: number): Point {
  return {
    x: tileX * WORLD_TILE + TILE_CENTER_X + (index % FLOOR_ITEM_COLUMNS) * FLOOR_ITEM_STEP_X,
    y: tileY * WORLD_TILE + FLOOR_ITEM_OFFSET_Y,
  };
}

/** World position of a hero anchored at (0.5, 1) on the lower tile edge. */
export function heroPosition(
  tileX: number,
  tileY: number,
  index: number,
  active: boolean,
): Point {
  const ox = GROUP_OFFSETS_X[index] ?? 0;
  const oy = GROUP_OFFSETS_Y[index] ?? 0;
  return {
    x: tileX * WORLD_TILE + TILE_CENTER_X + ox + (active ? 0 : INACTIVE_GROUP_SHIFT_X),
    y: tileY * WORLD_TILE + TILE_FLOOR_Y + oy,
  };
}

/** World position of the hero name label above the feet. */
export function heroNamePosition(x: number, y: number): Point {
  return { x, y: y - HERO_NAME_OFFSET_Y };
}

/** World rect of an object marker on its tile. */
export function markerRect(tileX: number, tileY: number): Rect {
  return {
    x: tileX * WORLD_TILE + MARKER_OFFSET_X,
    y: tileY * WORLD_TILE + MARKER_OFFSET_Y,
    width: MARKER_SIZE,
    height: MARKER_SIZE,
  };
}

/** Anchor (bottom centre) of the blood decal filling its tile: feet line of the tile. */
export function bloodDecalPosition(tileX: number, tileY: number): Point {
  return {
    x: tileX * WORLD_TILE + TILE_CENTER_X,
    y: tileY * WORLD_TILE + TILE_FLOOR_Y,
  };
}

/**
 * Anchor (bottom centre) of a corpse on its death tile. Multiple corpses on the
 * same tile use the group formation offsets so a GroupWipe does not stack them.
 */
export function corpsePosition(tileX: number, tileY: number, slotIndex: number): Point {
  const ox = GROUP_OFFSETS_X[slotIndex] ?? 0;
  const oy = GROUP_OFFSETS_Y[slotIndex] ?? 0;
  return {
    x: tileX * WORLD_TILE + TILE_CENTER_X + ox,
    y: tileY * WORLD_TILE + TILE_FLOOR_Y + oy,
  };
}
