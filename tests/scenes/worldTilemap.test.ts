import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W, TILE, WORLD_SCALE, WORLD_TILE } from '../../src/core/constants';
import { loadContent } from '../../src/core/ContentLoader';
import {
  MAP_WORLD_H,
  MAP_WORLD_W,
  TILESET_COLUMNS,
  TILESET_IMAGE_HEIGHT,
  TILESET_IMAGE_WIDTH,
  TILESET_KEY,
  TILESET_NAME,
  TILESET_ROWS,
  TILESET_TILE_COUNT,
} from '../../src/core/tilemapConfig';
import { loadWorldTilemap } from '../../src/scenes/worldTilemap';
import { TITLE_BACKDROP_ALPHA } from '../../src/ui/titleLayout';

interface FakeLayer {
  alpha: number;
  setAlpha: (value: number) => FakeLayer;
}

function fakeScene(options: { exists?: boolean; tileset?: boolean } = {}) {
  const calls: string[] = [];
  const baseSize: number[] = [];
  const tilesetArgs: unknown[][] = [];
  const layers: Array<{ name: string; alpha: number }> = [];
  const map = {
    setBaseTileSize: (w: number, h: number) => {
      baseSize.push(w, h);
      calls.push('setBaseTileSize');
      return map;
    },
    addTilesetImage: (...args: unknown[]) => {
      tilesetArgs.push(args);
      calls.push('addTilesetImage');
      return options.tileset === false ? null : { name: 'tiles' };
    },
    createLayer: (name: string, tiles: unknown) => {
      expect(tiles).toEqual({ name: 'tiles' });
      const entry = { name, alpha: 1 };
      layers.push(entry);
      const layer: FakeLayer = {
        get alpha() {
          return entry.alpha;
        },
        setAlpha(value: number) {
          entry.alpha = value;
          return layer;
        },
      };
      calls.push(`createLayer:${name}`);
      return layer;
    },
    destroy: () => {
      calls.push('destroy');
    },
  };
  const scene = {
    cache: { tilemap: { exists: () => options.exists !== false } },
    make: {
      tilemap: () => {
        calls.push('tilemap');
        return map;
      },
    },
  };
  return { scene, calls, baseSize, tilesetArgs, layers };
}

async function realContent() {
  return loadContent(async (file) => readFileSync(path.resolve('public', file), 'utf8'));
}

describe('loadWorldTilemap (issue #43)', () => {
  it('raises map and tileset tile size to 256 in memory without scaling layers', () => {
    const fake = fakeScene();
    const map = loadWorldTilemap(
      fake.scene as never,
      'z1_porch',
      { tilesetMargin: 2, tilesetSpacing: 1 },
      TITLE_BACKDROP_ALPHA,
    );
    expect(map).not.toBeNull();
    expect(fake.baseSize).toEqual([WORLD_TILE, WORLD_TILE]);
    expect(fake.tilesetArgs).toEqual([[TILESET_NAME, TILESET_KEY, WORLD_TILE, WORLD_TILE, 2, 1]]);
    expect(fake.layers).toEqual([
      { name: 'ground', alpha: TITLE_BACKDROP_ALPHA },
      { name: 'walls', alpha: TITLE_BACKDROP_ALPHA },
    ]);
    expect(fake.calls).not.toContain('setScale');
  });

  it('returns null when the room map is not cached or the tileset is missing', () => {
    const missing = fakeScene({ exists: false });
    expect(loadWorldTilemap(missing.scene as never, 'z1_porch')).toBeNull();
    expect(missing.calls).toEqual([]);

    const noTiles = fakeScene({ tileset: false });
    expect(loadWorldTilemap(noTiles.scene as never, 'z1_porch')).toBeNull();
    expect(noTiles.calls).toContain('destroy');
  });

  it('slices the committed 2048x1024 tileset into 32 tiles of 256 covering every 30x14 map', async () => {
    const tileset = readFileSync(path.resolve('public/tilesets', 'mansion.webp'));
    expect(tileset.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(tileset.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const meta = await sharp(tileset).metadata();
    const imageWidth = meta.width ?? 0;
    const imageHeight = meta.height ?? 0;
    expect(imageWidth).toBe(TILESET_IMAGE_WIDTH);
    expect(imageHeight).toBe(TILESET_IMAGE_HEIGHT);
    expect([imageWidth, imageHeight]).toEqual([2048, 1024]);

    const columns = imageWidth / WORLD_TILE;
    const rows = imageHeight / WORLD_TILE;
    expect(columns).toBe(TILESET_COLUMNS);
    expect(rows).toBe(TILESET_ROWS);
    expect(columns * rows).toBe(TILESET_TILE_COUNT);
    expect(MAP_W * WORLD_TILE).toBe(7680);
    expect(MAP_H * WORLD_TILE).toBe(3584);
    expect(MAP_WORLD_W).toBe(7680);
    expect(MAP_WORLD_H).toBe(3584);

    const content = await realContent();
    expect(content.runtime).toHaveLength(10);
    for (const runtime of content.runtime) {
      expect(runtime.tileWidth, runtime.id).toBe(TILE);
      expect(runtime.tileHeight, runtime.id).toBe(TILE);
      expect(runtime.tilesetTileWidth, runtime.id).toBe(TILE);
      expect(runtime.tilesetTileHeight, runtime.id).toBe(TILE);
      expect(runtime.tilesetImageWidth, runtime.id).toBe(imageWidth);
      expect(runtime.tilesetImageHeight, runtime.id).toBe(imageHeight);
      expect(runtime.tilesetColumns, runtime.id).toBe(columns);
      expect(runtime.tilesetTileCount, runtime.id).toBe(columns * rows);
      expect(runtime.width * runtime.tileWidth * WORLD_SCALE, runtime.id).toBe(MAP_WORLD_W);
      expect(runtime.height * runtime.tileHeight * WORLD_SCALE, runtime.id).toBe(MAP_WORLD_H);

      // Same Phaser Tileset.updateTileData formula used by addTilesetImage.
      const usableW = imageWidth - runtime.tilesetMargin * 2 + runtime.tilesetSpacing;
      const usableH = imageHeight - runtime.tilesetMargin * 2 + runtime.tilesetSpacing;
      const tileWorldW = runtime.tilesetTileWidth * WORLD_SCALE;
      const tileWorldH = runtime.tilesetTileHeight * WORLD_SCALE;
      expect(usableW % (tileWorldW + runtime.tilesetSpacing), runtime.id).toBe(0);
      expect(usableH % (tileWorldH + runtime.tilesetSpacing), runtime.id).toBe(0);
      expect(usableW / (tileWorldW + runtime.tilesetSpacing), runtime.id).toBe(columns);
      expect(usableH / (tileWorldH + runtime.tilesetSpacing), runtime.id).toBe(rows);

      const tmj = JSON.parse(readFileSync(path.resolve('public', 'maps', `${runtime.id}.tmj`), 'utf8')) as {
        layers: Array<{ data?: number[] }>;
        tilesets: Array<{ firstgid: number; imagewidth: number; imageheight: number; tilecount: number }>;
      };
      expect(tmj.tilesets[0]).toMatchObject({
        imagewidth: imageWidth,
        imageheight: imageHeight,
        tilecount: columns * rows,
      });
      const firstgid = tmj.tilesets[0]?.firstgid ?? 1;
      for (const layer of tmj.layers) {
        for (const gid of layer.data ?? []) {
          if (!gid) continue;
          const local = gid - firstgid;
          expect(local, `${runtime.id} gid ${gid}`).toBeGreaterThanOrEqual(0);
          expect(local, `${runtime.id} gid ${gid}`).toBeLessThan(TILESET_TILE_COUNT);
        }
      }

      const fake = fakeScene();
      expect(loadWorldTilemap(fake.scene as never, runtime.id, runtime)).not.toBeNull();
      expect(fake.tilesetArgs).toEqual([[TILESET_NAME, TILESET_KEY, WORLD_TILE, WORLD_TILE, 0, 0]]);
    }
  });

  it('keeps ExploreScene and TitleScene on loadWorldTilemap without setScale or hardcoded 256 tiles', () => {
    for (const file of ['ExploreScene.ts', 'TitleScene.ts']) {
      const source = readFileSync(path.resolve('src/scenes', file), 'utf8');
      expect(source, file).not.toContain('setScale');
      // 256 is a valid world tile size now; scenes must take it from WORLD_TILE via loadWorldTilemap.
      expect(source, file).not.toMatch(/tileWidth:\s*256|tileHeight:\s*256/);
      expect(source, file).toContain('loadWorldTilemap');
    }
  });
});
