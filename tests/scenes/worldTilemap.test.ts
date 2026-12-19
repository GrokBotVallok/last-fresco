import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORLD_TILE } from '../../src/core/constants';
import { loadWorldTilemap } from '../../src/scenes/worldTilemap';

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

describe('loadWorldTilemap (issue #43)', () => {
  it('raises map and tileset tile size to 256 in memory without scaling layers', () => {
    const fake = fakeScene();
    const map = loadWorldTilemap(
      fake.scene as never,
      'z1_porch',
      { tilesetMargin: 2, tilesetSpacing: 1 },
      0.45,
    );
    expect(map).not.toBeNull();
    expect(fake.baseSize).toEqual([WORLD_TILE, WORLD_TILE]);
    expect(fake.tilesetArgs).toEqual([['mansion', 'mansion', WORLD_TILE, WORLD_TILE, 2, 1]]);
    expect(fake.layers.map((layer) => layer.name)).toEqual(['ground', 'walls']);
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

  it('keeps ExploreScene and TitleScene free of setScale(16) and 256 literals', () => {
    for (const file of ['ExploreScene.ts', 'TitleScene.ts']) {
      const source = readFileSync(path.resolve('src/scenes', file), 'utf8');
      expect(source, file).not.toContain('setScale');
      expect(source, file).not.toMatch(/\b256\b/);
      expect(source, file).toContain('loadWorldTilemap');
    }
  });
});
