import type Phaser from 'phaser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCREEN_H, SCREEN_W } from '../../src/core/constants';
import { Session, type GameLike } from '../../src/core/Session';
import { GroupScene } from '../../src/scenes/GroupScene';
import { InventoryScene } from '../../src/scenes/InventoryScene';
import { JournalScene } from '../../src/scenes/JournalScene';
import { MapScene } from '../../src/scenes/MapScene';
import { PauseScene } from '../../src/scenes/PauseScene';
import { SaveScene } from '../../src/scenes/SaveScene';
import { SettingsScene } from '../../src/scenes/SettingsScene';
import { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import {
  GROUP_LAYOUT,
  INVENTORY_LAYOUT,
  JOURNAL_LAYOUT,
  MAP_LAYOUT,
  PAUSE_LAYOUT,
  SAVE_LAYOUT,
  SETTINGS_LAYOUT,
  TOAST_LAYOUT,
} from '../../src/ui/modalLayout';
import { STRIP_FILL } from '../../src/ui/theme';
import { DrawList, toastOverlay } from '../../src/ui/widgets';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

interface TextNode {
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  width: number;
  destroyed: boolean;
  setOrigin: () => TextNode;
  setDepth: () => TextNode;
  setAlpha: () => TextNode;
  destroy: () => void;
}

interface ImageNode {
  x: number;
  y: number;
  key: string;
  frame: number | undefined;
  displayW: number | null;
  displayH: number | null;
  alpha: number;
  destroyed: boolean;
  setOrigin: () => ImageNode;
  setAlpha: (value: number) => ImageNode;
  setDisplaySize: (w: number, h: number) => ImageNode;
  destroy: () => void;
}

interface ZoneNode {
  x: number;
  y: number;
  w: number;
  h: number;
  destroyed: boolean;
  setOrigin: () => ZoneNode;
  setInteractive: () => ZoneNode;
  on: () => ZoneNode;
  destroy: () => void;
}

interface RectNode {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: number;
  alpha: number;
  stroke: boolean;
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

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

interface SceneHost {
  texts: TextNode[];
  images: ImageNode[];
  zones: ZoneNode[];
  rects: RectNode[];
  start: () => void;
}

function attach(scene: Phaser.Scene, session: Session, input: InputAdapter, audio: AudioBus): SceneHost {
  const texts: TextNode[] = [];
  const images: ImageNode[] = [];
  const zones: ZoneNode[] = [];
  const rects: RectNode[] = [];
  let fill = 0;
  let alpha = 1;
  let active = false;
  const registry = new Map<string, unknown>([
    ['session', session],
    ['content', session.content],
    ['i18n', session.i18n],
    ['input', input],
    ['audio', audio],
  ]);
  const graphics = () => ({
    fillStyle: (nextFill: number, nextAlpha = 1) => {
      fill = nextFill;
      alpha = nextAlpha;
    },
    lineStyle: () => undefined,
    fillRect: (x: number, y: number, w: number, h: number) => {
      rects.push({ x, y, w, h, fill, alpha, stroke: false });
    },
    strokeRect: (x: number, y: number, w: number, h: number) => {
      rects.push({ x, y, w, h, fill, alpha, stroke: true });
    },
    lineBetween: () => undefined,
    fillCircle: () => undefined,
    strokeCircle: () => undefined,
    setDepth: () => undefined,
    destroy: () => undefined,
  });
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: (color: string) => void } };
    registry: { get: (key: string) => unknown };
    events: { once: (event: string, fn: () => void) => void };
    textures: { exists: (key: string) => boolean };
    add: {
      text: (x: number, y: number, value: string, style?: { color?: string; fontSize?: string; wordWrap?: { width?: number } }) => TextNode;
      graphics: () => ReturnType<typeof graphics>;
      image: (x: number, y: number, key: string, frame?: number) => ImageNode;
      zone: (x: number, y: number, w: number, h: number) => ZoneNode;
    };
    scene: { isActive: () => boolean };
  };
  host.cameras = { main: { setBackgroundColor: () => undefined } };
  host.registry = { get: (key) => registry.get(key) };
  host.events = { once: () => undefined };
  host.textures = { exists: () => true };
  host.scene = { isActive: () => active };
  host.add = {
    text: (x, y, value, style) => {
      const node: TextNode = {
        x,
        y,
        text: value,
        size: Number.parseInt(style?.fontSize ?? '0', 10),
        color: style?.color ?? '',
        width: style?.wordWrap?.width ?? 0,
        destroyed: false,
        setOrigin() {
          return node;
        },
        setDepth() {
          return node;
        },
        setAlpha() {
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      texts.push(node);
      return node;
    },
    graphics,
    image: (x, y, key, frame) => {
      const node: ImageNode = {
        x,
        y,
        key,
        frame,
        displayW: null,
        displayH: null,
        alpha: 1,
        destroyed: false,
        setOrigin() {
          return node;
        },
        setAlpha(value) {
          node.alpha = value;
          return node;
        },
        setDisplaySize(w, h) {
          node.displayW = w;
          node.displayH = h;
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      images.push(node);
      return node;
    },
    zone: (x, y, w, h) => {
      const node: ZoneNode = {
        x,
        y,
        w,
        h,
        destroyed: false,
        setOrigin() {
          return node;
        },
        setInteractive() {
          return node;
        },
        on() {
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      zones.push(node);
      return node;
    },
  };
  return {
    texts,
    images,
    zones,
    rects,
    start() {
      active = true;
      (scene as unknown as { create: () => void }).create();
    },
  };
}

function expectInside(x: number, y: number, w: number, h: number): void {
  expect(x, `x=${x}`).toBeGreaterThanOrEqual(0);
  expect(y, `y=${y}`).toBeGreaterThanOrEqual(0);
  expect(x + w, `x+w=${x + w}`).toBeLessThanOrEqual(SCREEN_W);
  expect(y + h, `y+h=${y + h}`).toBeLessThanOrEqual(SCREEN_H);
}

function expectScreenFits(host: SceneHost): void {
  const liveRects = host.rects.filter((rect) => !rect.stroke);
  for (const rect of liveRects) expectInside(rect.x, rect.y, rect.w, rect.h);
  for (const zone of host.zones.filter((node) => !node.destroyed)) {
    expectInside(zone.x, zone.y, zone.w, zone.h);
  }
  for (const image of host.images.filter((node) => !node.destroyed)) {
    expect(image.displayW).not.toBeNull();
    expect(image.displayH).not.toBeNull();
    expect(image.x).toBeGreaterThanOrEqual(0);
    expect(image.y).toBeGreaterThanOrEqual(0);
    expect(image.x + (image.displayW ?? 0)).toBeLessThanOrEqual(SCREEN_W);
    expect(image.y + (image.displayH ?? 0)).toBeLessThanOrEqual(SCREEN_H);
  }
  for (const text of host.texts.filter((node) => !node.destroyed)) {
    expect(text.size, text.text).toBeGreaterThanOrEqual(32);
    expect(text.size, text.text).toBeLessThanOrEqual(56);
    expect(text.x, text.text).toBeGreaterThanOrEqual(0);
    expect(text.x, text.text).toBeLessThanOrEqual(SCREEN_W);
    expect(text.y, text.text).toBeGreaterThanOrEqual(0);
    expect(text.y, text.text).toBeLessThan(SCREEN_H);
  }
}

function memoryStorageStub(): void {
  vi.stubGlobal('localStorage', memoryStorage());
}

function setup(db: Awaited<ReturnType<typeof content>>): {
  session: Session;
  input: InputAdapter;
  audio: AudioBus;
} {
  const input = new InputAdapter();
  const audio = new AudioBus();
  const session = new Session(fakeGame(), db, db.i18n, audio, input);
  return { session, input, audio };
}

beforeEach(() => {
  memoryStorageStub();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('modal screen ×4 layout contract (#52)', () => {
  it('scales the shared toast ×4', () => {
    expect(TOAST_LAYOUT.width).toBe(1200);
    expect(TOAST_LAYOUT.x).toBe(360);
    expect(TOAST_LAYOUT.y).toBe(120);
    expect(TOAST_LAYOUT.height).toBe(80);
    expect(TOAST_LAYOUT.textSize).toBe(36);
    expect(TOAST_LAYOUT.textWidth).toBe(1168);
    expectInside(TOAST_LAYOUT.x, TOAST_LAYOUT.y, TOAST_LAYOUT.width, TOAST_LAYOUT.height);
  });

  it('scales map, journal, group, inventory, save, pause and settings geometry ×4', () => {
    expect(MAP_LAYOUT.area).toEqual({ x: 96, y: 136, width: 1728, height: 744 });
    expect(MAP_LAYOUT.panel).toMatchObject({ x: 48, y: 40, width: SCREEN_W - 96, height: SCREEN_H - 80 });
    expect(MAP_LAYOUT.title.size).toBe(56);
    expectInside(MAP_LAYOUT.area.x, MAP_LAYOUT.area.y, MAP_LAYOUT.area.width, MAP_LAYOUT.area.height);

    expect(JOURNAL_LAYOUT.title.size).toBe(56);
    expect(JOURNAL_LAYOUT.tabs.size).toBe(36);
    expect(JOURNAL_LAYOUT.list.size).toBe(40);
    expect(JOURNAL_LAYOUT.detail.metaSize).toBe(32);
    expect(JOURNAL_LAYOUT.detail.noteImageWidth).toBe(256);
    expect(JOURNAL_LAYOUT.detail.noteImageHeight).toBe(320);

    expect(GROUP_LAYOUT.cards.singleWidth).toBe(1200);
    expect(GROUP_LAYOUT.cards.pairWidth).toBe(880);
    expect(GROUP_LAYOUT.cards.height).toBe(504);
    expect(GROUP_LAYOUT.heroRow.portraitWidth).toBe(72);
    expect(GROUP_LAYOUT.heroRow.portraitHeight).toBe(96);
    expect(GROUP_LAYOUT.losses.portraitWidth).toBe(64);
    expect(GROUP_LAYOUT.losses.portraitHeight).toBe(80);

    expect(INVENTORY_LAYOUT.leftPanel).toEqual({ x: 64, y: 208, width: 864, height: 752, alpha: 0.9 });
    expect(INVENTORY_LAYOUT.heroCard.portraitWidth).toBe(128);
    expect(INVENTORY_LAYOUT.heroCard.portraitHeight).toBe(160);
    expect(INVENTORY_LAYOUT.heroCard.rowIconSize).toBe(64);
    expect(INVENTORY_LAYOUT.bag.iconSize).toBe(64);
    expect(INVENTORY_LAYOUT.detail.iconSize).toBe(64);

    expect(SAVE_LAYOUT.panel).toMatchObject({ x: 240, y: 96, width: 1440, height: 888 });
    expect(SAVE_LAYOUT.slots.startY).toBe(256);
    expect(SAVE_LAYOUT.slots.stepY).toBe(160);
    expect(SAVE_LAYOUT.slots.panelHeight).toBe(128);
    expect(SAVE_LAYOUT.slots.panelWidth).toBe(SCREEN_W - 624);

    expect(PAUSE_LAYOUT.panel).toMatchObject({ x: 400, y: 104, width: 1120, height: 856 });
    expect(PAUSE_LAYOUT.root.startY).toBe(256);
    expect(PAUSE_LAYOUT.root.stepY).toBe(88);
    expect(PAUSE_LAYOUT.root.textSize).toBe(44);
    expect(PAUSE_LAYOUT.root.zoneHeight).toBe(80);
    expect(PAUSE_LAYOUT.sub.startY).toBe(760);
    expect(PAUSE_LAYOUT.sub.stepY).toBe(72);
    expect(PAUSE_LAYOUT.sub.zoneHeight).toBe(64);

    expect(SETTINGS_LAYOUT.panel).toMatchObject({ x: 120, y: 24, width: 1680, height: 1032 });
    expect(SETTINGS_LAYOUT.title.size).toBe(48);
    expect(SETTINGS_LAYOUT.rows.startY).toBe(128);
    expect(SETTINGS_LAYOUT.rows.stepY).toBe(48);
    expect(SETTINGS_LAYOUT.rows.textWidth).toBe(SCREEN_W - 352);
    expect(SETTINGS_LAYOUT.hint.y + SETTINGS_LAYOUT.hint.size).toBeLessThanOrEqual(SCREEN_H);
  });

  it('draws a full-size toast overlay with ×4 strip, font and position', () => {
    const texts: TextNode[] = [];
    const rects: RectNode[] = [];
    const scene = {
      add: {
        text: (x: number, y: number, value: string, style?: { fontSize?: string; color?: string }) => {
          const node: TextNode = {
            x,
            y,
            text: value,
            size: Number.parseInt(style?.fontSize ?? '0', 10),
            color: style?.color ?? '',
            width: 0,
            destroyed: false,
            setOrigin() {
              return node;
            },
            setDepth() {
              return node;
            },
            setAlpha() {
              return node;
            },
            destroy() {
              node.destroyed = true;
            },
          };
          texts.push(node);
          return node;
        },
        graphics: () => {
          let fill = 0;
          let alpha = 1;
          let x = 0;
          let y = 0;
          let w = 0;
          let h = 0;
          let stroke = false;
          return {
            fillStyle: (nextFill: number, nextAlpha = 1) => {
              fill = nextFill;
              alpha = nextAlpha;
            },
            lineStyle: () => undefined,
            fillRect: (rx: number, ry: number, rw: number, rh: number) => {
              w = rw;
              h = rh;
              x = rx;
              y = ry;
              stroke = false;
              rects.push({ x, y, w, h, fill, alpha, stroke });
            },
            strokeRect: (rx: number, ry: number, rw: number, rh: number) => {
              rects.push({ x: rx, y: ry, w: rw, h: rh, fill, alpha, stroke: true });
            },
          };
        },
      },
    } as unknown as Phaser.Scene;
    const draw = new DrawList(scene);
    toastOverlay(draw, 'Сохранено', Date.now() + 1000);
    const filled = rects.find((rect) => !rect.stroke);
    expect(filled).toMatchObject({
      x: 360,
      y: 120,
      w: 1200,
      h: 80,
      fill: STRIP_FILL,
      alpha: 0.95,
    });
    expect(texts[0]).toMatchObject({ x: SCREEN_W / 2, y: 140, size: 36, text: 'Сохранено' });
  });
});

describe('modal scenes render scaled and fit 1920×1080 (#52)', () => {
  it('MapScene fits the plan into the ×4 area', async () => {
    const db = await content();
    const { session, input, audio } = setup(db);
    const scene = new MapScene();
    const host = attach(scene, session, input, audio);
    try {
      session.mode = 'map';
      host.start();
      expectScreenFits(host);
      const title = host.texts.find((node) => node.text === session.text('map.title'));
      expect(title?.size).toBe(56);
      expect(host.zones.at(-1)).toMatchObject({
        x: MAP_LAYOUT.closeZone.x,
        y: MAP_LAYOUT.closeZone.y,
        w: MAP_LAYOUT.closeZone.width,
        h: MAP_LAYOUT.closeZone.height,
      });
    } finally {
      session.destroy();
    }
  });

  it('JournalScene uses ×4 fonts and fits without a preview image', async () => {
    const db = await content();
    const { session, input, audio } = setup(db);
    const scene = new JournalScene();
    const host = attach(scene, session, input, audio);
    try {
      session.mode = 'journal';
      host.start();
      expectScreenFits(host);
      const title = host.texts.find((node) => node.text === session.text('journal.title'));
      expect(title?.size).toBe(56);
    } finally {
      session.destroy();
    }
  });

  it('GroupScene renders ×4 hero portraits (72×96) and cards', async () => {
    const db = await content();
    const { session, input, audio } = setup(db);
    const scene = new GroupScene();
    const host = attach(scene, session, input, audio);
    try {
      session.mode = 'groups';
      host.start();
      expectScreenFits(host);
      const portraits = host.images.filter((image) => image.key === 'portraits' && !image.destroyed);
      expect(portraits.length).toBeGreaterThan(0);
      for (const portrait of portraits) {
        expect(portrait.displayW).toBe(72);
        expect(portrait.displayH).toBe(96);
      }
    } finally {
      session.destroy();
    }
  });

  it('InventoryScene shows the 128×160 portrait and 64×64 icons', async () => {
    const db = await content();
    const { session, input, audio } = setup(db);
    const scene = new InventoryScene();
    const host = attach(scene, session, input, audio);
    try {
      session.mode = 'inventory';
      host.start();
      expectScreenFits(host);
      const portraits = host.images.filter((image) => image.key === 'portraits' && !image.destroyed);
      expect(portraits.length).toBeGreaterThan(0);
      for (const portrait of portraits) {
        expect(portrait.displayW).toBe(128);
        expect(portrait.displayH).toBe(160);
      }
      const icons = host.images.filter((image) => image.key === 'icons' && !image.destroyed);
      expect(icons.length).toBeGreaterThan(0);
      for (const icon of icons) {
        expect(icon.displayW).toBe(64);
        expect(icon.displayH).toBe(64);
      }
    } finally {
      session.destroy();
    }
  });

  it('SaveScene fits slots, close row and status note', async () => {
    const db = await content();
    const { session, input, audio } = setup(db);
    const scene = new SaveScene();
    const host = attach(scene, session, input, audio);
    try {
      session.mode = 'save';
      host.start();
      expectScreenFits(host);
      const title = host.texts.find((node) => node.text === session.text('save_screen.title'));
      expect(title?.size).toBe(56);
    } finally {
      session.destroy();
    }
  });

  it('PauseScene renders ×4 menu rows and controls page', async () => {
    const db = await content();
    const { session, input, audio } = setup(db);
    const scene = new PauseScene();
    const host = attach(scene, session, input, audio);
    try {
      session.mode = 'pause';
      host.start();
      expectScreenFits(host);
      const view = scene as unknown as { page: string; redraw: (s: Session) => void };
      const resume = host.texts.find((node) => node.text === session.text('pause.resume'));
      expect(resume?.size).toBe(44);
      view.page = 'controls';
      view.redraw(session);
      expectScreenFits(host);
      const controlsTitle = host.texts.find((node) => node.text === session.text('controls.title'));
      expect(controlsTitle?.size).toBe(56);
    } finally {
      session.destroy();
    }
  });

  it('SettingsScene fits all 16 rows inside 1920×1080', async () => {
    const db = await content();
    const { session, input, audio } = setup(db);
    const scene = new SettingsScene();
    const host = attach(scene, session, input, audio);
    try {
      session.mode = 'settings';
      host.start();
      expectScreenFits(host);
      const title = host.texts.find((node) => node.text === session.text('settings.title'));
      expect(title?.size).toBe(48);
    } finally {
      session.destroy();
    }
  });
});
