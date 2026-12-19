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
  const ground = map.createLayer(MAP_LAYER_GROUND, tiles);
  const walls = map.createLayer(MAP_LAYER_WALLS, tiles);
  if (layerAlpha !== undefined) {
    ground?.setAlpha(layerAlpha);
    walls?.setAlpha(layerAlpha);
  }
  return map;
}
