import type Phaser from 'phaser';
import { WORLD_TILE } from '../core/constants';

/** Tileset name/key and layer names shared with public/maps/*.tmj (#43). */
const TILESET_NAME = 'mansion';
const TILESET_KEY = 'mansion';
const GROUND_LAYER = 'ground';
const WALLS_LAYER = 'walls';
/** Temporary tileset has no edge padding/spacing (#43). */
const DEFAULT_TILESET_GAP = 0;

export interface TitleBackdropOptions {
  /** Layer opacity so the menu stays readable over the map. */
  alpha: number;
  /** World-space crop offset so the 30×14 map centre fills the screen. */
  offsetX: number;
  offsetY: number;
  tilesetMargin?: number;
  tilesetSpacing?: number;
}

/**
 * World-scale title backdrop (#51 aligned with #43): the start-room tilemap is
 * drawn at WORLD_TILE per tile and cropped to the 1920×1080 screen centre.
 */
export function loadWorldTilemap(
  scene: Phaser.Scene,
  roomId: string,
  options: TitleBackdropOptions,
): Phaser.Tilemaps.Tilemap | null {
  if (!scene.cache.tilemap.exists(roomId)) return null;
  const map = scene.make.tilemap({ key: roomId });
  map.setBaseTileSize(WORLD_TILE, WORLD_TILE);
  const tiles = map.addTilesetImage(
    TILESET_NAME,
    TILESET_KEY,
    WORLD_TILE,
    WORLD_TILE,
    options.tilesetMargin ?? DEFAULT_TILESET_GAP,
    options.tilesetSpacing ?? DEFAULT_TILESET_GAP,
  );
  if (!tiles) {
    map.destroy();
    return null;
  }
  map.createLayer(GROUND_LAYER, tiles, options.offsetX, options.offsetY)?.setAlpha(options.alpha);
  map.createLayer(WALLS_LAYER, tiles, options.offsetX, options.offsetY)?.setAlpha(options.alpha);
  return map;
}
