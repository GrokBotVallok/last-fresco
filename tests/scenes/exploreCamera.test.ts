import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HERO_FRAME_H } from '../../src/bootConfig';
import type { Session } from '../../src/core/Session';
import {
  CAMERA_MARGIN_BOTTOM,
  CAMERA_MARGIN_SIDE,
  CAMERA_MARGIN_TOP,
  HUD_H,
  HUD_Y,
  MAP_H,
  MAP_W,
  SCREEN_H,
  SCREEN_W,
  TOP_BAR_H,
  WORLD_TILE,
} from '../../src/core/constants';
import { CAMERA_DEADZONE, CAMERA_LERP, cameraBounds } from '../../src/exploreLayout';
import { ExploreScene } from '../../src/scenes/ExploreScene';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

const exploreSource = readFileSync(path.resolve('src/scenes/ExploreScene.ts'), 'utf8');
const uiSource = readFileSync(path.resolve('src/scenes/UIScene.ts'), 'utf8');
const ROOM2 = { width: 12, height: 6 } as const;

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

/** Expected camera focus for a tile: x at the tile centre, y at the feet (lower edge). */
function focusAt(tileX: number, tileY: number): FocusPoint {
  return {
    x: tileX * WORLD_TILE + WORLD_TILE / 2,
    y: (tileY + 1) * WORLD_TILE,
  };
}

/** Projects a world point to screen space through the bounded camera (Phaser clamp). */
function project(point: FocusPoint): FocusPoint {
  const bounds = cameraBounds();
  const halfW = SCREEN_W / 2;
  const halfH = SCREEN_H / 2;
  const centerX = Math.min(
    Math.max(point.x, bounds.x + halfW),
    bounds.x + bounds.width - halfW,
  );
  const centerY = Math.min(
    Math.max(point.y, bounds.y + halfH),
    bounds.y + bounds.height - halfH,
  );
  return { x: point.x - centerX + halfW, y: point.y - centerY + halfH };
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
  const inactiveGroup = {
    id: 'g2',
    members: [] as string[],
    roomId: initial.roomId,
    x: 4,
    y: 4,
    dir: 0,
  };
  const session = {
    state: {
      activeGroupId: 'g1',
      groups: [group, inactiveGroup],
      floorItems: {},
      flags: {},
      heroes: [],
    },
    settings: { reduceAnimations: false },
    content: {
      manifest: { startRoom: initial.roomId },
      runtime: [
        { id: 'room1', width: MAP_W, height: MAP_H, objects: [], blocked: [] },
        { id: 'room2', width: ROOM2.width, height: ROOM2.height, objects: [], blocked: [] },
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
    setDeadzone: vi.fn(),
    startFollow: vi.fn(),
    centerOn: vi.fn(),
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
  return { scene, camera, group, inactiveGroup, emit };
}

describe('ExploreScene camera (#45, план-х16.md «Камера»)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('configures follow parameters as constants without magic literals or dead guards', () => {
    expect(CAMERA_LERP).toBe(0.15);
    expect(CAMERA_DEADZONE).toBe(64);
    expect(exploreSource).toContain('CAMERA_LERP');
    expect(exploreSource).toContain('CAMERA_DEADZONE');
    expect(exploreSource).not.toMatch(/\b0\.15\b/);
    expect(exploreSource).not.toMatch(/\b64\b/);
    expect(exploreSource).not.toMatch(/\b412\b|\b476\b|\b832\b/);
    expect(exploreSource).not.toContain('setZoom');
    expect(exploreSource).not.toContain('stopFollow');
    expect(exploreSource).not.toContain('typeof camera');
    expect(exploreSource).not.toContain('setLerp');
    expect(exploreSource).not.toContain('setRoundPixels');
    expect(exploreSource).toContain('cameraBounds');
    expect(exploreSource).toContain('groupFocusPoint');
  });

  it('extends the room map by the 412/476/832 margins on every side', () => {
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
    expect(cameraBounds(ROOM2)).toEqual({
      x: -CAMERA_MARGIN_SIDE,
      y: -CAMERA_MARGIN_TOP,
      width: ROOM2.width * WORLD_TILE + CAMERA_MARGIN_SIDE * 2,
      height: ROOM2.height * WORLD_TILE + CAMERA_MARGIN_TOP + CAMERA_MARGIN_BOTTOM,
    });
    // Acceptance window: 7.5 tiles wide and about 3 tiles between the strips.
    expect(SCREEN_W / WORLD_TILE).toBe(7.5);
    expect((SCREEN_H - TOP_BAR_H - HUD_H) / WORLD_TILE).toBeGreaterThan(3);
    expect((SCREEN_H - TOP_BAR_H - HUD_H) / WORLD_TILE).toBeLessThan(3.1);
  });

  it('keeps the hero clear of the top bar and HUD at the map edges', () => {
    const topFeet = project(focusAt(0, 0));
    expect(topFeet.y).toBe(540);
    const topHead = topFeet.y - HERO_FRAME_H;
    expect(topHead).toBe(156);
    expect(topHead).toBeGreaterThan(TOP_BAR_H);
    expect(TOP_BAR_H).toBe(120);

    const bottomFeet = project(focusAt(0, MAP_H - 1));
    expect(bottomFeet.y).toBe(604);
    expect(bottomFeet.y).toBeLessThan(HUD_Y);
    expect(HUD_Y).toBe(896);
  });

  it('sets camera bounds, deadzone and follow params in one startFollow call', () => {
    const { scene, camera } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    const bounds = cameraBounds({ width: MAP_W, height: MAP_H });
    expect(camera.setBounds).toHaveBeenCalledWith(bounds.x, bounds.y, bounds.width, bounds.height);
    expect(camera.setDeadzone).toHaveBeenCalledWith(CAMERA_DEADZONE, CAMERA_DEADZONE);
    expect(camera.startFollow).toHaveBeenCalledTimes(1);
    const target = camera.startFollow.mock.calls[0]?.[0] as FocusPoint;
    expect(camera.startFollow.mock.calls[0]?.[1]).toBe(true);
    expect(camera.startFollow.mock.calls[0]?.[2]).toBe(CAMERA_LERP);
    expect(camera.startFollow.mock.calls[0]?.[3]).toBe(CAMERA_LERP);
    expect(target).toBe((scene as unknown as { focus: FocusPoint }).focus);
    expect(target).toEqual({ x: 2 * WORLD_TILE + 128, y: 4 * WORLD_TILE });
    const center = focusAt(2, 3);
    expect(camera.centerOn).toHaveBeenCalledWith(center.x, center.y);
  });

  it('moves the focus with the active group without restarting follow on redraws', () => {
    const { scene, camera, group, emit } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    const followTarget = camera.startFollow.mock.calls[0]?.[0] as FocusPoint;
    camera.centerOn.mockClear();
    group.x = 5;
    group.y = 7;
    emit('state:changed');
    expect(followTarget).toEqual(focusAt(5, 7));
    expect(camera.startFollow).toHaveBeenCalledTimes(1);
    expect(camera.centerOn).not.toHaveBeenCalled();
  });

  it('does not move the focus when only an inactive group moves', () => {
    const { scene, camera, group, inactiveGroup, emit } = attachExplore({
      roomId: 'room1',
      x: 2,
      y: 3,
    });
    scene.create();
    const followTarget = camera.startFollow.mock.calls[0]?.[0] as FocusPoint;
    camera.centerOn.mockClear();
    inactiveGroup.x = 9;
    inactiveGroup.y = 1;
    emit('state:changed');
    expect(followTarget).toEqual(focusAt(group.x, group.y));
    expect(camera.centerOn).not.toHaveBeenCalled();
  });

  it('snaps the camera and updates bounds for the loaded room on room change', () => {
    const { scene, camera, group, emit } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    camera.centerOn.mockClear();
    camera.setBounds.mockClear();
    group.roomId = 'room2';
    group.x = 1;
    group.y = 1;
    emit('explore:room', { roomId: 'room2' });
    const point = focusAt(1, 1);
    expect(camera.centerOn).toHaveBeenLastCalledWith(point.x, point.y);
    const bounds = cameraBounds(ROOM2);
    expect(camera.setBounds).toHaveBeenLastCalledWith(bounds.x, bounds.y, bounds.width, bounds.height);
    expect(camera.startFollow).toHaveBeenCalledTimes(1);
  });

  it('shutdown and destroy handlers survive a cleared main camera', () => {
    const { scene, emit } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    const host = scene as unknown as { cameras: { main?: unknown } };
    host.cameras.main = undefined;
    expect(() => emit('scene:shutdown')).not.toThrow();
    host.cameras.main = undefined;
    expect(() => emit('scene:destroy')).not.toThrow();
  });

  it('leaves the UI camera stationary', () => {
    expect(uiSource).toContain('this.cameras.main.transparent = true');
    expect(uiSource).not.toContain('startFollow');
    expect(uiSource).not.toContain('setBounds');
  });
});
