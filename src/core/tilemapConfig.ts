import { MAP_H, MAP_W, WORLD_TILE } from './constants';

/**
 * Tilemap loading contract for the x16 world scale (issue #43, план-х16 «Тайлмап»):
 * `.tmj` files keep logical 16 px tile metadata; the renderer draws them at WORLD_TILE
 * (256 px) by updating the map and tileset in memory, without setScale(16).
 *
 * Painted tileset layout (issue #57): each 256×256 tile is surrounded by a 2 px gutter
 * filled with duplicated edge pixels (`margin` around the sheet, `spacing` between
 * tiles). Under linear filtering the sampler only ever reaches edge duplicates, so
 * there are zero seams between tiles. Sheet size follows the tileset slicing grid
 * formula: `margin*2 + columns*tile + (columns-1)*spacing`.
 */

/** Tileset name in every `public/maps/*.tmj` (tools/lib/maps.mjs). */
export const TILESET_NAME = 'mansion';
/** Texture key loaded in BootScene from `TILESET_ASSET` (public/tilesets/mansion.webp). */
export const TILESET_KEY = 'mansion';
/** Path under `public/` of the painted x16 tileset with 2 px gutter (issue #57, WebP since #63). */
export const TILESET_ASSET = 'tilesets/mansion.webp';
/** Rendered layer names in every map (tools/lib/maps.mjs, ContentValidate). */
export const MAP_LAYER_GROUND = 'ground';
export const MAP_LAYER_WALLS = 'walls';
export const MAP_LAYER_OBJECTS = 'objects';
/** Painted tileset edge gutter in sheet px (issue #57): 2 px duplicated edge pixels. */
export const DEFAULT_TILESET_MARGIN = 2;
export const DEFAULT_TILESET_SPACING = 2;

/** Logical tileset sheet grid in tmj: 32 tiles (8 columns x 4 rows) of TILE px. */
export const TILESET_COLUMNS = 8;
export const TILESET_ROWS = 4;
export const TILESET_TILE_COUNT = TILESET_COLUMNS * TILESET_ROWS;
/** Real x16 painted tileset size: 8x4 tiles of 256 px with 2 px gutters = 2066x1034. */
export const TILESET_IMAGE_WIDTH =
  TILESET_COLUMNS * WORLD_TILE + (TILESET_COLUMNS - 1) * DEFAULT_TILESET_SPACING + DEFAULT_TILESET_MARGIN * 2;
export const TILESET_IMAGE_HEIGHT =
  TILESET_ROWS * WORLD_TILE + (TILESET_ROWS - 1) * DEFAULT_TILESET_SPACING + DEFAULT_TILESET_MARGIN * 2;

/** World pixel size of a full 30x14 map: 7680x3584 (plan x16, issue #43). */
export const MAP_WORLD_W = MAP_W * WORLD_TILE;
export const MAP_WORLD_H = MAP_H * WORLD_TILE;

/** Tileset margin/spacing (source image px) read from a map's tmj tileset metadata. */
export interface TilemapRuntimeInfo {
  tilesetMargin: number;
  tilesetSpacing: number;
}

export interface WorldTilesetOptions {
  /** In-memory tile size passed to the renderer (not the logical 16 px from tmj). */
  tileWidth: number;
  tileHeight: number;
  /** Kept from tmj so a painted tileset with edge padding slices without seams. */
  margin: number;
  spacing: number;
}

/** Builds the tileset options for a map at world x16 scale. */
export function worldTilemapOptions(runtime?: Partial<TilemapRuntimeInfo>): WorldTilesetOptions {
  return {
    tileWidth: WORLD_TILE,
    tileHeight: WORLD_TILE,
    margin: runtime?.tilesetMargin ?? DEFAULT_TILESET_MARGIN,
    spacing: runtime?.tilesetSpacing ?? DEFAULT_TILESET_SPACING,
  };
}
