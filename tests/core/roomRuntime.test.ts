import { describe, expect, it } from 'vitest';
import { TILE, WORLD_TILE } from '../../src/core/constants';
import type { TmjMap } from '../../src/core/schemas';
import { buildRuntime, isTileBlocked, spawnIndex } from '../../src/core/roomRuntime';
import { DEFAULT_TILESET_MARGIN, DEFAULT_TILESET_SPACING } from '../../src/core/tilemapConfig';

/** World-grid fixture (#43): rendered tiles are WORLD_TILE, while tmj may also keep TILE (16 px). */
function map(tile: number = WORLD_TILE): TmjMap {
  return {
    width: 4,
    height: 3,
    tilewidth: tile,
    tileheight: tile,
    tilesets: [
      {
        firstgid: 1,
        name: 'mansion',
        tiles: [{ id: 1, properties: [{ name: 'collides', value: true }] }],
      },
    ],
    layers: [
      {
        type: 'tilelayer',
        name: 'ground',
        width: 4,
        height: 3,
        data: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      },
      {
        type: 'tilelayer',
        name: 'walls',
        width: 4,
        height: 3,
        data: [0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      },
      {
        type: 'objectgroup',
        name: 'objects',
        objects: [
          {
            name: 'party_a',
            type: 'spawn',
            x: 2 * tile + 3,
            y: 1 * tile + 5,
            properties: [
              { name: 'tileX', value: 2 },
              { name: 'tileY', value: 1 },
            ],
          },
          {
            name: 'secret_door',
            type: 'exit',
            x: 3 * tile,
            y: 2 * tile,
            properties: [
              { name: 'untilFlag', value: 'secret_open' },
              { name: 'trigger', value: 'step' },
              { name: 'repeat', value: true },
            ],
          },
          {
            name: 'desk',
            type: 'interact',
            x: 0,
            y: 2 * tile,
          },
        ],
      },
    ],
  };
}

describe('roomRuntime', () => {
  it('reads walls/objects, untilFlag and spawns', () => {
    const runtime = buildRuntime('test_room', map());
    expect(runtime.id).toBe('test_room');
    expect(runtime.width).toBe(4);
    expect(runtime.height).toBe(3);
    expect(runtime.blocked).toHaveLength(3);
    expect(runtime.blocked[0]).toEqual([false, true, false, false]);
    expect(runtime.blocked[1]).toEqual([false, false, false, false]);

    const door = runtime.objects.find((obj) => obj.name === 'secret_door');
    expect(door).toMatchObject({
      name: 'secret_door',
      type: 'exit',
      x: 3,
      y: 2,
      trigger: 'step',
      untilFlag: 'secret_open',
      repeat: true,
    });

    const desk = runtime.objects.find((obj) => obj.name === 'desk');
    expect(desk).toMatchObject({ type: 'interact', x: 0, y: 2, trigger: 'interact', repeat: false });
    expect(desk?.untilFlag).toBeUndefined();

    expect(spawnIndex([runtime])).toEqual({ test_room: { party_a: { x: 2, y: 1 } } });
  });

  it('blocks tiles until untilFlag is set', () => {
    const runtime = buildRuntime('test_room', map());
    expect(isTileBlocked(runtime, {}, -1, 0)).toBe(true);
    expect(isTileBlocked(runtime, {}, 4, 0)).toBe(true);
    expect(isTileBlocked(runtime, {}, 0, 3)).toBe(true);
    expect(isTileBlocked(runtime, {}, 1, 0)).toBe(true);
    expect(isTileBlocked(runtime, {}, 0, 0)).toBe(false);
    expect(isTileBlocked(runtime, {}, 3, 2)).toBe(true);
    expect(isTileBlocked(runtime, { secret_open: false }, 3, 2)).toBe(true);
    expect(isTileBlocked(runtime, { secret_open: true }, 3, 2)).toBe(false);
  });

  it('derives tile coordinates from pixel positions when properties are absent', () => {
    const tmj = map();
    const layer = tmj.layers.find((entry) => entry.name === 'objects');
    const spawn = layer?.objects?.[0];
    if (spawn) delete spawn.properties;
    const runtime = buildRuntime('test_room', tmj);
    expect(spawnIndex([runtime]).test_room?.party_a).toEqual({ x: 2, y: 1 });
  });

  it('derives tile coordinates from tmj tile size rather than the TILE constant', () => {
    // Both the ×16 world grid (256 px) and the logical 16 px tmj metadata must work.
    for (const tile of [TILE, WORLD_TILE]) {
      const tmj = map(tile);
      const layer = tmj.layers.find((entry) => entry.name === 'objects');
      const spawn = layer?.objects?.[0];
      if (spawn) {
        delete spawn.properties;
        spawn.x = 2 * tile + 3;
        spawn.y = 1 * tile + 5;
      }
      const desk = layer?.objects?.[2];
      if (desk) {
        desk.x = 0;
        desk.y = 2 * tile;
      }
      const runtime = buildRuntime('test_room', tmj);
      expect(runtime.tileWidth).toBe(tile);
      expect(runtime.tileHeight).toBe(tile);
      expect(spawnIndex([runtime]).test_room?.party_a).toEqual({ x: 2, y: 1 });
      expect(runtime.objects.find((obj) => obj.name === 'desk')).toMatchObject({ x: 0, y: 2 });
    }
  });

  it('keeps tileset margin and spacing from tmj (painted gutter defaults when absent)', () => {
    const plain = buildRuntime('test_room', map());
    expect(plain.tilesetMargin).toBe(DEFAULT_TILESET_MARGIN);
    expect(plain.tilesetSpacing).toBe(DEFAULT_TILESET_SPACING);
    const tmj = map();
    const tileset = tmj.tilesets[0];
    if (!tileset) throw new Error('tileset');
    tileset.margin = 2;
    tileset.spacing = 1;
    const padded = buildRuntime('test_room', tmj);
    expect(padded.tilesetMargin).toBe(2);
    expect(padded.tilesetSpacing).toBe(1);
  });

  it('throws when the map has no tileset', () => {
    const tmj = map();
    tmj.tilesets = [];
    expect(() => buildRuntime('empty', tmj)).toThrow('tileset:empty');
  });
});
