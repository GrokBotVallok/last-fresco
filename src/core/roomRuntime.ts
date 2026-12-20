import type { TmjMap } from './schemas';
import {
  DEFAULT_TILESET_MARGIN,
  DEFAULT_TILESET_SPACING,
  MAP_LAYER_OBJECTS,
  MAP_LAYER_WALLS,
} from './tilemapConfig';

export interface MapObject {
  name: string;
  type: string;
  x: number;
  y: number;
  trigger: 'interact' | 'step';
  untilFlag?: string;
  repeat: boolean;
}

export interface RoomRuntime {
  id: string;
  width: number;
  height: number;
  /** Tile pixel size from the Tiled map (both axes). */
  tileWidth: number;
  tileHeight: number;
  /** Layer names in map order (expected: ground, walls, objects). */
  layers: string[];
  /** Name of the first tileset, or null when absent. */
  tileset: string | null;
  /** Logical tileset tile size from tmj (16 px; rendered at WORLD_TILE). */
  tilesetTileWidth: number;
  tilesetTileHeight: number;
  /** Tileset edge margin/spacing in source pixels from tmj (painted gutter defaults when absent). */
  tilesetMargin: number;
  tilesetSpacing: number;
  /** Declared tileset image size/grid from tmj (null when absent in test maps). */
  tilesetImageWidth: number | null;
  tilesetImageHeight: number | null;
  tilesetColumns: number | null;
  tilesetTileCount: number | null;
  blocked: boolean[][];
  objects: MapObject[];
}

function prop(properties: { name: string; value: string | number | boolean }[] | undefined, name: string) {
  return properties?.find((entry) => entry.name === name)?.value;
}

export function buildRuntime(roomId: string, tmj: TmjMap): RoomRuntime {
  const tileset = tmj.tilesets[0];
  if (!tileset) throw new Error(`tileset:${roomId}`);
  const collide = new Set<number>();
  for (const tile of tileset.tiles ?? []) {
    if (tile.properties?.some((p) => p.name === 'collides' && p.value === true)) collide.add(tile.id);
  }
  const blocked = Array.from({ length: tmj.height }, () => Array<boolean>(tmj.width).fill(false));
  const walls = tmj.layers.find((layer) => layer.name === MAP_LAYER_WALLS);
  if (walls?.data) {
    for (let i = 0; i < walls.data.length; i += 1) {
      const gid = walls.data[i] ?? 0;
      if (!gid) continue;
      const local = gid - tileset.firstgid;
      if (!collide.has(local)) continue;
      const x = i % tmj.width;
      const y = Math.floor(i / tmj.width);
      const row = blocked[y];
      if (row) row[x] = true;
    }
  }
  const objects: MapObject[] = [];
  const layer = tmj.layers.find((entry) => entry.name === MAP_LAYER_OBJECTS);
  for (const obj of layer?.objects ?? []) {
    const tileX = Number(prop(obj.properties, 'tileX') ?? Math.floor(obj.x / tmj.tilewidth));
    const tileY = Number(prop(obj.properties, 'tileY') ?? Math.floor(obj.y / tmj.tileheight));
    const until = prop(obj.properties, 'untilFlag');
    const trigger = prop(obj.properties, 'trigger') === 'step' ? 'step' : 'interact';
    objects.push({
      name: obj.name ?? '',
      type: obj.type ?? 'interact',
      x: tileX,
      y: tileY,
      trigger,
      untilFlag: typeof until === 'string' && until.length > 0 ? until : undefined,
      repeat: prop(obj.properties, 'repeat') === true,
    });
  }
  return {
    id: roomId,
    width: tmj.width,
    height: tmj.height,
    tileWidth: tmj.tilewidth,
    tileHeight: tmj.tileheight,
    layers: tmj.layers.map((entry) => entry.name),
    tileset: tmj.tilesets[0]?.name ?? null,
    tilesetTileWidth: tileset.tilewidth ?? tmj.tilewidth,
    tilesetTileHeight: tileset.tileheight ?? tmj.tileheight,
    tilesetMargin: tileset.margin ?? DEFAULT_TILESET_MARGIN,
    tilesetSpacing: tileset.spacing ?? DEFAULT_TILESET_SPACING,
    tilesetImageWidth: tileset.imagewidth ?? null,
    tilesetImageHeight: tileset.imageheight ?? null,
    tilesetColumns: tileset.columns ?? null,
    tilesetTileCount: tileset.tilecount ?? null,
    blocked,
    objects,
  };
}

export function isTileBlocked(runtime: RoomRuntime, flags: Record<string, boolean>, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= runtime.width || y >= runtime.height) return true;
  if (runtime.blocked[y]?.[x]) return true;
  return runtime.objects.some((obj) => obj.x === x && obj.y === y && !!obj.untilFlag && flags[obj.untilFlag] !== true);
}

export function spawnIndex(rooms: RoomRuntime[]): Record<string, Record<string, { x: number; y: number }>> {
  const spawns: Record<string, Record<string, { x: number; y: number }>> = {};
  for (const room of rooms) {
    const table: Record<string, { x: number; y: number }> = {};
    for (const obj of room.objects) {
      if (obj.type === 'spawn' && obj.name) table[obj.name] = { x: obj.x, y: obj.y };
    }
    spawns[room.id] = table;
  }
  return spawns;
}
