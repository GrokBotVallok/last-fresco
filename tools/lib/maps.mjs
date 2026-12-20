import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { hash } from './hash.mjs';

/**
 * Tilemap generator core.
 *
 * A map source is a plain object. The prototype format is:
 *   { id, width, height, rows: string[], objects: MapObject[], seed?, floor? }
 * `rows` are ASCII rows of the same legend the old slice used. The legacy
 * spec ({ width, height, floor, doors, cells, objects }) is still accepted
 * with explicit width/height so there are no implicit 24x16 defaults.
 *
 * Output contract: one Tiled JSON map at `public/maps/<id>.tmj` with the
 * layers `ground`, `walls`, `objects` and the `mansion` tileset.
 */

export const WALK = new Set(['.', ',', ';', 'w', 'r', 'd', 'x', 'u', 'o', 'E', 'N', 'I', 'K', 'B']);
export const GROUND = { '.': 0, ',': 1, ';': 2, w: 3, r: 5, d: 12, x: 13, u: 15 };
export const WALL = { '#': 6, W: 8, F: 16, P: 9, T: 10, C: 11, S: 17, R: 19, '=': 18, D: 8, '?': 16, M: 16 };
export const COLLIDE = [6, 7, 8, 9, 10, 11, 16, 17, 18, 19];
/** Base ground tile per named floor from the prototype map source. */
export const FLOOR_TILES = { wood: 0, plaster: 4, tile: 20 };

/**
 * Logical tile grid in `.tmj` stays 16 px (src/core/constants.ts TILE); the
 * tileset is painted at WORLD_SCALE=16 (256 px tiles, #43/#57) and Phaser
 * raises the in-memory tile size to WORLD_TILE. `imagewidth/imageheight` in
 * tmj describe the real committed WebP (8x4 tiles of 256 px with a 2 px
 * margin/spacing gutter = 2066x1034, #57).
 */
export const TILE_SIZE = 16;
export const WORLD_SCALE = 16;
export const WORLD_TILE = TILE_SIZE * WORLD_SCALE;
export const TILESET_COLUMNS = 8;
export const TILESET_ROWS = 4;
export const TILESET_TILE_COUNT = TILESET_COLUMNS * TILESET_ROWS;
/** Edge gutter in sheet px: duplicated edge pixels around (`margin`) and between (`spacing`) tiles. */
export const TILESET_MARGIN = 2;
export const TILESET_SPACING = 2;
export const TILESET_IMAGE_WIDTH =
  TILESET_COLUMNS * WORLD_TILE + (TILESET_COLUMNS - 1) * TILESET_SPACING + TILESET_MARGIN * 2;
export const TILESET_IMAGE_HEIGHT =
  TILESET_ROWS * WORLD_TILE + (TILESET_ROWS - 1) * TILESET_SPACING + TILESET_MARGIN * 2;

const KNOWN_OBJECT_KEYS = new Set(['name', 'type', 'x', 'y', 'untilFlag', 'trigger', 'props']);

function blank(floorChar, width, height) {
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const row = [];
    for (let x = 0; x < width; x += 1) {
      const border = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      row.push(border ? '#' : floorChar);
    }
    rows.push(row);
  }
  return rows;
}

function crack(rows, seed, width, height) {
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      if (rows[y][x] !== '.' && rows[y][x] !== 'w') continue;
      const n = hash(x, y, seed);
      if (rows[y][x] === '.' && n > 0.9) rows[y][x] = ',';
      else if (rows[y][x] === '.' && n > 0.84) rows[y][x] = ';';
    }
  }
}

function reach(rows, blocks, from, width, height) {
  const seen = new Set();
  const queue = [from];
  while (queue.length) {
    const [x, y] = queue.pop();
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    if (!WALK.has(rows[y][x])) continue;
    if (blocks.has(key)) continue;
    seen.add(key);
    queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return seen;
}

function propertyFor(key, value) {
  if (typeof value === 'number') return { name: key, type: 'int', value };
  if (typeof value === 'boolean') return { name: key, type: 'bool', value };
  return { name: key, type: 'string', value: String(value) };
}

function makeObject(id, obj) {
  const properties = [
    { name: 'tileX', type: 'int', value: obj.x },
    { name: 'tileY', type: 'int', value: obj.y },
  ];
  if (obj.untilFlag) properties.push({ name: 'untilFlag', type: 'string', value: obj.untilFlag });
  if (obj.trigger) properties.push({ name: 'trigger', type: 'string', value: obj.trigger });
  if (obj.props && typeof obj.props === 'object') {
    for (const [key, value] of Object.entries(obj.props)) {
      if (value == null) continue;
      properties.push(propertyFor(key, value));
    }
  }
  for (const [key, value] of Object.entries(obj)) {
    if (KNOWN_OBJECT_KEYS.has(key) || value == null) continue;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue;
    properties.push(propertyFor(key, value));
  }
  return {
    id,
    name: obj.name,
    type: obj.type,
    x: obj.x * 16,
    y: obj.y * 16,
    width: 16,
    height: 16,
    rotation: 0,
    visible: true,
    properties,
  };
}

function sourceRows(source) {
  if (Array.isArray(source.rows)) {
    const rows = source.rows.map((row) => [...String(row)]);
    const height = source.height ?? rows.length;
    const width = source.width ?? (rows[0] ? rows[0].length : 0);
    if (rows.length !== height) throw new Error(`${source.id} height ${rows.length} does not match ${height}`);
    for (let y = 0; y < rows.length; y += 1) {
      if (rows[y].length !== width) throw new Error(`${source.id} row ${y} width ${rows[y].length} does not match ${width}`);
    }
    if (source.crack) crack(rows, source.seed ?? 0, width, height);
    return { rows, width, height, seed: source.seed ?? 0 };
  }

  if (!Number.isInteger(source.width) || !Number.isInteger(source.height) || source.width <= 0 || source.height <= 0) {
    throw new Error(`${source.id} requires explicit positive integer width and height`);
  }
  const width = source.width;
  const height = source.height;
  const rows = blank(source.floor, width, height);
  for (const door of source.doors ?? []) rows[door.y][door.x] = door.ch;
  for (const cell of source.cells ?? []) rows[cell.y][cell.x] = cell.ch;
  if (source.floor === '.') crack(rows, source.seed ?? 0, width, height);
  return { rows, width, height, seed: source.seed ?? 0 };
}

export function buildMapObject(source) {
  if (!source || typeof source.id !== 'string' || source.id.length === 0) {
    throw new Error('map source requires a non-empty id');
  }
  const objects = Array.isArray(source.objects) ? source.objects : [];
  const { rows, width: W, height: H, seed } = sourceRows(source);

  for (const obj of objects) {
    if (!Number.isInteger(obj.x) || !Number.isInteger(obj.y) || obj.x < 0 || obj.y < 0 || obj.x >= W || obj.y >= H) {
      throw new Error(`${source.id} object ${obj.name} out of bounds (${obj.x},${obj.y})`);
    }
  }

  for (let x = 1; x < W - 1; x += 3) {
    if (rows[0][x] === '#') rows[0][x] = 'W';
    if (rows[H - 1][x] === '#' && hash(x, 3, seed) > 0.4) rows[H - 1][x] = 'W';
  }

  const blocks = new Set(objects.filter((o) => o.untilFlag).map((o) => `${o.x},${o.y}`));
  const spawns = objects.filter((o) => o.type === 'spawn');
  const origin = spawns[0];
  if (!origin) throw new Error(`${source.id} has no spawn object`);
  const closedFromOrigin = reach(rows, blocks, [origin.x, origin.y], W, H);
  const open = new Set();
  const closed = new Set();
  for (const spawn of spawns) {
    for (const cell of reach(rows, new Set(), [spawn.x, spawn.y], W, H)) open.add(cell);
    for (const cell of reach(rows, blocks, [spawn.x, spawn.y], W, H)) closed.add(cell);
  }
  const separate = source.allowDisconnectedSpawns === true;
  for (const spawn of spawns) {
    const key = `${spawn.x},${spawn.y}`;
    if (!open.has(key)) throw new Error(`${source.id} spawn ${spawn.name} not walkable (${key})`);
    if (!separate && !closedFromOrigin.has(key)) {
      throw new Error(`${source.id} spawn ${spawn.name} unreachable (${key})`);
    }
  }
  const hasApproach = (set, x, y) =>
    set.has(`${x},${y}`) ||
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dx, dy]) => set.has(`${x + dx},${y + dy}`));
  for (const obj of objects) {
    if (obj.trigger === 'step' && !closed.has(`${obj.x},${obj.y}`)) {
      throw new Error(`${source.id} step ${obj.name} unreachable`);
    }
    if (obj.type === 'exit' && !hasApproach(open, obj.x, obj.y)) {
      throw new Error(`${source.id} exit ${obj.name} not open`);
    }
    if (obj.type === 'interact' && !hasApproach(open, obj.x, obj.y)) {
      throw new Error(`${source.id} interact ${obj.name} has no approach`);
    }
  }

  const namedFloor = Array.isArray(source.rows) ? FLOOR_TILES[source.floor] : undefined;
  const under = namedFloor ?? (source.floor === 'w' ? 3 : 0);
  const ground = [];
  const walls = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const ch = rows[y][x];
      let gid = GROUND[ch];
      if (namedFloor !== undefined) {
        if (gid == null || gid === 0) gid = namedFloor;
        else if (namedFloor !== 0 && (ch === ',' || ch === ';')) gid = namedFloor;
      } else if (gid == null) {
        gid = under;
      }
      ground.push(gid + 1);
      let wall = WALL[ch] ?? 0;
      if (ch === '#' && hash(x, y, 11) > 0.78) wall = 7;
      walls.push(wall === 0 ? 0 : wall + 1);
    }
  }

  const mapObjects = objects.map((obj, index) => makeObject(index + 1, obj));
  return {
    compressionlevel: -1,
    width: W,
    height: H,
    tilewidth: TILE_SIZE,
    tileheight: TILE_SIZE,
    infinite: false,
    orientation: 'orthogonal',
    renderorder: 'right-down',
    tiledversion: '1.10.2',
    type: 'map',
    version: '1.10',
    nextlayerid: 4,
    nextobjectid: mapObjects.length + 1,
    layers: [
      { id: 1, name: 'ground', type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data: ground },
      { id: 2, name: 'walls', type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data: walls },
      {
        id: 3,
        name: 'objects',
        type: 'objectgroup',
        draworder: 'topdown',
        opacity: 1,
        visible: true,
        x: 0,
        y: 0,
        objects: mapObjects,
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: 'mansion',
        tilewidth: TILE_SIZE,
        tileheight: TILE_SIZE,
        tilecount: TILESET_TILE_COUNT,
        columns: TILESET_COLUMNS,
        image: '../tilesets/mansion.webp',
        imagewidth: TILESET_IMAGE_WIDTH,
        imageheight: TILESET_IMAGE_HEIGHT,
        margin: TILESET_MARGIN,
        spacing: TILESET_SPACING,
        tiles: COLLIDE.map((id) => ({ id, properties: [{ name: 'collides', type: 'bool', value: true }] })),
      },
    ],
  };
}

export function writeMapTmj(source, root) {
  const map = buildMapObject(source);
  const dir = path.join(root, 'maps');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${source.id}.tmj`);
  writeFileSync(file, JSON.stringify(map));
  return file;
}
