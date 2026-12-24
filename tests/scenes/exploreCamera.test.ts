import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HERO_FRAME_H } from '../../src/bootConfig';
import type { Session } from '../../src/core/Session';
import {
  CAMERA_MARGIN_BOTTOM,
  CAMERA_MARGIN_SIDE,
  CAMERA_MARGIN_TOP,
  CAMERA_ZOOM_BASE,
  CAMERA_ZOOM_LERP,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_STEP,
  HUD_Y,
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
  cameraVerticalOffset,
  cameraVisibleWorld,
} from '../../src/exploreLayout';
import { ExploreScene } from '../../src/scenes/ExploreScene';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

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

/**
 * Projects a world point to screen space through the bounded camera
 * (Phaser clamp in world px, zoom scales around the camera midpoint).
 */
function project(
  point: FocusPoint,
  zoom: number = CAMERA_ZOOM_BASE,
  offsetY: number = cameraVerticalOffset(zoom, HERO_FRAME_H),
): FocusPoint {
  const bounds = cameraBounds();
  const viewW = SCREEN_W / zoom;
  const viewH = SCREEN_H / zoom;
  const centerX = Math.min(
    Math.max(point.x, bounds.x + viewW / 2),
    bounds.x + bounds.width - viewW / 2,
  );
  const centerY = Math.min(
    Math.max(point.y - offsetY, bounds.y + viewH / 2),
    bounds.y + bounds.height - viewH / 2,
  );
  return {
    x: (point.x - centerX) * zoom + SCREEN_W / 2,
    y: (point.y - centerY) * zoom + SCREEN_H / 2,
  };
}

function attachExplore(initial: { roomId: string; x: number; y: number; mode?: string }) {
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
    mode: initial.mode ?? 'explore',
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
    setZoom: vi.fn(),
    setFollowOffset: vi.fn(),
  };
  const inputListeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const input = {
    on: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
      const set = inputListeners.get(event) ?? new Set();
      set.add(fn);
      inputListeners.set(event, set);
    }),
    off: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
      inputListeners.get(event)?.delete(fn);
    }),
  };
  const emitWheel = (deltaY: number) => {
    const event = { preventDefault: vi.fn() };
    for (const fn of [...(inputListeners.get('wheel') ?? [])]) fn({ event }, [], 0, deltaY, 0);
    return event;
  };
  const host = {
    cameras: { main: camera },
    input,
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
  return { scene, camera, session, input, group, inactiveGroup, emit, emitWheel };
}

describe('ExploreScene camera (#45, план-х16.md «Камера»)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('extends the room map by the camera margins on every side', () => {
    expect(CAMERA_LERP).toBe(0.15);
    expect(CAMERA_DEADZONE).toBe(64);
    const mapW = MAP_W * WORLD_TILE;
    const mapH = MAP_H * WORLD_TILE;
    expect(cameraBounds()).toEqual({
      x: -CAMERA_MARGIN_SIDE,
      y: -CAMERA_MARGIN_TOP,
      width: mapW + CAMERA_MARGIN_SIDE * 2,
      height: mapH + CAMERA_MARGIN_TOP + CAMERA_MARGIN_BOTTOM,
    });
    expect(cameraBounds(ROOM2)).toEqual({
      x: -CAMERA_MARGIN_SIDE,
      y: -CAMERA_MARGIN_TOP,
      width: ROOM2.width * WORLD_TILE + CAMERA_MARGIN_SIDE * 2,
      height: ROOM2.height * WORLD_TILE + CAMERA_MARGIN_TOP + CAMERA_MARGIN_BOTTOM,
    });
    // Base zoom pulls the camera back: ~12.5 × 5.05 tiles instead of ~7.5 × 3.
    const visible = cameraVisibleWorld(CAMERA_ZOOM_BASE);
    expect(visible.width / WORLD_TILE).toBe(12.5);
    expect(visible.height / WORLD_TILE).toBeGreaterThan(5);
    expect(visible.height / WORLD_TILE).toBeLessThan(5.1);
  });

  it('keeps the hero clear of the top bar and HUD at the map edges across the whole zoom range', () => {
    const steps = Math.round((CAMERA_ZOOM_MAX - CAMERA_ZOOM_BASE) / CAMERA_ZOOM_STEP);
    const eps = 1e-6;
    for (let i = 0; i <= steps; i += 1) {
      const zoom = Number((CAMERA_ZOOM_BASE + i * CAMERA_ZOOM_STEP).toFixed(2));
      const topFeet = project(focusAt(0, 0), zoom);
      const topHead = topFeet.y - HERO_FRAME_H * zoom;
      expect(topHead).toBeGreaterThan(TOP_BAR_H - eps);
      expect(topFeet.y).toBeLessThan(HUD_Y + eps);

      const bottomFeet = project(focusAt(0, MAP_H - 1), zoom);
      const bottomHead = bottomFeet.y - HERO_FRAME_H * zoom;
      expect(bottomFeet.y).toBeLessThan(HUD_Y + eps);
      expect(bottomHead).toBeGreaterThan(TOP_BAR_H - eps);
    }

    // At max zoom the vertical follow offset holds the hero inside 120..896 px.
    const atMax = project(focusAt(0, 0), CAMERA_ZOOM_MAX);
    expect(atMax.y).toBeCloseTo(888, 6);
    expect(atMax.y - HERO_FRAME_H * CAMERA_ZOOM_MAX).toBeCloseTo(TOP_BAR_H, 6);
    expect(atMax.y).toBeLessThanOrEqual(HUD_Y);
  });

  it('sets camera bounds, base zoom, follow offset, deadzone and follow params on create', () => {
    const { scene, camera } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    scene.create();
    const bounds = cameraBounds({ width: MAP_W, height: MAP_H });
    expect(camera.setBounds).toHaveBeenCalledWith(bounds.x, bounds.y, bounds.width, bounds.height);
    expect(camera.setZoom).toHaveBeenCalledWith(CAMERA_ZOOM_BASE);
    expect(camera.setFollowOffset).toHaveBeenCalledWith(0, cameraVerticalOffset(CAMERA_ZOOM_BASE, HERO_FRAME_H));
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

  it('subscribes to wheel only in explore mode and removes the listener on shutdown', () => {
    const active = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    active.scene.create();
    expect(active.input.on).toHaveBeenCalledWith('wheel', expect.any(Function));
    active.emit('scene:shutdown');
    expect(active.input.off).toHaveBeenCalledWith('wheel', expect.any(Function));

    const battle = attachExplore({ roomId: 'room1', x: 2, y: 3, mode: 'battle' });
    battle.scene.create();
    expect(battle.input.on).not.toHaveBeenCalled();
    battle.scene.update();
    expect(battle.camera.setZoom).toHaveBeenCalledTimes(1);
    battle.emit('scene:shutdown');
    expect(battle.input.off).not.toHaveBeenCalled();
  });

  it('steps the wheel target with CAMERA_ZOOM_STEP, clamps and prevents page scroll', () => {
    const { scene, camera, session, emitWheel } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    session.settings.reduceAnimations = true;
    scene.create();
    const view = scene as unknown as { zoom: number; targetZoom: number };
    camera.setZoom.mockClear();
    camera.setFollowOffset.mockClear();

    const event = emitWheel(-100);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(view.targetZoom).toBe(0.7);
    scene.update();
    expect(view.zoom).toBe(0.7);
    expect(camera.setZoom).toHaveBeenLastCalledWith(0.7);
    expect(camera.setFollowOffset).toHaveBeenLastCalledWith(0, 0);

    for (let i = 0; i < 20; i += 1) emitWheel(-100);
    expect(view.targetZoom).toBe(CAMERA_ZOOM_MAX);
    scene.update();
    expect(view.zoom).toBe(CAMERA_ZOOM_MAX);
    const maxOffset = cameraVerticalOffset(CAMERA_ZOOM_MAX, HERO_FRAME_H);
    expect(camera.setFollowOffset).toHaveBeenLastCalledWith(0, maxOffset);
    expect(camera.setZoom).toHaveBeenLastCalledWith(CAMERA_ZOOM_MAX);

    emitWheel(100);
    expect(view.targetZoom).toBe(Number((CAMERA_ZOOM_MAX - CAMERA_ZOOM_STEP).toFixed(2)));
    for (let i = 0; i < 20; i += 1) emitWheel(100);
    expect(view.targetZoom).toBe(CAMERA_ZOOM_BASE);
    scene.update();
    expect(view.zoom).toBe(CAMERA_ZOOM_BASE);
    expect(camera.setZoom).toHaveBeenLastCalledWith(CAMERA_ZOOM_BASE);
    expect(camera.setFollowOffset).toHaveBeenLastCalledWith(0, 0);
  });

  it('ignores wheel events outside explore even when bound during explore', () => {
    const { scene, session, emitWheel } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    session.settings.reduceAnimations = true;
    scene.create();
    const view = scene as unknown as { zoom: number; targetZoom: number };
    const z = view.zoom;
    session.mode = 'dialog';
    const event = emitWheel(-100);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(view.targetZoom).toBe(z);
    session.mode = 'battle';
    emitWheel(-100);
    expect(view.targetZoom).toBe(z);
    session.mode = 'explore';
    emitWheel(-100);
    expect(view.targetZoom).toBe(0.7);
  });

  it('eases zoom toward the target with CAMERA_ZOOM_LERP and snaps with reduceAnimations', () => {
    const { scene, camera, session, emitWheel } = attachExplore({ roomId: 'room1', x: 2, y: 3 });
    session.settings.reduceAnimations = false;
    scene.create();
    const view = scene as unknown as { zoom: number; targetZoom: number };
    camera.setZoom.mockClear();
    emitWheel(-100);
    scene.update();
    expect(view.zoom).toBeCloseTo(CAMERA_ZOOM_BASE + CAMERA_ZOOM_STEP * CAMERA_ZOOM_LERP, 10);
    expect(camera.setZoom).toHaveBeenLastCalledWith(view.zoom);
    for (let i = 0; i < 100; i += 1) scene.update();
    expect(view.zoom).toBe(0.7);
    expect(camera.setZoom).toHaveBeenLastCalledWith(0.7);

    session.settings.reduceAnimations = true;
    emitWheel(-100);
    scene.update();
    expect(view.zoom).toBe(0.8);
    expect(camera.setZoom).toHaveBeenLastCalledWith(0.8);
  });

  it('snaps centerOn with the current zoom and follow offset on room change', () => {
    const { scene, camera, session, group, emit, emitWheel } = attachExplore({
      roomId: 'room1',
      x: 2,
      y: 3,
    });
    session.settings.reduceAnimations = true;
    scene.create();
    for (let i = 0; i < 20; i += 1) emitWheel(-100);
    scene.update();
    expect((scene as unknown as { zoom: number }).zoom).toBe(CAMERA_ZOOM_MAX);
    camera.centerOn.mockClear();
    camera.setZoom.mockClear();
    camera.setFollowOffset.mockClear();
    camera.setBounds.mockClear();

    group.roomId = 'room2';
    group.x = 1;
    group.y = 1;
    emit('explore:room', { roomId: 'room2' });
    const point = focusAt(1, 1);
    const offset = cameraVerticalOffset(CAMERA_ZOOM_MAX, HERO_FRAME_H);
    expect(camera.centerOn).toHaveBeenLastCalledWith(point.x, point.y - offset);
    expect(camera.setZoom).toHaveBeenLastCalledWith(CAMERA_ZOOM_MAX);
    expect(camera.setFollowOffset).toHaveBeenLastCalledWith(0, offset);
    const bounds = cameraBounds(ROOM2);
    expect(camera.setBounds).toHaveBeenLastCalledWith(bounds.x, bounds.y, bounds.width, bounds.height);
    expect(camera.startFollow).toHaveBeenCalledTimes(1);
  });

  it('does not zoom or bind wheel in UIScene, battle, documents or modal scenes', () => {
    const scenes = [
      'UIScene',
      'BattleScene',
      'DocumentScene',
      'MapScene',
      'SaveScene',
      'JournalScene',
      'GroupScene',
      'InventoryScene',
      'PauseScene',
      'SettingsScene',
      'QTEScene',
      'TitleScene',
      'EndingScene',
      'PrototypeEndScene',
      'WarningScene',
      'BootScene',
    ];
    for (const name of scenes) {
      const source = readFileSync(path.resolve('src/scenes', `${name}.ts`), 'utf8');
      expect(source, name).not.toMatch(/setZoom\s*\(/);
      expect(source, name).not.toContain("'wheel'");
    }
    const stateSchema = readFileSync(path.resolve('src/core/schemas.ts'), 'utf8');
    expect(stateSchema).not.toMatch(/zoom/i);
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
});
