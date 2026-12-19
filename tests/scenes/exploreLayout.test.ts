import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCREEN_H, SCREEN_SCALE, SCREEN_W, WORLD_SCALE, WORLD_TILE } from '../../src/core/constants';
import {
  EXPLORE_DEPTH,
  FLOOR_ITEM_COLUMNS,
  FLOOR_ITEM_OFFSET_Y,
  FLOOR_ITEM_SIZE,
  FLOOR_ITEM_STEP_X,
  FX_OVERLAY,
  GROUP_OFFSETS_X,
  GROUP_OFFSETS_Y,
  HERO_NAME_FONT_SIZE,
  HERO_NAME_OFFSET_Y,
  INACTIVE_GROUP_SHIFT_X,
  MARKER_OFFSET_X,
  MARKER_OFFSET_Y,
  MARKER_SIZE,
  ROOM_FADE_MS,
  TILE_CENTER_X,
  TILE_FLOOR_Y,
  floorItemPosition,
  heroNamePosition,
  heroPosition,
  markerRect,
} from '../../src/exploreLayout';

const source = readFileSync(path.resolve('src/scenes/ExploreScene.ts'), 'utf8');

describe('ExploreScene world ×16 layout (#44)', () => {
  it('derives world offsets and marker sizes from WORLD_TILE / WORLD_SCALE', () => {
    expect(WORLD_SCALE).toBe(16);
    expect(WORLD_TILE).toBe(256);
    expect(TILE_CENTER_X).toBe(128);
    expect(TILE_FLOOR_Y).toBe(256);
    expect(FLOOR_ITEM_STEP_X).toBe(5 * WORLD_SCALE);
    expect(FLOOR_ITEM_OFFSET_Y).toBe(10 * WORLD_SCALE);
    expect(FLOOR_ITEM_SIZE).toBe(WORLD_TILE);
    expect(GROUP_OFFSETS_X).toEqual([0, 128, -128]);
    expect(GROUP_OFFSETS_Y).toEqual([0, 32, 48]);
    expect(INACTIVE_GROUP_SHIFT_X).toBe(3 * WORLD_SCALE);
    expect(INACTIVE_GROUP_SHIFT_X).toBe(48);
  });

  it('scales the hero name offset ×16 and the font ×4', () => {
    expect(HERO_NAME_OFFSET_Y).toBe(26 * WORLD_SCALE);
    expect(HERO_NAME_OFFSET_Y).toBe(416);
    expect(HERO_NAME_FONT_SIZE).toBe(10 * SCREEN_SCALE);
    expect(HERO_NAME_FONT_SIZE).toBe(40);
    expect(SCREEN_SCALE).toBe(4);
  });

  it('scales markers ×16 and keeps depth keyed by tile y', () => {
    expect(MARKER_OFFSET_X).toBe(6 * WORLD_SCALE);
    expect(MARKER_OFFSET_Y).toBe(12 * WORLD_SCALE);
    expect(MARKER_SIZE).toBe(4 * WORLD_SCALE);
    expect(EXPLORE_DEPTH.tileStep).toBe(10);
    expect(EXPLORE_DEPTH.floorItemOffset).toBe(2);
    expect(EXPLORE_DEPTH.heroOffset).toBe(5);
    expect(EXPLORE_DEPTH.activeGroupBonus).toBe(3);
  });

  it('places floor items on the tile centre and stacks up to three per tile', () => {
    const first = floorItemPosition(2, 3, 0);
    expect(first).toEqual({ x: 2 * WORLD_TILE + 128, y: 3 * WORLD_TILE + 160 });
    const wrapped = floorItemPosition(2, 3, FLOOR_ITEM_COLUMNS);
    expect(wrapped.x).toBe(first.x);
    const second = floorItemPosition(2, 3, 1);
    expect(second.x).toBe(first.x + 80);
    expect(second.y).toBe(first.y);
  });

  it('stands heroes with feet on the lower edge of their tile in group formation', () => {
    const tileX = 2;
    const tileY = 3;
    const a = heroPosition(tileX, tileY, 0, true);
    const b = heroPosition(tileX, tileY, 1, true);
    const c = heroPosition(tileX, tileY, 2, true);
    expect(a).toEqual({ x: tileX * WORLD_TILE + 128, y: tileY * WORLD_TILE + 256 });
    expect(a.x + b.x + c.x).toBe(3 * a.x);
    expect(b.y - a.y).toBe(32);
    expect(c.y - a.y).toBe(48);
    expect(heroPosition(tileX, tileY, 0, false).x - a.x).toBe(48);
    expect(heroPosition(tileX, tileY, 0, false).y).toBe(a.y);
  });

  it('places the hero name 416 px above the feet and markers on their tiles', () => {
    const feet = heroPosition(2, 3, 0, true);
    expect(heroNamePosition(feet.x, feet.y)).toEqual({ x: feet.x, y: feet.y - 416 });
    expect(markerRect(2, 3)).toEqual({
      x: 2 * WORLD_TILE + 96,
      y: 3 * WORLD_TILE + 192,
      width: 64,
      height: 64,
    });
  });

  it('stretches flash/fade overlays across the full 1920×1080 canvas', () => {
    expect(FX_OVERLAY).toEqual({
      x: SCREEN_W / 2,
      y: SCREEN_H / 2,
      width: SCREEN_W,
      height: SCREEN_H,
      depth: EXPLORE_DEPTH.overlay,
    });
    expect(FX_OVERLAY.width).toBe(1920);
    expect(FX_OVERLAY.height).toBe(1080);
    expect(ROOM_FADE_MS).toBe(250);
  });

  it('ExploreScene uses the layout helpers and keeps the legacy literals out', () => {
    expect(source).toContain('floorItemPosition');
    expect(source).toContain('heroPosition');
    expect(source).toContain('heroNamePosition');
    expect(source).toContain('markerRect');
    expect(source).toContain('FX_OVERLAY');
    expect(source).toContain('FLOOR_ITEM_SIZE');
    expect(source).toContain('HERO_NAME_FONT_SIZE');
    expect(source).not.toMatch(/\bTILE\b/);
    expect(source).not.toMatch(/\b48\b/);
    expect(source).not.toMatch(/\b256\b/);
    expect(source).not.toMatch(/\b416\b/);
    expect(source).not.toContain('setScale');
    expect(source).not.toContain('[0, 8, -8]');
    expect(source).not.toContain('[0, 2, 3]');
  });
});
