import type Phaser from 'phaser';
import { WORLD_TILE } from '../core/constants';
import {
  MAP_LAYER_GROUND,
  MAP_LAYER_WALLS,
  TILESET_KEY,
  TILESET_NAME,
  worldTilemapOptions,
  type TilemapRuntimeInfo,
} from '../core/tilemapConfig';

/** Optional world-pixel crop offset for layers (used by the title backdrop). */
export interface WorldTilemapLayerOffset {
  x: number;
  y: number;
}

const DEFAULT_LAYER_OFFSET: WorldTilemapLayerOffset = { x: 0, y: 0 };

/**
 * Creates a tilemap from the cached tmj and renders its ground/walls layers at
 * WORLD_TILE per tile. The tmj keeps logical TILE metadata; the map grid and
 * tileset tile size are raised in memory instead of scaling a layer.
 */
export function loadWorldTilemap(
  scene: Phaser.Scene,
  roomId: string,
  runtime?: Partial<TilemapRuntimeInfo>,
  layerAlpha?: number,
  layerOffset?: WorldTilemapLayerOffset,
): Phaser.Tilemaps.Tilemap | null {
  if (!scene.cache.tilemap.exists(roomId)) return null;
  const map = scene.make.tilemap({ key: roomId });
  map.setBaseTileSize(WORLD_TILE, WORLD_TILE);
  const options = worldTilemapOptions(runtime);
  const tiles = map.addTilesetImage(
    TILESET_NAME,
    TILESET_KEY,
    options.tileWidth,
    options.tileHeight,
    options.margin,
    options.spacing,
  );
  if (!tiles) {
    map.destroy();
    return null;
  }
  const offset = layerOffset ?? DEFAULT_LAYER_OFFSET;
  const ground = map.createLayer(MAP_LAYER_GROUND, tiles, offset.x, offset.y);
  const walls = map.createLayer(MAP_LAYER_WALLS, tiles, offset.x, offset.y);
  if (layerAlpha !== undefined) {
    ground?.setAlpha(layerAlpha);
    walls?.setAlpha(layerAlpha);
  }
  return map;
}
