import { describe, expect, it } from 'vitest';
import { TILE } from '../../src/core/constants';
import type { TmjMap } from '../../src/core/schemas';
import { buildRuntime, isTileBlocked, spawnIndex } from '../../src/core/roomRuntime';

function map(): TmjMap {
  return {
    width: 4,
    height: 3,
    tilewidth: TILE,
    tileheight: TILE,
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
            x: 2 * TILE + 3,
            y: 1 * TILE + 5,
            properties: [
              { name: 'tileX', value: 2 },
              { name: 'tileY', value: 1 },
            ],
          },
          {
            name: 'secret_door',
            type: 'exit',
            x: 3 * TILE,
            y: 2 * TILE,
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
            y: 2 * TILE,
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

  it('throws when the map has no tileset', () => {
    const tmj = map();
    tmj.tilesets = [];
    expect(() => buildRuntime('empty', tmj)).toThrow('tileset:empty');
  });
});
