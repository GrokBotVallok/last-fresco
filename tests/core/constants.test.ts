import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as constants from '../../src/core/constants';

describe('core/constants prototype geometry', () => {
  it('uses 30x14 maps with logical 16px tiles, 256px world tiles and no map offset', () => {
    expect(constants.TILE).toBe(16);
    expect(constants.WORLD_SCALE).toBe(16);
    expect(constants.WORLD_TILE).toBe(256);
    expect(constants.WORLD_TILE).toBe(constants.TILE * constants.WORLD_SCALE);
    expect(constants.MAP_W).toBe(30);
    expect(constants.MAP_H).toBe(14);
    expect(constants.MAP_OX).toBe(0);
    expect(constants.MAP_OY).toBe(0);
  });

  it('keeps the legacy MAP_OX offset out of ExploreScene', () => {
    const source = readFileSync(path.resolve('src/scenes/ExploreScene.ts'), 'utf8');
    expect(source).not.toMatch(/MAP_OX|MAP_OY/);
  });

  it('ships no legacy 24x16 map files', () => {
    const files = readdirSync(path.resolve('public/maps'));
    for (const legacy of ['hall', 'corridor', 'gallery', 'study', 'atelier']) {
      expect(files).not.toContain(`${legacy}.tmj`);
    }
  });
});
