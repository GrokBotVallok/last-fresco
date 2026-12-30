import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAP_H, MAP_W, SCREEN_H, SCREEN_SCALE, SCREEN_W, WORLD_TILE } from '../../src/core/constants';
import { Session, type GameLike } from '../../src/core/Session';
import { DEFAULT_TILESET_MARGIN, DEFAULT_TILESET_SPACING } from '../../src/core/tilemapConfig';
import { EndingScene } from '../../src/scenes/EndingScene';
import { PrototypeEndScene } from '../../src/scenes/PrototypeEndScene';
import { TitleScene } from '../../src/scenes/TitleScene';
import { loadWorldTilemap } from '../../src/scenes/worldTilemap';
import { WarningScene } from '../../src/scenes/WarningScene';
import { killHero } from '../../src/systems/PartySystem';
import type { AudioBus } from '../../src/ui/audio';
import { ENDING_BUTTON_ROWS, ENDING_LAYOUT, EPILOGUE_MAX_LINES } from '../../src/ui/endingLayout';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { PROTOTYPE_END_LAYOUT } from '../../src/ui/prototypeEndLayout';
import { GOLD, HINT_FILL, MUTED_FILL, STRIP_FILL } from '../../src/ui/theme';
import { TITLE_BACKDROP_ALPHA, TITLE_BACKDROP_VIEW, TITLE_LAYOUT, TITLE_PANEL } from '../../src/ui/titleLayout';
import { WARNING_LAYOUT } from '../../src/ui/warningLayout';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor(_config?: unknown) {}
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
  height: number;
  destroyed: boolean;
  setOrigin: (x: number, y: number) => TextNode;
  setY: (y: number) => TextNode;
  destroy: () => void;
}

interface ZoneNode {
  x: number;
  y: number;
  w: number;
  h: number;
  interactive: boolean;
  handlers: Map<string, () => void>;
  destroyed: boolean;
  setOrigin: () => ZoneNode;
  setInteractive: () => ZoneNode;
  on: (event: string, fn: () => void) => ZoneNode;
  destroy: () => void;
}

interface ImageNode {
  x: number;
  y: number;
  key: string;
  frame: number | undefined;
  width: number;
  height: number;
  tint: number | null;
  destroyed: boolean;
  setOrigin: (x: number, y: number) => ImageNode;
  setDisplaySize: (width: number, height: number) => ImageNode;
  setTint: (tint: number) => ImageNode;
  destroy: () => void;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: number;
  alpha: number;
}

interface StrokeRect {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  width: number;
  alpha: number;
}

function chainable(
  state: { fill: number; alpha: number; lineWidth: number; lineColor: number; lineAlpha: number },
  rects: Rect[],
  strokes: StrokeRect[],
) {
  const node = {
    fillStyle: (fill: number, alpha = 1) => {
      state.fill = fill;
      state.alpha = alpha;
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      rects.push({ x, y, w, h, fill: state.fill, alpha: state.alpha });
    },
    lineStyle: (width: number, color: number, alpha = 1) => {
      state.lineWidth = width;
      state.lineColor = color;
      state.lineAlpha = alpha;
    },
    strokeRect: (x: number, y: number, w: number, h: number) => {
      strokes.push({
        x,
        y,
        w,
        h,
        color: state.lineColor,
        width: state.lineWidth,
        alpha: state.lineAlpha,
      });
    },
    setDepth: () => node,
    destroy: () => undefined,
  };
  return node;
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
      data.set(key, value);
    },
  };
}

function fakeGame(): GameLike & { started: string[] } {
  const started: string[] = [];
  return {
    started,
    scene: {
      isActive: () => true,
      isPaused: () => false,
      start: (key: string) => {
        started.push(key);
      },
      stop: () => undefined,
      pause: () => undefined,
      resume: () => undefined,
      bringToTop: () => undefined,
    },
    registry: { set: () => undefined },
  };
}

function fakeAudio(): AudioBus {
  return {
    muted: false,
    unlock: () => undefined,
    loopPlay: () => undefined,
    play: () => undefined,
    stop: () => undefined,
  } as unknown as AudioBus;
}

interface Recorded {
  texts: TextNode[];
  zones: ZoneNode[];
  images: ImageNode[];
  rects: Rect[];
  strokes: StrokeRect[];
  started: string[];
  backgrounds: string[];
}

function attach(
  scene: Phaser.Scene,
  services: Record<string, unknown>,
  options: { tilemap?: boolean } = {},
): Recorded {
  const texts: TextNode[] = [];
  const zones: ZoneNode[] = [];
  const images: ImageNode[] = [];
  const rects: Rect[] = [];
  const strokes: StrokeRect[] = [];
  const started: string[] = [];
  const backgrounds: string[] = [];
  const shutdowns: Array<() => void> = [];
  const game = fakeGame();
  game.scene.start = (key: string) => {
    started.push(key);
  };
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: (color: string) => void } };
    registry: { get: (key: string) => unknown; set: (key: string, value: unknown) => void };
    events: { on: () => void; off: () => void; once: (event: string, fn: () => void) => void };
    add: {
      text: (x: number, y: number, value: string, style?: { color?: string; fontSize?: string; wordWrap?: { width?: number } }) => TextNode;
      graphics: () => ReturnType<typeof chainable>;
      rectangle: (x: number, y: number, w: number, h: number, fill: number, alpha: number) => { destroy: () => void };
      zone: (x: number, y: number, w: number, h: number) => ZoneNode;
      image: (x: number, y: number, key: string, frame?: number) => ImageNode;
    };
    textures: { exists: (key: string) => boolean };
    cache: { tilemap: { exists: () => boolean } };
    make: { tilemap: () => never };
    scene: { isActive: () => boolean; start: (key: string) => void; stop: () => void };
    game: GameLike;
  };
  host.cameras = {
    main: {
      setBackgroundColor: (color: string) => {
        backgrounds.push(color);
      },
    },
  };
  host.registry = {
    get: (key) => services[key],
    set: (key, value) => {
      services[key] = value;
    },
  };
  host.events = {
    on: () => undefined,
    off: () => undefined,
    once: (event, fn) => {
      if (event === 'shutdown') shutdowns.push(fn);
    },
  };
  host.add = {
    text: (x, y, value, style) => {
      const size = Number.parseInt(style?.fontSize ?? '0', 10);
      const node: TextNode = {
        x,
        y,
        text: value,
        size,
        color: style?.color ?? '',
        width: style?.wordWrap?.width ?? 0,
        height: Math.ceil(size * 1.25),
        destroyed: false,
        setOrigin() {
          return node;
        },
        setY(next) {
          node.y = next;
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      texts.push(node);
      return node;
    },
    graphics: () => chainable({ fill: 0, alpha: 1, lineWidth: 0, lineColor: 0, lineAlpha: 1 }, rects, strokes),
    rectangle: (x, y, w, h, fill, alpha) => {
      rects.push({ x, y, w, h, fill, alpha });
      return { destroy: () => undefined };
    },
    zone: (x, y, w, h) => {
      const node: ZoneNode = {
        x,
        y,
        w,
        h,
        interactive: false,
        handlers: new Map(),
        destroyed: false,
        setOrigin() {
          return node;
        },
        setInteractive() {
          node.interactive = true;
          return node;
        },
        on(event, fn) {
          node.handlers.set(event, fn);
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      zones.push(node);
      return node;
    },
    image: (x, y, key, frame) => {
      const node: ImageNode = {
        x,
        y,
        key,
        frame,
        width: 0,
        height: 0,
        tint: null,
        destroyed: false,
        setOrigin() {
          return node;
        },
        setDisplaySize(width, height) {
          node.width = width;
          node.height = height;
          return node;
        },
        setTint(tint) {
          node.tint = tint;
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      images.push(node);
      return node;
    },
  };
  host.textures = { exists: () => true };
  host.cache = { tilemap: { exists: () => options.tilemap === true } };
  host.make = {
    tilemap: () => {
      throw new Error('tilemap should not be built in this test');
    },
  };
  host.scene = {
    isActive: () => true,
    start: (key: string) => {
      started.push(key);
    },
    stop: () => undefined,
  };
  host.game = game;
  (scene as unknown as { shutdownHost?: () => void }).shutdownHost = () => {
    for (const fn of shutdowns.splice(0)) fn();
  };
  return { texts, zones, images, rects, strokes, started, backgrounds };
}

function liveTexts(texts: TextNode[]): TextNode[] {
  return texts.filter((entry) => !entry.destroyed);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('screen scenes ×4 layout configs (#51)', () => {
  const px = (base: number): number => base * SCREEN_SCALE;

  it('scales warning, ending and prototype-end layouts and fits every screen inside the canvas', () => {
    expect(WARNING_LAYOUT.title.size).toBe(px(22));
    expect(WARNING_LAYOUT.body.size).toBe(px(9));
    expect(WARNING_LAYOUT.rows.size).toBe(px(10));
    expect(WARNING_LAYOUT.panel.x).toBe(px(40));
    expect(WARNING_LAYOUT.panel.y).toBe(px(24));

    expect(ENDING_LAYOUT.root.title.size).toBe(px(18));
    expect(ENDING_LAYOUT.root.subtitle.size).toBe(px(12));
    expect(ENDING_LAYOUT.root.body.size).toBe(px(9));
    expect(ENDING_LAYOUT.root.stats.size).toBe(px(8));
    expect(ENDING_LAYOUT.root.buttons.size).toBe(px(10));
    expect(ENDING_LAYOUT.panel.x).toBe(px(14));

    expect(PROTOTYPE_END_LAYOUT.title.size).toBe(px(16));
    expect(PROTOTYPE_END_LAYOUT.root.paragraph1.size).toBe(px(9));
    expect(PROTOTYPE_END_LAYOUT.root.left.truthFullSize).toBe(px(8));
    expect(PROTOTYPE_END_LAYOUT.root.rows.size).toBe(px(10));
    expect(PROTOTYPE_END_LAYOUT.panel.x).toBe(px(14));

    for (const size of [
      WARNING_LAYOUT.title.size,
      WARNING_LAYOUT.body.size,
      WARNING_LAYOUT.rows.size,
      ENDING_LAYOUT.root.title.size,
      ENDING_LAYOUT.root.subtitle.size,
      ENDING_LAYOUT.root.body.size,
      ENDING_LAYOUT.root.stats.size,
      ENDING_LAYOUT.root.buttons.size,
      ENDING_LAYOUT.load.rows.size,
      PROTOTYPE_END_LAYOUT.title.size,
      PROTOTYPE_END_LAYOUT.root.paragraph1.size,
      PROTOTYPE_END_LAYOUT.root.left.titlesSize,
      PROTOTYPE_END_LAYOUT.root.rows.size,
      PROTOTYPE_END_LAYOUT.load.rows.size,
      TITLE_LAYOUT.title.size,
      TITLE_LAYOUT.subtitle.size,
      TITLE_LAYOUT.footer.size,
    ]) {
      expect(size).toBeGreaterThanOrEqual(32);
      expect(size).toBeLessThanOrEqual(96);
    }
    expect(WARNING_LAYOUT.panel.x + WARNING_LAYOUT.panel.width).toBeLessThanOrEqual(SCREEN_W);
    expect(WARNING_LAYOUT.panel.y + WARNING_LAYOUT.panel.height).toBeLessThanOrEqual(SCREEN_H);
    expect(ENDING_LAYOUT.panel.x + ENDING_LAYOUT.panel.width).toBeLessThanOrEqual(SCREEN_W);
    expect(ENDING_LAYOUT.panel.y + ENDING_LAYOUT.panel.height).toBeLessThanOrEqual(SCREEN_H);
    expect(PROTOTYPE_END_LAYOUT.panel.x + PROTOTYPE_END_LAYOUT.panel.width).toBeLessThanOrEqual(SCREEN_W);
    expect(PROTOTYPE_END_LAYOUT.panel.y + PROTOTYPE_END_LAYOUT.panel.height).toBeLessThanOrEqual(SCREEN_H);
    expect(TITLE_PANEL.x + TITLE_PANEL.w).toBeLessThanOrEqual(SCREEN_W);
    expect(TITLE_PANEL.y + TITLE_PANEL.h).toBeLessThanOrEqual(SCREEN_H);
  });
});

describe('WarningScene ×4 (#51)', () => {
  it('renders scaled title/body/buttons and clicks through to settings', async () => {
    const db = await content();
    const input = new InputAdapter();
    const scene = new WarningScene();
    const host = attach(scene, { i18n: db.i18n, input });
    try {
      scene.create();
      expect(host.backgrounds).toEqual(['#0e1116']);
      expect(host.rects).toContainEqual({
        x: 0,
        y: 0,
        w: SCREEN_W,
        h: SCREEN_H,
        fill: STRIP_FILL,
        alpha: WARNING_LAYOUT.backgroundAlpha,
      });
      expect(host.rects).toContainEqual({
        x: WARNING_LAYOUT.panel.x,
        y: WARNING_LAYOUT.panel.y,
        w: WARNING_LAYOUT.panel.width,
        h: WARNING_LAYOUT.panel.height,
        fill: HINT_FILL,
        alpha: WARNING_LAYOUT.panel.alpha,
      });
      const title = liveTexts(host.texts).find((entry) => entry.text === 'warning.title');
      expect(title).toMatchObject({ x: SCREEN_W / 2, y: 160, size: 88, color: GOLD });
      const body = liveTexts(host.texts).find((entry) => entry.text === 'warning.body');
      expect(body).toMatchObject({ x: SCREEN_W / 2, y: 336, size: 36 });
      expect(body?.width).toBe(SCREEN_W - 480);
      const rows = liveTexts(host.texts).filter((entry) => entry.text.startsWith('warning.'));
      const buttons = rows.filter((entry) => entry.text === 'warning.continue' || entry.text === 'warning.accessibility');
      expect(buttons.map((entry) => [entry.y, entry.size])).toEqual([
        [688, 40],
        [800, 40],
      ]);
      expect(host.strokes).toContainEqual({
        x: SCREEN_W / 2 - 480,
        y: 688 - 12,
        w: 960,
        h: 72,
        color: 0xe2b14a,
        width: 8,
        alpha: 1,
      });
      expect(host.zones.map((zone) => [zone.x, zone.y, zone.w, zone.h, zone.interactive])).toEqual([
        [SCREEN_W / 2 - 480, 676, 960, 72, true],
        [SCREEN_W / 2 - 480, 788, 960, 72, true],
      ]);
      expect(host.zones[1]?.handlers.get('pointerdown')).toBeTypeOf('function');
      host.zones[1]?.handlers.get('pointerdown')?.();
      expect(host.started).toEqual(['Settings']);
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
    }
  });

  it.each(['KeyE', 'Enter', 'KeyZ'])('confirms with %s from #65', async (code) => {
    const db = await content();
    vi.stubGlobal('sessionStorage', memoryStorage());
    const input = new InputAdapter();
    const scene = new WarningScene();
    const host = attach(scene, { i18n: db.i18n, input });
    try {
      scene.create();
      input.tap(code);
      scene.update();
      expect(host.started).toEqual(['Title']);
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
    }
  });
});

describe('TitleScene ×4 (#51)', () => {
  it('scales the panel, title, rows and click zones with the world-scale backdrop', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    const db = await content();
    const input = new InputAdapter();
    const scene = new TitleScene();
    const host = attach(scene, { content: db, i18n: db.i18n, input, audio: fakeAudio() });
    try {
      scene.create();
      expect(host.backgrounds).toEqual(['#0e1116']);
      expect(host.rects).toContainEqual({
        x: TITLE_PANEL.x,
        y: TITLE_PANEL.y,
        w: TITLE_PANEL.w,
        h: TITLE_PANEL.h,
        fill: HINT_FILL,
        alpha: TITLE_LAYOUT.panelAlpha,
      });
      const title = liveTexts(host.texts).find((entry) => entry.size === TITLE_LAYOUT.title.size);
      expect(title).toMatchObject({ x: SCREEN_W / 2, y: 112, color: GOLD });
      const subtitle = liveTexts(host.texts).find((entry) => entry.size === TITLE_LAYOUT.subtitle.size);
      expect(subtitle).toMatchObject({ x: SCREEN_W / 2, y: 232 });
      const version = liveTexts(host.texts).find((entry) => entry.text === 'game.version');
      expect(version).toMatchObject({ x: SCREEN_W - 32, y: SCREEN_H - 48, size: 32 });
      expect(host.zones.length).toBe(4);
      for (const zone of host.zones) {
        expect(zone.interactive).toBe(true);
        expect(zone.handlers.has('pointerdown')).toBe(true);
        expect(zone.x).toBeGreaterThanOrEqual(0);
        expect(zone.x + zone.w).toBeLessThanOrEqual(SCREEN_W);
        expect(zone.y).toBeGreaterThanOrEqual(0);
        expect(zone.y + zone.h).toBeLessThanOrEqual(SCREEN_H);
      }
      expect(host.zones.every((zone) => zone.w === TITLE_LAYOUT.row.width)).toBe(true);
      // Open the controls page through a click on the last root row.
      host.zones.at(-1)?.handlers.get('pointerdown')?.();
      const controlsTitle = liveTexts(host.texts).find((entry) => entry.size === TITLE_LAYOUT.controls.title.size);
      expect(controlsTitle).toMatchObject({ x: TITLE_LAYOUT.controls.title.x, y: TITLE_LAYOUT.controls.title.y, color: GOLD });
      expect(liveTexts(host.texts).some((entry) => entry.text === 'controls.move')).toBe(true);
      expect(host.zones.at(-1)?.y).toBe(TITLE_LAYOUT.row.controlsY + TITLE_LAYOUT.row.zoneOffsetY);
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
    }
  });

  it('uses a world-scale (×16 tile) start-room backdrop cropped to the screen centre', () => {
    interface FakeLayer {
      alpha: number;
      setAlpha: (value: number) => FakeLayer;
    }
    const layers: Array<{ name: string; x: number; y: number; alpha: number }> = [];
    const map = {
      setBaseTileSize: vi.fn(),
      addTilesetImage: vi.fn(() => ({ name: 'tiles' })),
      createLayer: (name: string, _tiles: unknown, x: number, y: number): FakeLayer => {
        const layer: FakeLayer = {
          alpha: 1,
          setAlpha(value: number) {
            layer.alpha = value;
            layers.push({ name, x, y, alpha: value });
            return layer;
          },
        };
        return layer;
      },
      destroy: vi.fn(),
    };
    const scene = {
      cache: { tilemap: { exists: () => true } },
      make: { tilemap: () => map },
    };
    const result = loadWorldTilemap(scene as never, 'z1_porch', undefined, TITLE_BACKDROP_ALPHA, {
      x: TITLE_BACKDROP_VIEW.offsetX,
      y: TITLE_BACKDROP_VIEW.offsetY,
    });
    expect(result).toBe(map);
    expect(map.setBaseTileSize).toHaveBeenCalledWith(WORLD_TILE, WORLD_TILE);
    expect(map.addTilesetImage).toHaveBeenCalledWith(
      'mansion',
      'mansion',
      WORLD_TILE,
      WORLD_TILE,
      DEFAULT_TILESET_MARGIN,
      DEFAULT_TILESET_SPACING,
    );
    expect(layers).toEqual([
      { name: 'ground', x: TITLE_BACKDROP_VIEW.offsetX, y: TITLE_BACKDROP_VIEW.offsetY, alpha: TITLE_BACKDROP_ALPHA },
      { name: 'walls', x: TITLE_BACKDROP_VIEW.offsetX, y: TITLE_BACKDROP_VIEW.offsetY, alpha: TITLE_BACKDROP_ALPHA },
    ]);
    expect(TITLE_BACKDROP_VIEW).toEqual({
      offsetX: -(MAP_W * WORLD_TILE - SCREEN_W) / 2,
      offsetY: -(MAP_H * WORLD_TILE - SCREEN_H) / 2,
    });
  });

  it.each(['KeyE', 'Enter', 'KeyZ'])('confirms the root menu with %s while a session is active', async (code) => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    const db = await content();
    const input = new InputAdapter();
    const active = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    const services: Record<string, unknown> = {
      content: db,
      i18n: db.i18n,
      input,
      audio: fakeAudio(),
      session: active,
    };
    const scene = new TitleScene();
    const host = attach(scene, services);
    try {
      scene.create();
      input.tap(code);
      scene.update();
      expect(host.started).toContain('Explore');
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
      (services.session as Session | null)?.destroy();
    }
  });
});

describe('EndingScene ×4 (#51)', () => {
  it('renders scaled ending text/buttons and switches to the load page on click', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    session.mode = 'ending';
    const scene = new EndingScene();
    const host = attach(scene, { session, content: db, i18n: db.i18n, input, audio: fakeAudio() });
    try {
      scene.create();
      expect(host.backgrounds).toEqual(['#0e1116']);
      expect(host.rects).toContainEqual({
        x: ENDING_LAYOUT.panel.x,
        y: ENDING_LAYOUT.panel.y,
        w: ENDING_LAYOUT.panel.width,
        h: ENDING_LAYOUT.panel.height,
        fill: HINT_FILL,
        alpha: ENDING_LAYOUT.panel.alpha,
      });
      const title = liveTexts(host.texts).find((entry) => entry.size === ENDING_LAYOUT.root.title.size);
      expect(title).toMatchObject({ x: ENDING_LAYOUT.root.title.x, y: 88, color: GOLD });
      expect(liveTexts(host.texts).filter((entry) => entry.size === ENDING_LAYOUT.root.stats.size).length).toBe(6);
      expect(host.zones.length).toBe(3);
      expect(host.zones.map((zone) => [zone.x, zone.y, zone.w, zone.h, zone.interactive])).toEqual([
        [240, 920, 480, 72, true],
        [720, 920, 480, 72, true],
        [1200, 920, 480, 72, true],
      ]);
      host.zones[2]?.handlers.get('pointerdown')?.();
      expect(liveTexts(host.texts).some((entry) => entry.y === 184 && entry.size === ENDING_LAYOUT.load.heading.size)).toBe(true);
      const loadRowZones = host.zones.filter((zone) => !zone.destroyed);
      expect(loadRowZones.length).toBeGreaterThan(0);
      for (const zone of loadRowZones) {
        expect(zone.interactive).toBe(true);
        expect(zone.x).toBeGreaterThanOrEqual(0);
        expect(zone.x + zone.w).toBeLessThanOrEqual(SCREEN_W);
        expect(zone.y + zone.h).toBeLessThanOrEqual(SCREEN_H);
        expect(zone.w).toBe(ENDING_LAYOUT.load.rows.zoneWidth);
        expect(zone.h).toBe(ENDING_LAYOUT.load.rows.zoneHeight);
      }
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
      session.destroy();
    }
  });

  it.each(['KeyE', 'Enter', 'KeyZ'])('confirms the menu button with %s while a session is active', async (code) => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    session.mode = 'ending';
    const toTitle = vi.spyOn(session, 'toTitle').mockImplementation(() => undefined);
    const scene = new EndingScene();
    attach(scene, { session, content: db, i18n: db.i18n, input, audio: fakeAudio() });
    try {
      scene.create();
      // Step 1 focus is on «Пятеро» (T4 #130 §2.1): the first press opens the wall.
      input.tap(code);
      scene.update();
      expect(toTitle).not.toHaveBeenCalled();
      // Esc returns to the ending text, the cursor moves to «В меню».
      input.tap('Escape');
      scene.update();
      input.tap('ArrowDown');
      scene.update();
      input.tap(code);
      scene.update();
      expect(toTitle).toHaveBeenCalledTimes(1);
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
      session.destroy();
    }
  });

  it('lays out the epilogue wall of the five as a 3+2 grid inside the panel (T4 #130)', () => {
    const px = (base: number): number => base * SCREEN_SCALE;
    const epilogue = ENDING_LAYOUT.epilogue;
    const contentW = SCREEN_W - px(56);
    const buttons = ENDING_LAYOUT.root.buttons;
    const panelRight = SCREEN_W - px(14);

    expect(ENDING_BUTTON_ROWS).toBe(3);
    expect(epilogue.title.size).toBe(px(12));
    expect(epilogue.lead.size).toBe(px(9));
    expect(epilogue.grid.cols).toBe(3);
    expect(epilogue.grid.rows).toBe(2);

    // Footer: every zone stays inside the panel and the grid clears the zones.
    expect(buttons.firstX - buttons.zoneOffsetX).toBe(px(60));
    expect(buttons.firstX + (ENDING_BUTTON_ROWS - 1) * buttons.stepX + buttons.zoneOffsetX).toBeLessThanOrEqual(panelRight);
    const gridBottom = epilogue.grid.firstY + epilogue.grid.rows * epilogue.grid.cardH + epilogue.grid.gapY;
    expect(gridBottom).toBeLessThan(buttons.y - buttons.zoneOffsetY);

    // Rows: three cards fill the content width exactly; the second row is centred.
    expect(epilogue.grid.cols * epilogue.grid.cardW + (epilogue.grid.cols - 1) * epilogue.grid.gapX).toBe(contentW);
    expect(epilogue.grid.row2OffsetX).toBe((contentW - (2 * epilogue.grid.cardW + epilogue.grid.gapX)) / 2);

    // Vertical stack: title → lead → grid with no overlap.
    expect(epilogue.title.y + epilogue.title.lineH).toBeLessThanOrEqual(epilogue.lead.y);
    expect(epilogue.lead.y + epilogue.lead.lineH).toBeLessThanOrEqual(epilogue.grid.firstY);

    // Card: centred portrait on top, name, then at most two text lines inside cardH.
    expect(epilogue.card.portrait.offsetY).toBe(0);
    expect(epilogue.grid.cardW - epilogue.card.portrait.offsetX * 2).toBe(epilogue.card.portrait.size);
    expect(epilogue.card.text.maxLines).toBe(EPILOGUE_MAX_LINES);
    expect(epilogue.card.text.offsetY).toBe(
      epilogue.card.name.offsetY + epilogue.card.name.lineH + epilogue.card.text.gapY,
    );
    expect(epilogue.card.text.offsetY + epilogue.card.text.maxLines * epilogue.card.text.lineH).toBeLessThanOrEqual(
      epilogue.grid.cardH,
    );
  });

  it('opens the epilogue wall from the footer with five portraits and the lead line (T4 #130)', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    session.mode = 'ending';
    session.state = killHero(session.state, db.heroes[0].id);
    const scene = new EndingScene();
    const host = attach(scene, { session, content: db, i18n: db.i18n, input, audio: fakeAudio() });
    try {
      scene.create();
      input.tap('Enter');
      scene.update();
      const titles = liveTexts(host.texts);
      // The step-2 title uses the smaller size and the lead line follows it.
      expect(titles.some((entry) => entry.size === ENDING_LAYOUT.epilogue.title.size)).toBe(true);
      expect(titles.some((entry) => entry.size === ENDING_LAYOUT.epilogue.lead.size)).toBe(true);
      const portraits = host.images.filter((image) => !image.destroyed);
      expect(portraits.length).toBe(db.heroes.length);
      expect(portraits.every((image) => image.key === 'portraits')).toBe(true);
      expect(portraits.map((image) => image.width)).toEqual(db.heroes.map(() => ENDING_LAYOUT.epilogue.card.portrait.size));
      // Fallen hero: `hurt` frame tinted with MUTED_FILL; the rest stay untinted.
      expect(portraits[0]?.tint).toBe(MUTED_FILL);
      expect(portraits.slice(1).every((image) => image.tint === null)).toBe(true);
      expect(portraits[0]?.frame).not.toBe(portraits[1]?.frame);
      // The footer label reflects the action of the step.
      expect(liveTexts(host.texts).some((entry) => entry.text === session.text('ending.epilogue.open'))).toBe(true);
      input.tap('Escape');
      scene.update();
      expect(liveTexts(host.texts).some((entry) => entry.text === session.text('ending.epilogue.enter'))).toBe(true);
      expect(host.images.filter((image) => !image.destroyed).length).toBe(0);
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
      session.destroy();
    }
  });
});

describe('PrototypeEndScene ×4 (#51)', () => {
  it('renders scaled prototype-end content/buttons and switches to load on click', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    session.mode = 'prototypeEnd';
    const scene = new PrototypeEndScene();
    const host = attach(scene, { session, content: db, i18n: db.i18n, input, audio: fakeAudio() });
    try {
      scene.create();
      expect(host.backgrounds).toEqual(['#0e1116']);
      expect(host.rects).toContainEqual({
        x: PROTOTYPE_END_LAYOUT.panel.x,
        y: PROTOTYPE_END_LAYOUT.panel.y,
        w: PROTOTYPE_END_LAYOUT.panel.width,
        h: PROTOTYPE_END_LAYOUT.panel.height,
        fill: HINT_FILL,
        alpha: PROTOTYPE_END_LAYOUT.panel.alpha,
      });
      const title = liveTexts(host.texts).find((entry) => entry.size === PROTOTYPE_END_LAYOUT.title.size);
      expect(title).toMatchObject({ x: SCREEN_W / 2, y: 72, color: GOLD });
      expect(liveTexts(host.texts).filter((entry) => entry.size === PROTOTYPE_END_LAYOUT.root.statsSize).length).toBeGreaterThanOrEqual(2);
      expect(host.zones.map((zone) => [zone.x, zone.y, zone.w, zone.h, zone.interactive])).toEqual([
        [240, 920, 480, 72, true],
        [800, 920, 480, 72, true],
      ]);
      host.zones[1]?.handlers.get('pointerdown')?.();
      expect(liveTexts(host.texts).some((entry) => entry.y === 184 && entry.size === PROTOTYPE_END_LAYOUT.load.heading.size)).toBe(true);
      const loadRowZones = host.zones.filter((zone) => !zone.destroyed);
      for (const zone of loadRowZones) {
        expect(zone.interactive).toBe(true);
        expect(zone.x).toBeGreaterThanOrEqual(0);
        expect(zone.x + zone.w).toBeLessThanOrEqual(SCREEN_W);
        expect(zone.y + zone.h).toBeLessThanOrEqual(SCREEN_H);
        expect(zone.w).toBe(PROTOTYPE_END_LAYOUT.load.rows.zoneWidth);
        expect(zone.h).toBe(PROTOTYPE_END_LAYOUT.load.rows.zoneHeight);
      }
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
      session.destroy();
    }
  });

  it.each(['KeyE', 'Enter', 'KeyZ'])('confirms the menu button with %s while a session is active', async (code) => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    session.mode = 'prototypeEnd';
    const toTitle = vi.spyOn(session, 'toTitle').mockImplementation(() => undefined);
    const scene = new PrototypeEndScene();
    attach(scene, { session, content: db, i18n: db.i18n, input, audio: fakeAudio() });
    try {
      scene.create();
      input.tap(code);
      scene.update();
      expect(toTitle).toHaveBeenCalledTimes(1);
    } finally {
      (scene as unknown as { shutdownHost?: () => void }).shutdownHost?.();
      session.destroy();
    }
  });
});

