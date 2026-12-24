import { describe, expect, it } from 'vitest';
import { HERO_FRAME_H } from '../../src/bootConfig';
import {
  CAMERA_ZOOM_BASE,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_STEP,
  HUD_H,
  SCREEN_H,
  SCREEN_SCALE,
  SCREEN_W,
  TOP_BAR_H,
  WORLD_SCALE,
  WORLD_TILE,
} from '../../src/core/constants';
import {
  BLOOD_DECAL_SIZE,
  CORPSE_H,
  CORPSE_W,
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
  bloodDecalPosition,
  cameraVerticalOffset,
  cameraVisibleWorld,
  clampCameraZoom,
  corpsePosition,
  floorItemPosition,
  heroNamePosition,
  heroPosition,
  markerRect,
  nextCameraZoom,
} from '../../src/exploreLayout';

describe('ExploreScene world ×16 layout (#44)', () => {
  it('derives world offsets, hero name and marker sizes from WORLD_TILE / WORLD_SCALE', () => {
    expect(TILE_CENTER_X).toBe(WORLD_TILE / 2);
    expect(TILE_FLOOR_Y).toBe(WORLD_TILE);
    expect(FLOOR_ITEM_STEP_X).toBe(5 * WORLD_SCALE);
    expect(FLOOR_ITEM_OFFSET_Y).toBe(10 * WORLD_SCALE);
    expect(FLOOR_ITEM_SIZE).toBe(WORLD_TILE);
    expect(GROUP_OFFSETS_X).toEqual([0, 8 * WORLD_SCALE, -8 * WORLD_SCALE]);
    expect(GROUP_OFFSETS_Y).toEqual([0, 2 * WORLD_SCALE, 3 * WORLD_SCALE]);
    expect(INACTIVE_GROUP_SHIFT_X).toBe(3 * WORLD_SCALE);
    expect(HERO_NAME_OFFSET_Y).toBe(26 * WORLD_SCALE);
    expect(HERO_NAME_FONT_SIZE).toBe(10 * SCREEN_SCALE);
    expect(MARKER_SIZE).toBe(8 * WORLD_SCALE);
    expect(MARKER_SIZE).toBe(128);
    expect(MARKER_OFFSET_X).toBe((WORLD_TILE - MARKER_SIZE) / 2);
    expect(MARKER_OFFSET_Y).toBe((WORLD_TILE - MARKER_SIZE) / 2);
    expect(MARKER_OFFSET_X).toBe(64);
    expect(MARKER_OFFSET_Y).toBe(64);
    expect(EXPLORE_DEPTH.tileStep).toBe(10);
    expect(EXPLORE_DEPTH.floorItemOffset).toBe(2);
    expect(EXPLORE_DEPTH.heroOffset).toBe(5);
    expect(EXPLORE_DEPTH.activeGroupBonus).toBe(3);
  });

  it('places floor items on the tile centre and stacks up to three per tile', () => {
    const first = floorItemPosition(2, 3, 0);
    expect(first).toEqual({ x: 2 * WORLD_TILE + TILE_CENTER_X, y: 3 * WORLD_TILE + FLOOR_ITEM_OFFSET_Y });
    const wrapped = floorItemPosition(2, 3, FLOOR_ITEM_COLUMNS);
    expect(wrapped.x).toBe(first.x);
    const second = floorItemPosition(2, 3, 1);
    expect(second.x).toBe(first.x + FLOOR_ITEM_STEP_X);
    expect(second.y).toBe(first.y);
  });

  it('stands heroes with feet on the lower edge of their tile in group formation', () => {
    const tileX = 2;
    const tileY = 3;
    const a = heroPosition(tileX, tileY, 0, true);
    const b = heroPosition(tileX, tileY, 1, true);
    const c = heroPosition(tileX, tileY, 2, true);
    expect(a).toEqual({ x: tileX * WORLD_TILE + TILE_CENTER_X, y: tileY * WORLD_TILE + TILE_FLOOR_Y });
    expect(a.x + b.x + c.x).toBe(3 * a.x);
    expect(b.y - a.y).toBe(GROUP_OFFSETS_Y[1]);
    expect(c.y - a.y).toBe(GROUP_OFFSETS_Y[2]);
    expect(heroPosition(tileX, tileY, 0, false).x - a.x).toBe(INACTIVE_GROUP_SHIFT_X);
    expect(heroPosition(tileX, tileY, 0, false).y).toBe(a.y);

    expect(heroNamePosition(a.x, a.y)).toEqual({ x: a.x, y: a.y - HERO_NAME_OFFSET_Y });
    expect(markerRect(2, 3)).toEqual({
      x: 2 * WORLD_TILE + MARKER_OFFSET_X,
      y: 3 * WORLD_TILE + MARKER_OFFSET_Y,
      width: MARKER_SIZE,
      height: MARKER_SIZE,
    });
    expect(markerRect(2, 3)).toEqual({ x: 576, y: 832, width: 128, height: 128 });
  });

  it('sizes blood decals 256×256 and corpses 384×256 and anchors both on the tile floor line (#32)', () => {
    expect(BLOOD_DECAL_SIZE).toBe(16 * WORLD_SCALE);
    expect(BLOOD_DECAL_SIZE).toBe(256);
    expect(CORPSE_W).toBe(24 * WORLD_SCALE);
    expect(CORPSE_H).toBe(16 * WORLD_SCALE);
    expect(CORPSE_W).toBe(384);
    expect(CORPSE_H).toBe(256);
    expect(EXPLORE_DEPTH.decalOffset).toBeLessThan(EXPLORE_DEPTH.corpseOffset);
    expect(EXPLORE_DEPTH.corpseOffset).toBeLessThan(EXPLORE_DEPTH.floorItemOffset);

    const decal = bloodDecalPosition(2, 3);
    expect(decal).toEqual({ x: 2 * WORLD_TILE + TILE_CENTER_X, y: 3 * WORLD_TILE + TILE_FLOOR_Y });
    const first = corpsePosition(2, 3, 0);
    expect(first).toEqual(decal);
    const second = corpsePosition(2, 3, 1);
    expect(second.x - first.x).toBe(GROUP_OFFSETS_X[1]);
    expect(second.y - first.y).toBe(GROUP_OFFSETS_Y[1]);
    const third = corpsePosition(2, 3, 2);
    expect(third.x - first.x).toBe(GROUP_OFFSETS_X[2]);
    expect(third.y - first.y).toBe(GROUP_OFFSETS_Y[2]);
    expect(corpsePosition(2, 3, 9)).toEqual(first);
  });

  it('stretches flash/fade overlays across the full canvas', () => {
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
});

describe('ExploreScene camera zoom (#79, PLAN-NEXT §3.5)', () => {
  it('clamps zoom into [CAMERA_ZOOM_BASE, CAMERA_ZOOM_MAX] with a safe fallback', () => {
    expect(clampCameraZoom(CAMERA_ZOOM_BASE)).toBe(CAMERA_ZOOM_BASE);
    expect(clampCameraZoom(CAMERA_ZOOM_MAX)).toBe(CAMERA_ZOOM_MAX);
    expect(clampCameraZoom(1)).toBe(1);
    expect(clampCameraZoom(0.1)).toBe(CAMERA_ZOOM_BASE);
    expect(clampCameraZoom(-3)).toBe(CAMERA_ZOOM_BASE);
    expect(clampCameraZoom(5)).toBe(CAMERA_ZOOM_MAX);
    expect(clampCameraZoom(Number.NaN)).toBe(CAMERA_ZOOM_BASE);
    expect(clampCameraZoom(Number.POSITIVE_INFINITY)).toBe(CAMERA_ZOOM_BASE);
    expect(clampCameraZoom('0.8' as unknown as number)).toBe(CAMERA_ZOOM_BASE);
  });

  it('steps by CAMERA_ZOOM_STEP on the wheel sign and clamps at both ends', () => {
    expect(nextCameraZoom(CAMERA_ZOOM_BASE, -100)).toBe(0.7);
    expect(nextCameraZoom(0.7, -1)).toBe(0.8);
    expect(nextCameraZoom(0.8, 1)).toBe(0.7);
    expect(nextCameraZoom(CAMERA_ZOOM_BASE, 100)).toBe(CAMERA_ZOOM_BASE);
    expect(nextCameraZoom(CAMERA_ZOOM_MAX, -100)).toBe(CAMERA_ZOOM_MAX);
    expect(nextCameraZoom(0.7, 0)).toBe(0.7);
    expect(nextCameraZoom(0.7, Number.NaN)).toBe(0.7);
    expect(nextCameraZoom(0.7, undefined as unknown as number)).toBe(0.7);

    let zoom: number = CAMERA_ZOOM_BASE;
    const steps = Math.round((CAMERA_ZOOM_MAX - CAMERA_ZOOM_BASE) / CAMERA_ZOOM_STEP);
    expect(steps).toBe(14);
    for (let i = 0; i < steps; i += 1) zoom = nextCameraZoom(zoom, -1);
    expect(zoom).toBe(CAMERA_ZOOM_MAX);
    for (let i = 0; i < steps; i += 1) zoom = nextCameraZoom(zoom, 1);
    expect(zoom).toBe(CAMERA_ZOOM_BASE);
  });

  it('keeps the hero feet at max(screen centre, top bar + hero height × zoom)', () => {
    const atBase = cameraVerticalOffset(CAMERA_ZOOM_BASE, HERO_FRAME_H);
    expect(atBase).toBe(0);
    expect(cameraVerticalOffset(1, HERO_FRAME_H)).toBe(0);
    expect(cameraVerticalOffset(1.09, HERO_FRAME_H)).toBe(0);
    expect(cameraVerticalOffset(1.1, HERO_FRAME_H)).toBeGreaterThan(0);

    const atMax = cameraVerticalOffset(CAMERA_ZOOM_MAX, HERO_FRAME_H);
    expect(atMax).toBe(174);
    // Screen mapping: feet = SCREEN_H / 2 + offset × zoom; head = feet − heroFrameH × zoom.
    const feet = SCREEN_H / 2 + atMax * CAMERA_ZOOM_MAX;
    const head = feet - HERO_FRAME_H * CAMERA_ZOOM_MAX;
    expect(feet).toBe(888);
    expect(feet).toBeLessThanOrEqual(SCREEN_H - HUD_H);
    expect(head).toBe(TOP_BAR_H);
    expect(cameraVerticalOffset(Number.NaN, HERO_FRAME_H)).toBe(0);
    expect(cameraVerticalOffset(2, 0)).toBe(0);
  });

  it('reports the visible world area at a zoom', () => {
    const base = cameraVisibleWorld(CAMERA_ZOOM_BASE);
    expect(base.width).toBe(3200);
    expect(base.width / WORLD_TILE).toBe(12.5);
    expect(base.height).toBeCloseTo((SCREEN_H - TOP_BAR_H - HUD_H) / CAMERA_ZOOM_BASE, 10);
    expect(base.height).toBeCloseTo(1293.3333333333333, 6);
    expect(base.height / WORLD_TILE).toBeGreaterThan(5);
    expect(base.height / WORLD_TILE).toBeLessThan(5.1);

    const max = cameraVisibleWorld(CAMERA_ZOOM_MAX);
    expect(max.width).toBe(SCREEN_W / CAMERA_ZOOM_MAX);
    expect(max.height).toBe((SCREEN_H - TOP_BAR_H - HUD_H) / CAMERA_ZOOM_MAX);
    expect(cameraVisibleWorld(0.1)).toEqual(base);
    expect(cameraVisibleWorld(10)).toEqual(max);
  });
});
