import { describe, expect, it } from 'vitest';
import { WORLD_TILE } from '../../src/core/constants';
import { TmjSchema } from '../../src/core/schemas';
import {
  DEFAULT_TILESET_MARGIN,
  DEFAULT_TILESET_SPACING,
  MAP_WORLD_H,
  MAP_WORLD_W,
  worldTilemapOptions,
} from '../../src/core/tilemapConfig';

describe('tilemapConfig (issue #43)', () => {
  it('renders maps at 256px world tiles while tmj keeps 16px logic', () => {
    expect(WORLD_TILE).toBe(256);
    expect(MAP_WORLD_W).toBe(7680);
    expect(MAP_WORLD_H).toBe(3584);
    expect(worldTilemapOptions()).toEqual({
      tileWidth: WORLD_TILE,
      tileHeight: WORLD_TILE,
      margin: DEFAULT_TILESET_MARGIN,
      spacing: DEFAULT_TILESET_SPACING,
    });
  });

  it('passes tileset margin/spacing from tmj through to Phaser options', () => {
    expect(worldTilemapOptions({ tilesetMargin: 2, tilesetSpacing: 1 })).toEqual({
      tileWidth: WORLD_TILE,
      tileHeight: WORLD_TILE,
      margin: 2,
      spacing: 1,
    });
  });

  it('keeps tileset margin/spacing when parsing tmj', () => {
    const parsed = TmjSchema.parse({
      width: 30,
      height: 14,
      tilewidth: 16,
      tileheight: 16,
      layers: [],
      tilesets: [{ firstgid: 1, name: 'mansion', margin: 2, spacing: 1 }],
    });
    expect(parsed.tilesets[0]).toMatchObject({ margin: 2, spacing: 1 });
  });
});
