import { describe, expect, it } from 'vitest';
import { WORLD_TILE } from '../../src/core/constants';
import { TmjSchema } from '../../src/core/schemas';
import {
  DEFAULT_TILESET_MARGIN,
  DEFAULT_TILESET_SPACING,
  MAP_WORLD_H,
  MAP_WORLD_W,
  TILESET_COLUMNS,
  TILESET_IMAGE_HEIGHT,
  TILESET_IMAGE_WIDTH,
  TILESET_ROWS,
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

  it('reserves a 2 px replicated edge gutter on the painted tileset (issue #57)', () => {
    expect([DEFAULT_TILESET_MARGIN, DEFAULT_TILESET_SPACING]).toEqual([2, 2]);
    expect([TILESET_IMAGE_WIDTH, TILESET_IMAGE_HEIGHT]).toEqual([2066, 1034]);
    expect(TILESET_IMAGE_WIDTH).toBe(
      DEFAULT_TILESET_MARGIN * 2 + TILESET_COLUMNS * WORLD_TILE + (TILESET_COLUMNS - 1) * DEFAULT_TILESET_SPACING,
    );
    expect(TILESET_IMAGE_HEIGHT).toBe(
      DEFAULT_TILESET_MARGIN * 2 + TILESET_ROWS * WORLD_TILE + (TILESET_ROWS - 1) * DEFAULT_TILESET_SPACING,
    );
    // Phaser Tileset.updateTileData slicing formula (same as ContentValidate).
    const usableW = TILESET_IMAGE_WIDTH - DEFAULT_TILESET_MARGIN * 2 + DEFAULT_TILESET_SPACING;
    const usableH = TILESET_IMAGE_HEIGHT - DEFAULT_TILESET_MARGIN * 2 + DEFAULT_TILESET_SPACING;
    expect(usableW % (WORLD_TILE + DEFAULT_TILESET_SPACING)).toBe(0);
    expect(usableH % (WORLD_TILE + DEFAULT_TILESET_SPACING)).toBe(0);
    expect(usableW / (WORLD_TILE + DEFAULT_TILESET_SPACING)).toBe(TILESET_COLUMNS);
    expect(usableH / (WORLD_TILE + DEFAULT_TILESET_SPACING)).toBe(TILESET_ROWS);
    // WebGL texture size limit.
    expect(Math.max(TILESET_IMAGE_WIDTH, TILESET_IMAGE_HEIGHT)).toBeLessThanOrEqual(4096);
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
