import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../src/core/Session';
import {
  CAMERA_MARGIN_BOTTOM,
  CAMERA_MARGIN_SIDE,
  CAMERA_MARGIN_TOP,
  HUD_H,
  MAP_H,
  MAP_W,
  SCREEN_H,
  SCREEN_W,
  TOP_BAR_H,
  WORLD_TILE,
} from '../../src/core/constants';
import {
  CAMERA_DEADZONE,
  CAMERA_LERP,
  cameraBounds,
  groupFocusPoint,
  heroPosition,
} from '../../src/exploreLayout';
import { ExploreScene } from '../../src/scenes/ExploreScene';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

const exploreSource = readFileSync(path.resolve('src/scenes/ExploreScene.ts'), 'utf8');
const uiSource = readFileSync(path.resolve('src/scenes/UIScene.ts'), 'utf8');

interface Chainable {
  setOrigin: () => Chainable;
  setDepth: () => Chainable;
  setAlpha: () => Chainable;
  setDisplaySize: () => Chainable;
  setInteractive: () => Chainable;
  on: () => Chainable;
  destroy: () => void;
  fillStyle: () => void;
  fillRect: () => void;
}

function chain(): Chainable {
  const node: Chainable = {
    setOrigin: () => node,
    setDepth: () => node,
    setAlpha: () => node,
    setDisplaySize: () => node,
    setInteractive: () => node,
    on: () => node,
    destroy: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
  };
  return node;
}

interface FocusPoint {
  x: number;
  y: number;
}

function attachExplore(initial: { roomId: string; x: number; y: number }) {
  const listeners = new Map<string, Set<(payload?: unknown) => void>>();
  const group = {
    id: 'g1',
    members: [] as string[],
    roomId: initial.roomId,
    x: initial.x,
    y: initial.y,
    dir: 0,
  };
  const session = {
    state: {
      activeGroupId: 'g1',
      groups: [group],
      floorItems: {},
      flags: {},
      heroes: [],
    },
    settings: { reduceAnimations: false },
    content: {
      manifest: { startRoom: initial.roomId },
      runtime: [
        { id: 'room1', width: MAP_W, height: MAP_H, objects: [], blocked: [] },
        { id: 'room2', width: MAP_W, height: MAP_H, objects: [], blocked: [] },
      ],
      rooms: [
        { id: 'room1', exits: [], interactables: [] },
        { id: 'room2', exits: [], interactables: [] },
      ],
      items: [],
      heroes: [],
    },
    bus: {
      on: (event: string, fn: (payload?: unknown) => void) => {
        const set = listeners.get(event) ?? new Set();
        set.add(fn);
        listeners.set(event, set);
        return () => set.delete(fn);
      },
    },
    bootRoom: () => Promise.resolve(),
  };
  const emit = (event: string, payload?: unknown) => {
    for (const fn of listeners.get(event) ?? []) fn(payload);
  };
  const camera = {
    setBackgroundColor: vi.fn(),
    fadeIn: vi.fn(),
    setBounds: vi.fn(),
    setRoundPixels: vi.fn(),
    setDeadzone: vi.fn(),
    setLerp: vi.fn(),
    startFollow: vi.fn(),
    centerOn: vi.fn(),
    stopFollow: vi.fn(),
  };
  const host = {
    cameras: { main: camera },
    registry: {
      get: (key: string) => (key === 'session' ? (session as unknown as Session) : undefined),
    },
    events: {
      on: (event: string, fn: (payload?: unknown) => void) => {
        const set = listeners.get(`scene:${event}`) ?? new Set();
        set.add(fn);
        listeners.set(`scene:${event}`, set);
      },
      off: (event: string, fn: (payload?: unknown) => void) => {
        listeners.get(`scene:${event}`)?.delete(fn);
      },
      once: (event: string, fn: (payload?: unknown) => void) => {
        const wrapped = (payload?: unknown) => {
          listeners.get(`scene:${event}`)?.delete(wrapped);
          fn(payload);
        };
        const set = listeners.get(`scene:${event}`) ?? new Set();
        set.add(wrapped);
        listeners.set(`scene:${event}`, set);
      },
    },
    scene: {
      isActive: () => true,
      launch: () => undefined,
      bringToTop: () => undefined,
    },
    cache: { tilemap: { exists: () => false } },
    time: { delayedCall: () => undefined },
    add: {
      graphics: chain,
      image: chain,
      text: chain,
      zone: chain,
      rectangle: chain,
    },
  };
  const scene = new ExploreScene();
  Object.assign(scene as unknown as Record<string, unknown>, host);
  return { scene, camera, group, emit };
}

describe('ExploreScene camera (#45, план-х16.md «Камера»)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('configures follow parameters as constants without magic literals', () => {
    expect(CAMERA_LERP).toBe(0.15);
    expect(CAMERA_DEADZONE).toBe(64);
    expect(exploreSource).toContain('CAMERA_LERP');
    expect(exploreSource).toContain('CAMERA_DEADZONE');
    expect(exploreSource).not.toMatch(/\b0\.15\b/);
    expect(exploreSource).not.toMatch(/\b64\b/);
    expect(exploreSource).not.toMatch(/\b412\b|\b476\b|\b832\b/);
    expect(exploreSource).not.toContain('setZoom');
    expect(exploreSource).toContain('cameraBounds');
    expect(exploreSource).toContain('groupFocusPoint');
  });

  it('extends the map by the 412/476/832 margins on every side', () => {
    const mapW = MAP_W * WORLD_TILE;
    const mapH = MAP_H * WORLD_TILE;
    expect(mapW).toBe(7680);
    expect(mapH).toBe(3584);
    expect(cameraBounds()).toEqual({
      x: -CAMERA_MARGIN_SIDE,
      y: -CAMERA_MARGIN_TOP,
      width: mapW + CAMERA_MARGIN_SIDE * 2,
      height: mapH + CAMERA_MARGIN_TOP + CAMERA_MARGIN_BOTTOM,
    });
    expect(cameraBounds()).toEqual({ x: -832, y: -412, width: 9344, height: 4472 });
    // Acceptance window: 7.5 tiles wide and about 3 tiles between the strips.
    expect(SCREEN_W / WORLD_TILE).toBe(7.5);
    expect((SCREEN_H - TOP_BAR_H - HUD_H) / WORLD_TILE).toBeGreaterThan(3);
    expect((SCREEN_H - TOP_BAR_H - HUD_H) / WORLD_TILE).toBeLessThan(3.1);
  });

  it('follows the active group tile point in world coordinates', () => {
    for (const [tileX, tileY] of [
      [0, 0],
      [2, 3],
      [MAP_W - 1, MAP_H - 1],
    ] as const) {
      expect(groupFocusPoint(tileX, tileY)).toEqual(heroPosition(tileX, tileY, 0, true));
      expect(groupFocusPoint(tileX, tileY)).toEqual({
        x: tileX * WORLD_TILE + WORLD_TILE / 2,
        y: (tileY + 1) * WORLD_TILE,
      });
    }
  });

  it('sets camera bounds, deadzone, lerp, round pixels and follows a stable point', () => {
    const { scene, camera, group } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    const bounds = cameraBounds();
    expect(camera.setBounds).toHaveBeenCalledWith(bounds.x, bounds.y, bounds.width, bounds.height);
    expect(camera.setRoundPixels).toHaveBeenCalledWith(true);
    expect(camera.setDeadzone).toHaveBeenCalledWith(CAMERA_DEADZONE, CAMERA_DEADZONE);
    expect(camera.setLerp).toHaveBeenCalledWith(CAMERA_LERP, CAMERA_LERP);
    expect(camera.startFollow).toHaveBeenCalledTimes(1);
    const target = camera.startFollow.mock.calls[0]?.[0] as FocusPoint;
    expect(camera.startFollow.mock.calls[0]?.[1]).toBe(true);
    expect(camera.startFollow.mock.calls[0]?.[2]).toBe(CAMERA_LERP);
    expect(camera.startFollow.mock.calls[0]?.[3]).toBe(CAMERA_LERP);
    expect(target).toBe((scene as unknown as { focus: FocusPoint }).focus);
    expect(target).toEqual(groupFocusPoint(group.x, group.y));
    expect(camera.centerOn).toHaveBeenCalledWith(groupFocusPoint(group.x, group.y).x, groupFocusPoint(group.x, group.y).y);
  });

  it('moves the focus with the active group without restarting follow on redraws', () => {
    const { scene, camera, group, emit } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    const followTarget = camera.startFollow.mock.calls[0]?.[0] as FocusPoint;
    camera.centerOn.mockClear();
    group.x = 5;
    group.y = 7;
    emit('state:changed');
    expect(followTarget).toEqual(groupFocusPoint(5, 7));
    expect(camera.startFollow).toHaveBeenCalledTimes(1);
    expect(camera.centerOn).not.toHaveBeenCalled();
  });

  it('snaps the camera to the new entry point on room change', () => {
    const { scene, camera, group, emit } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    camera.centerOn.mockClear();
    group.roomId = 'room2';
    group.x = 1;
    group.y = 1;
    emit('explore:room', { roomId: 'room2' });
    const point = groupFocusPoint(1, 1);
    expect(camera.centerOn).toHaveBeenLastCalledWith(point.x, point.y);
  });

  it('leaves the UI camera stationary', () => {
    expect(uiSource).toContain('this.cameras.main.transparent = true');
    expect(uiSource).not.toContain('startFollow');
    expect(uiSource).not.toContain('setBounds');
  });
});
