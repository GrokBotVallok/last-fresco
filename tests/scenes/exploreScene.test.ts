import { describe, expect, it, vi } from 'vitest';
import { HERO_FRAME_H, HERO_FRAME_W } from '../../src/bootConfig';
import { HERO_SHEET_COLUMNS } from '../../src/core/constants';
import { BLOOD_DECAL_TEXTURE_KEYS, DEATH_ANIMATION } from '../../src/core/deathConfig';
import { DIR_FRAME } from '../../src/core/dir';
import type { DeathRecord } from '../../src/core/schemas';
import { Session, type GameLike } from '../../src/core/Session';
import {
  BLOOD_DECAL_SIZE,
  CORPSE_H,
  CORPSE_W,
  EXPLORE_DEPTH,
  FLOOR_ITEM_SIZE,
  FX_OVERLAY,
  GROUP_OFFSETS_X,
  HERO_NAME_FONT_SIZE,
  INACTIVE_GROUP_ALPHA,
  MARKER_DOOR,
  MARKER_INSPECT,
  MARKER_ITEM,
  MARKER_SIZE,
  bloodDecalPosition,
  corpsePosition,
  floorItemPosition,
  heroNamePosition,
  heroPosition,
  markerRect,
  markerTextureKey,
} from '../../src/exploreLayout';
import { deathAnimationFrames } from '../../src/systems/DeathSystem';
import { ExploreScene } from '../../src/scenes/ExploreScene';
import { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { fxPlan } from '../../src/ui/settings';
import { GOLD, MUTED } from '../../src/ui/theme';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

interface ImageRecord {
  x: number;
  y: number;
  key: string;
  frame: number | undefined;
  displayW: number | null;
  displayH: number | null;
  originX: number | null;
  originY: number | null;
  depth: number | null;
  alpha: number;
  angle: number;
  destroyed: boolean;
}

interface TextRecord {
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  originX: number | null;
  originY: number | null;
  depth: number | null;
  destroyed: boolean;
}

interface RectRecord {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  alpha: number;
  depth: number | null;
  destroyed: boolean;
}

interface FillRecord {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number | null;
}

interface GraphicsRecord {
  fills: FillRecord[];
  destroyed: boolean;
}

function fakeGame(): GameLike {
  return {
    scene: {
      isActive: () => false,
      isPaused: () => false,
      start: () => undefined,
      stop: () => undefined,
      pause: () => undefined,
      resume: () => undefined,
      bringToTop: () => undefined,
    },
    registry: { set: () => undefined },
  };
}

function attachExplore(session: Session, options: { tilemap?: boolean } = {}) {
  const images: ImageRecord[] = [];
  const texts: TextRecord[] = [];
  const rectangles: RectRecord[] = [];
  const graphicsLogs: GraphicsRecord[] = [];
  const builtMaps: string[] = [];
  const delayed: Array<{ delay: number; cb: () => void }> = [];
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const shutdowns: Array<() => void> = [];
  let active = true;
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
  const makeGraphics = (): GraphicsRecord & {
    setDepth: () => unknown;
    fillStyle: (color: number) => void;
    fillRect: (x: number, y: number, w: number, h: number) => void;
    lineStyle: () => void;
    strokeRect: () => void;
    lineBetween: () => void;
    fillCircle: () => void;
    strokeCircle: () => void;
    clear: () => void;
    destroy: () => void;
  } => {
    const record: GraphicsRecord = { fills: [], destroyed: false };
    graphicsLogs.push(record);
    let color: number | null = null;
    const node = {
      get fills() {
        return record.fills;
      },
      get destroyed() {
        return record.destroyed;
      },
      setDepth: () => node,
      fillStyle: (next: number) => {
        color = next;
      },
      fillRect: (x: number, y: number, w: number, h: number) => {
        record.fills.push({ x, y, w, h, color });
      },
      lineStyle: () => undefined,
      strokeRect: () => undefined,
      lineBetween: () => undefined,
      fillCircle: () => undefined,
      strokeCircle: () => undefined,
      clear: () => undefined,
      destroy: () => {
        record.destroyed = true;
      },
    };
    return node;
  };
  const map = {
    setBaseTileSize: () => map,
    addTilesetImage: () => ({ name: 'tiles' }),
    createLayer: () => ({ setAlpha: () => undefined }),
    destroy: () => undefined,
  };
  const scene = new ExploreScene();
  const host = scene as unknown as {
    cameras: { main: typeof camera };
    registry: { get: (key: string) => unknown };
    events: {
      on: (event: string, fn: (...args: unknown[]) => void) => void;
      off: (event: string, fn: (...args: unknown[]) => void) => void;
      once: (event: string, fn: (...args: unknown[]) => void) => void;
    };
    scene: { isActive: () => boolean; launch: () => void; bringToTop: () => void };
    cache: { tilemap: { exists: () => boolean } };
    make: { tilemap: (opts: { key: string }) => typeof map };
    time: { delayedCall: (delay: number, cb: () => void) => void };
    add: {
      graphics: () => ReturnType<typeof makeGraphics>;
      image: (x: number, y: number, key: string, frame?: number) => unknown;
      text: (
        x: number,
        y: number,
        value: string,
        style?: { fontSize?: string; color?: string },
      ) => unknown;
      zone: () => unknown;
      rectangle: (x: number, y: number, w: number, h: number, color: number, alpha: number) => unknown;
    };
  };
  host.cameras = { main: camera };
  host.registry = { get: (key) => (key === 'session' ? session : undefined) };
  host.events = {
    on: (event, fn) => {
      const set = listeners.get(event) ?? new Set();
      set.add(fn);
      listeners.set(event, set);
    },
    off: (event, fn) => {
      listeners.get(event)?.delete(fn);
    },
    once: (event, fn) => {
      const wrapped = (...args: unknown[]) => {
        listeners.get(event)?.delete(wrapped);
        fn(...args);
      };
      const set = listeners.get(event) ?? new Set();
      set.add(wrapped);
      listeners.set(event, set);
      if (event === 'shutdown' || event === 'destroy') shutdowns.push(wrapped);
    },
  };
  host.scene = { isActive: () => active, launch: () => undefined, bringToTop: () => undefined };
  host.cache = { tilemap: { exists: () => options.tilemap === true } };
  host.make = {
    tilemap: ({ key }) => {
      builtMaps.push(key);
      return map;
    },
  };
  host.time = {
    delayedCall: (delay, cb) => {
      delayed.push({ delay, cb });
    },
  };
  host.add = {
    graphics: makeGraphics,
    image: (x, y, key, frame) => {
      const record: ImageRecord = {
        x,
        y,
        key,
        frame,
        displayW: null,
        displayH: null,
        originX: null,
        originY: null,
        depth: null,
        alpha: 1,
        angle: 0,
        destroyed: false,
      };
      images.push(record);
      const node = {
        setOrigin: (ox: number, oy: number) => {
          record.originX = ox;
          record.originY = oy;
          return node;
        },
        setDepth: (depth: number) => {
          record.depth = depth;
          return node;
        },
        setAlpha: (alpha: number) => {
          record.alpha = alpha;
          return node;
        },
        setAngle: (angle: number) => {
          record.angle = angle;
          return node;
        },
        setDisplaySize: (w: number, h: number) => {
          record.displayW = w;
          record.displayH = h;
          return node;
        },
        destroy: () => {
          record.destroyed = true;
        },
      };
      return node;
    },
    text: (x, y, value, style) => {
      const record: TextRecord = {
        x,
        y,
        text: value,
        size: Number.parseInt(style?.fontSize ?? '0', 10),
        color: style?.color ?? '',
        originX: null,
        originY: null,
        depth: null,
        destroyed: false,
      };
      texts.push(record);
      const node = {
        setOrigin: (ox: number, oy: number) => {
          record.originX = ox;
          record.originY = oy;
          return node;
        },
        setDepth: (depth: number) => {
          record.depth = depth;
          return node;
        },
        setScrollFactor: () => node,
        setAlpha: () => node,
        destroy: () => {
          record.destroyed = true;
        },
      };
      return node;
    },
    zone: () => ({ setOrigin: () => undefined, setInteractive: () => undefined, on: () => undefined }),
    rectangle: (x, y, w, h, color, alpha) => {
      const record: RectRecord = {
        x,
        y,
        w,
        h,
        color,
        alpha,
        depth: null,
        destroyed: false,
      };
      rectangles.push(record);
      const node = {
        setDepth: (depth: number) => {
          record.depth = depth;
          return node;
        },
        destroy: () => {
          record.destroyed = true;
        },
      };
      return node;
    },
  };
  return {
    scene,
    camera,
    images,
    texts,
    rectangles,
    graphicsLogs,
    builtMaps,
    delayed,
    liveImages: () => images.filter((entry) => !entry.destroyed),
    liveTexts: () => texts.filter((entry) => !entry.destroyed),
    liveFills: () =>
      graphicsLogs
        .filter((entry) => !entry.destroyed)
        .flatMap((entry) => entry.fills),
    shutdown() {
      active = false;
      for (const fn of shutdowns.splice(0)) fn();
    },
  };
}

function overlayDb(base: Awaited<ReturnType<typeof content>>, objects: Array<Record<string, unknown>>, roomPatch: Record<string, unknown>) {
  return {
    ...base,
    rooms: base.rooms.map((room) => (room.id === 'z1_porch' ? { ...room, ...roomPatch } : room)),
    runtime: base.runtime.map((entry) =>
      entry.id === 'z1_porch' ? { ...entry, objects: objects as never } : entry,
    ),
  };
}

describe('ExploreScene behaviour', () => {
  it('renders living active and inactive actors with names and ignores dead heroes', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const host = attachExplore(session);
    try {
      session.assume({
        ...session.state,
        activeGroupId: 'group_a',
        heroes: session.state.heroes.map((hero) =>
          hero.id === 'lera' ? { ...hero, alive: false } : hero,
        ),
        groups: [
          { id: 'group_a', members: ['gleb', 'lera', 'sonya'], roomId: 'z1_porch', x: 2, y: 3, dir: 'e' },
          { id: 'group_b', members: ['timur', 'mark'], roomId: 'z1_porch', x: 5, y: 4, dir: 'n' },
        ],
      });
      host.scene.create();

      const heroes = host.liveImages().filter((image) => image.key === 'heroes');
      expect(heroes).toHaveLength(4);
      const rowById = new Map(db.heroes.map((hero) => [hero.id, hero.spriteRow ?? 0]));
      const expected = [
        { id: 'gleb', group: session.state.groups[0], index: 0, active: true },
        { id: 'sonya', group: session.state.groups[0], index: 1, active: true },
        { id: 'timur', group: session.state.groups[1], index: 0, active: false },
        { id: 'mark', group: session.state.groups[1], index: 1, active: false },
      ];
      expected.forEach((entry, position) => {
        const sprite = heroes[position];
        const group = entry.group;
        if (!group) throw new Error('group');
        const pos = heroPosition(group.x, group.y, entry.index, entry.active);
        expect(sprite?.x).toBe(pos.x);
        expect(sprite?.y).toBe(pos.y);
        expect(sprite?.frame).toBe((rowById.get(entry.id) ?? 0) * HERO_SHEET_COLUMNS + DIR_FRAME[group.dir]);
        expect(sprite?.originX).toBe(0.5);
        expect(sprite?.originY).toBe(1);
        expect(sprite?.alpha).toBe(entry.active ? 1 : INACTIVE_GROUP_ALPHA);
        expect(sprite?.depth).toBe(
          group.y * EXPLORE_DEPTH.tileStep +
            EXPLORE_DEPTH.heroOffset +
            entry.index +
            (entry.active ? EXPLORE_DEPTH.activeGroupBonus : 0),
        );
      });
      expect(heroes.some((image) => image.frame === (rowById.get('lera') ?? 0) * HERO_SHEET_COLUMNS + DIR_FRAME.e)).toBe(false);

      const names = host.liveTexts().filter((entry) => entry.originX === 0.5 && entry.originY === 1);
      expect(names).toHaveLength(2);
      expect(names[0]).toMatchObject({
        x: heroNamePosition(heroPosition(2, 3, 0, true).x, heroPosition(2, 3, 0, true).y).x,
        y: heroNamePosition(heroPosition(2, 3, 0, true).x, heroPosition(2, 3, 0, true).y).y,
        text: session.heroName('gleb').split(' ')[0],
        size: HERO_NAME_FONT_SIZE,
        color: GOLD,
        depth: EXPLORE_DEPTH.heroName,
      });
      expect(names[1]?.color).toBe(MUTED);
      expect(names[1]?.text).toBe(session.heroName('timur').split(' ')[0]);
    } finally {
      host.shutdown();
      session.destroy();
    }
  });

  it('draws markers for listed exits, interactables and step objects while honouring untilFlag and blocked tiles', async () => {
    const base = await content();
    const objects = [
      { name: 'spawn', type: 'spawn', x: 6, y: 2, trigger: 'step', repeat: false },
      { name: 'locked_door', type: 'exit', x: 1, y: 2, trigger: 'interact', repeat: false },
      { name: 'probe', type: 'interact', x: 2, y: 2, trigger: 'interact', repeat: false },
      { name: 'trap', type: 'step', x: 3, y: 2, trigger: 'step', repeat: false },
      { name: 'hidden', type: 'step', x: 4, y: 2, trigger: 'step', repeat: false, untilFlag: 'secret' },
      { name: 'shown', type: 'step', x: 5, y: 2, trigger: 'step', repeat: false, untilFlag: 'found' },
      { name: 'blocked_step', type: 'step', x: 1, y: 0, trigger: 'step', repeat: false },
    ];
    const db = overlayDb(base, objects, {
      exits: [{ object: 'locked_door', to: 'z1_vestibule', spawn: 'entry' }],
      interactables: [{ object: 'probe', event: 'ev_intro_porch' }],
    });
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const host = attachExplore(session);
    try {
      session.assume({
        ...session.state,
        flags: { found: true },
        groups: session.state.groups.map((group, index) =>
          index === 0 ? { ...group, roomId: 'z1_porch', x: 2, y: 3 } : group,
        ),
      });
      host.scene.create();

      const expected = [
        { rect: markerRect(1, 2), key: MARKER_DOOR },
        { rect: markerRect(2, 2), key: MARKER_INSPECT },
        { rect: markerRect(3, 2), key: MARKER_INSPECT },
        { rect: markerRect(5, 2), key: MARKER_INSPECT },
        { rect: markerRect(1, 1), key: MARKER_INSPECT },
      ];
      expect(host.liveFills()).toEqual([]);
      const markers = host.liveImages().filter((image) =>
        image.key === MARKER_DOOR || image.key === MARKER_INSPECT || image.key === MARKER_ITEM,
      );
      expect(markers).toHaveLength(expected.length);
      markers.forEach((marker, index) => {
        const want = expected[index]!;
        expect(marker.key).toBe(want.key);
        expect(marker.x).toBe(want.rect.x);
        expect(marker.y).toBe(want.rect.y);
        expect(marker.displayW).toBe(MARKER_SIZE);
        expect(marker.displayH).toBe(MARKER_SIZE);
        expect(marker.originX).toBe(0);
        expect(marker.originY).toBe(0);
        expect(marker.depth).toBe(EXPLORE_DEPTH.markers);
      });
      expect(markerTextureKey('exit')).toBe(MARKER_DOOR);
      expect(markerTextureKey('interact')).toBe(MARKER_INSPECT);
      expect(markerTextureKey('item')).toBe(MARKER_ITEM);
    } finally {
      host.shutdown();
      session.destroy();
    }
  });

  it('draws floor item icons and plays a timed fx overlay', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const host = attachExplore(session);
    try {
      session.assume({
        ...session.state,
        floorItems: { z1_porch: [{ itemId: 'thermal_lamp', x: 2, y: 3 }, { itemId: 'medkit', x: 2, y: 3 }] },
      });
      host.scene.create();

      const itemMarkers = host.liveImages().filter((image) => image.key === MARKER_ITEM);
      expect(itemMarkers).toHaveLength(2);
      const icons = host.liveImages().filter((image) => image.key === 'icons');
      expect(icons).toHaveLength(2);
      icons.forEach((icon, index) => {
        const item = session.state.floorItems.z1_porch?.[index];
        const def = db.items.find((entry) => entry.id === item?.itemId);
        const pos = floorItemPosition(2, 3, index);
        expect(icon.x).toBe(pos.x);
        expect(icon.y).toBe(pos.y);
        expect(icon.frame).toBe(def?.icon);
        expect(icon.displayW).toBe(FLOOR_ITEM_SIZE);
        expect(icon.displayH).toBe(FLOOR_ITEM_SIZE);
        expect(icon.depth).toBe(3 * EXPLORE_DEPTH.tileStep + EXPLORE_DEPTH.floorItemOffset);
      });

      const durationMs = 120;
      session.bus.emit('fx', { kind: 'flash', durationMs });
      const plan = fxPlan('flash', durationMs, session.settings);
      const overlay = host.rectangles.at(-1);
      expect(overlay).toMatchObject({
        x: FX_OVERLAY.x,
        y: FX_OVERLAY.y,
        w: FX_OVERLAY.width,
        h: FX_OVERLAY.height,
        color: plan.color,
        alpha: plan.alpha,
        depth: FX_OVERLAY.depth,
        destroyed: false,
      });
      const timer = host.delayed.at(-1);
      expect(timer?.delay).toBe(plan.durationMs);
      timer?.cb();
      expect(overlay?.destroyed).toBe(true);
    } finally {
      host.shutdown();
      session.destroy();
    }
  });

  it('rebuilds the tilemap and markers when the active group changes room', async () => {
    const base = await content();
    const db = {
      ...base,
      rooms: base.rooms.map((room) =>
        room.id === 'z1_vestibule'
          ? {
              ...room,
              interactables: [{ object: 'wall_fresco', event: 'ev_intro_porch' }],
            }
          : room,
      ),
      runtime: base.runtime.map((entry) =>
        entry.id === 'z1_vestibule'
          ? {
              ...entry,
              objects: [
                { name: 'from_porch', type: 'spawn', x: 1, y: 1, trigger: 'interact' as const, repeat: false },
                { name: 'wall_fresco', type: 'interact', x: 2, y: 3, trigger: 'interact' as const, repeat: false },
              ],
            }
          : entry,
      ),
    };
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const host = attachExplore(session, { tilemap: true });
    try {
      session.assume({
        ...session.state,
        groups: session.state.groups.map((group, index) =>
          index === 0 ? { ...group, roomId: 'z1_porch', x: 2, y: 3 } : group,
        ),
      });
      host.scene.create();
      expect(host.builtMaps).toEqual(['z1_porch']);
      expect(host.liveImages().filter((image) => image.key.startsWith('marker_'))).toEqual([]);

      session.assume({
        ...session.state,
        groups: session.state.groups.map((group, index) =>
          index === 0 ? { ...group, roomId: 'z1_vestibule', x: 2, y: 3 } : group,
        ),
      });
      session.bus.emit('explore:room', { roomId: 'z1_vestibule' });

      expect(host.builtMaps).toEqual(['z1_porch', 'z1_vestibule']);
      expect(host.camera.fadeIn).toHaveBeenCalled();
      const rect = markerRect(2, 3);
      const markers = host.liveImages().filter((image) => image.key.startsWith('marker_'));
      expect(markers).toEqual([
        expect.objectContaining({
          key: MARKER_INSPECT,
          x: rect.x,
          y: rect.y,
          displayW: MARKER_SIZE,
          displayH: MARKER_SIZE,
        }),
      ]);
    } finally {
      host.shutdown();
      session.destroy();
    }
  });

  it('draws blood decals 256×256 and corpses 384×256 only for the current room, stacking same-tile deaths (#32)', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const host = attachExplore(session);
    const deaths: DeathRecord[] = [
      { heroId: 'gleb', roomId: 'z1_porch', x: 2, y: 3, dir: 'e', decal: 1 },
      { heroId: 'lera', roomId: 'z1_porch', x: 2, y: 3, dir: 's', decal: 2 },
      { heroId: 'timur', roomId: 'z1_vestibule', x: 1, y: 1, dir: 'n', decal: 0 },
    ];
    try {
      session.assume({
        ...session.state,
        deaths,
        groups: session.state.groups.map((group, index) =>
          index === 0 ? { ...group, roomId: 'z1_porch', x: 5, y: 5, dir: 'e' } : group,
        ),
      });
      host.scene.create();

      const decals = host.liveImages().filter((image) => image.key.startsWith('blood_decal_'));
      expect(decals).toHaveLength(2);
      expect(decals.map((decal) => decal.key)).toEqual([
        BLOOD_DECAL_TEXTURE_KEYS[1],
        BLOOD_DECAL_TEXTURE_KEYS[2],
      ]);
      const decalPos = bloodDecalPosition(2, 3);
      decals.forEach((decal) => {
        expect(decal).toMatchObject({
          x: decalPos.x,
          y: decalPos.y,
          displayW: BLOOD_DECAL_SIZE,
          displayH: BLOOD_DECAL_SIZE,
          originX: 0.5,
          originY: 1,
          depth: 3 * EXPLORE_DEPTH.tileStep + EXPLORE_DEPTH.decalOffset,
        });
      });
      expect(BLOOD_DECAL_SIZE).toBe(256);

      const corpses = host.liveImages().filter((image) => image.key.endsWith('_corpse'));
      expect(corpses).toHaveLength(2);
      expect(corpses.map((corpse) => corpse.key)).toEqual(['hero_gleb_corpse', 'hero_lera_corpse']);
      corpses.forEach((corpse, slot) => {
        const pos = corpsePosition(2, 3, slot);
        expect(corpse).toMatchObject({
          x: pos.x,
          y: pos.y,
          displayW: CORPSE_W,
          displayH: CORPSE_H,
          originX: 0.5,
          originY: 1,
          depth: 3 * EXPLORE_DEPTH.tileStep + EXPLORE_DEPTH.corpseOffset + slot,
        });
      });
      expect(CORPSE_W).toBe(384);
      expect(CORPSE_H).toBe(256);
      expect(corpses[1]?.x).toBe((corpses[0]?.x ?? 0) + (GROUP_OFFSETS_X[1] ?? 0));
      expect(host.liveImages().some((image) => image.key === 'hero_timur_corpse')).toBe(false);

      // Switching rooms filters deaths by roomId and returning restores them from state.
      session.assume({
        ...session.state,
        groups: session.state.groups.map((group, index) =>
          index === 0 ? { ...group, roomId: 'z1_vestibule', x: 5, y: 5 } : group,
        ),
      });
      session.bus.emit('explore:room', { roomId: 'z1_vestibule' });
      expect(host.liveImages().filter((image) => image.key.endsWith('_corpse')).map((image) => image.key)).toEqual([
        'hero_timur_corpse',
      ]);
      expect(host.liveImages().filter((image) => image.key.startsWith('blood_decal_')).map((image) => image.key)).toEqual([
        BLOOD_DECAL_TEXTURE_KEYS[0],
      ]);

      session.assume({
        ...session.state,
        groups: session.state.groups.map((group, index) =>
          index === 0 ? { ...group, roomId: 'z1_porch', x: 5, y: 5 } : group,
        ),
      });
      session.bus.emit('explore:room', { roomId: 'z1_porch' });
      expect(host.liveImages().filter((image) => image.key.endsWith('_corpse')).map((image) => image.key)).toEqual([
        'hero_gleb_corpse',
        'hero_lera_corpse',
      ]);
    } finally {
      host.shutdown();
      session.destroy();
    }
  });

  it('plays the 6-frame death animation per 90 ms on a death event and ends on the corpse texture (#32)', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const host = attachExplore(session);
    try {
      session.assume({
        ...session.state,
        groups: session.state.groups.map((group, index) =>
          index === 0 ? { ...group, roomId: 'z1_porch', x: 5, y: 5, dir: 'e' } : group,
        ),
      });
      host.scene.create();
      const record: DeathRecord = { heroId: 'sonya', roomId: 'z1_porch', x: 2, y: 3, dir: 'w', decal: 0 };
      session.assume({ ...session.state, deaths: [record] });
      session.bus.emit('death', record);

      const def = db.heroes.find((hero) => hero.id === 'sonya');
      const spriteFrame = (def?.spriteRow ?? 0) * HERO_SHEET_COLUMNS + DIR_FRAME.w;
      const frames = deathAnimationFrames('sonya', spriteFrame);
      expect(frames).toHaveLength(DEATH_ANIMATION.frames);
      const pos = corpsePosition(2, 3, 0);
      const animAt = () =>
        host
          .liveImages()
          .find((image) => image.x === pos.x && image.y === pos.y && image.key === 'heroes');
      const corpseAt = () =>
        host
          .liveImages()
          .find((image) => image.x === pos.x && image.y === pos.y && image.key === 'hero_sonya_corpse');
      const timers = () => host.delayed.filter((timer) => timer.delay === DEATH_ANIMATION.frameMs);

      const first = frames[0]!;
      expect(animAt()).toMatchObject({
        frame: first.frame,
        displayW: HERO_FRAME_W,
        displayH: HERO_FRAME_H,
        alpha: first.alpha,
        angle: first.angleDeg,
        originX: 0.5,
        originY: 1,
      });
      expect(corpseAt()).toBeUndefined();
      expect(timers()).toHaveLength(1);
      expect(DEATH_ANIMATION.frameMs).toBe(90);

      for (let frame = 1; frame < DEATH_ANIMATION.frames - 1; frame += 1) {
        const before = timers().length;
        timers().at(-1)?.cb();
        expect(timers().length).toBe(before + 1);
        const expected = frames[frame]!;
        expect(animAt()).toMatchObject({
          frame: expected.frame,
          displayW: HERO_FRAME_W,
          displayH: HERO_FRAME_H,
          alpha: expected.alpha,
          angle: expected.angleDeg,
        });
        expect(corpseAt()).toBeUndefined();
      }

      // Frame 5 (index frames-1) is the corpse texture itself.
      const beforeCorpseFrame = timers().length;
      timers().at(-1)?.cb();
      expect(timers().length).toBe(beforeCorpseFrame + 1);
      expect(animAt()).toBeUndefined();
      expect(corpseAt()).toMatchObject({
        displayW: CORPSE_W,
        displayH: CORPSE_H,
        originX: 0.5,
        originY: 1,
      });

      // The final timer removes the animation state and leaves the static corpse.
      timers().at(-1)?.cb();
      expect(timers().length).toBe(beforeCorpseFrame + 1);
      expect(corpseAt()).toMatchObject({
        displayW: CORPSE_W,
        displayH: CORPSE_H,
        originX: 0.5,
        originY: 1,
      });
    } finally {
      host.shutdown();
      session.destroy();
    }
  });
});
