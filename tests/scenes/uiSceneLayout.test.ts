import { afterEach, describe, expect, it, vi } from 'vitest';
import { HUD_H, HUD_Y, SCREEN_H, SCREEN_W, TOP_BAR_H } from '../../src/core/constants';
import { Session, type GameLike } from '../../src/core/Session';
import { UIScene } from '../../src/scenes/UIScene';
import type { AudioBus } from '../../src/ui/audio';
import { HUD_LAYOUT } from '../../src/ui/hudLayout';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { STRIP_FILL } from '../../src/ui/theme';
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
  destroyed: boolean;
  setOrigin: () => ImageNode;
  setDepth: () => ImageNode;
  setDisplaySize: (w: number, h: number) => ImageNode;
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

interface RectNode {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: number;
  alpha: number;
}

function chainable(graphicsState: { fill: number; alpha: number }, rects: RectNode[]) {
  const node = {
    fillStyle: (fill: number, alpha = 1) => {
      graphicsState.fill = fill;
      graphicsState.alpha = alpha;
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      rects.push({ x, y, w, h, fill: graphicsState.fill, alpha: graphicsState.alpha });
    },
    lineStyle: () => undefined,
    strokeRect: () => undefined,
    setDepth: () => node,
    destroy: () => undefined,
  };
  return node;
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
  images: ImageNode[];
  zones: ZoneNode[];
  rects: RectNode[];
}

function attach(scene: UIScene, session: Session, input: InputAdapter): Recorded {
  const texts: TextNode[] = [];
  const images: ImageNode[] = [];
  const zones: ZoneNode[] = [];
  const rects: RectNode[] = [];
  const services: Record<string, unknown> = {
    session,
    input,
    content: session.content,
    i18n: session.i18n,
    audio: fakeAudio(),
  };
  const host = scene as unknown as {
    cameras: { main: { transparent?: boolean } };
    registry: { get: (key: string) => unknown };
    events: { once: (event: string, fn: () => void) => void };
    textures: { exists: (key: string) => boolean };
    time: { delayedCall: (delay: number, cb: () => void) => void };
    add: {
      text: (
        x: number,
        y: number,
        value: string,
        style?: { color?: string; fontSize?: string; wordWrap?: { width?: number } },
      ) => TextNode;
      graphics: () => ReturnType<typeof chainable>;
      image: (x: number, y: number, key: string, frame?: number) => ImageNode;
      zone: (x: number, y: number, w: number, h: number) => ZoneNode;
    };
  };
  host.cameras = { main: {} };
  host.registry = { get: (key) => services[key] };
  host.events = { once: () => undefined };
  host.textures = { exists: () => true };
  host.time = { delayedCall: () => undefined };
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
    graphics: () => chainable({ fill: 0, alpha: 1 }, rects),
    image: (x, y, key, frame) => {
      const node: ImageNode = {
        x,
        y,
        key,
        frame,
        displayW: null,
        displayH: null,
        destroyed: false,
        setOrigin() {
          return node;
        },
        setDepth() {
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
  };
  return { texts, images, zones, rects };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('UIScene ×4 layout contract (#48)', () => {
  it('scales strips, fonts, portraits and click zones ×4 inside 1920×1080', () => {
    expect(HUD_LAYOUT.topBar.height).toBe(TOP_BAR_H);
    expect(HUD_LAYOUT.topBar.height).toBe(120);
    expect(HUD_LAYOUT.topBar.width).toBe(SCREEN_W);
    expect(HUD_LAYOUT.bottomBar.y).toBe(HUD_Y);
    expect(HUD_LAYOUT.bottomBar.height).toBe(HUD_H);
    expect(HUD_LAYOUT.bottomBar.height).toBe(184);
    expect(HUD_LAYOUT.bottomBar.y).toBe(896);
    expect(HUD_LAYOUT.bottomBar.y + HUD_LAYOUT.bottomBar.height).toBe(SCREEN_H);

    const sizes = [
      HUD_LAYOUT.toast.size,
      HUD_LAYOUT.topBar.title.size,
      HUD_LAYOUT.topBar.room.size,
      HUD_LAYOUT.topBar.member.nameSize,
      HUD_LAYOUT.topBar.member.hpSize,
      HUD_LAYOUT.topBar.member.warningSize,
      HUD_LAYOUT.topBar.switchChip.size,
      HUD_LAYOUT.bottomBar.hint.size,
      HUD_LAYOUT.bottomBar.tutorial.size,
      HUD_LAYOUT.bottomBar.inventoryChip.size,
      HUD_LAYOUT.bottomBar.journalChip.size,
      HUD_LAYOUT.longAction.label.size,
      HUD_LAYOUT.longAction.time.size,
      HUD_LAYOUT.longAction.cancel.size,
      HUD_LAYOUT.longAction.warning.size,
      HUD_LAYOUT.longAction.hint.size,
      HUD_LAYOUT.dialog.speakerSize,
      HUD_LAYOUT.dialog.bodySize,
      HUD_LAYOUT.dialog.next.size,
    ];
    for (const size of sizes) {
      expect(size).toBeGreaterThanOrEqual(32);
      expect(size).toBeLessThanOrEqual(48);
    }
    expect(HUD_LAYOUT.topBar.member.nameSize).toBe(32);
    expect(HUD_LAYOUT.dialog.bodySize).toBe(36);

    expect(HUD_LAYOUT.topBar.member.portraitW).toBe(72);
    expect(HUD_LAYOUT.topBar.member.portraitH).toBe(96);
    expect(HUD_LAYOUT.dialog.portrait.width).toBe(128);
    expect(HUD_LAYOUT.dialog.portrait.height).toBe(160);
    expect(HUD_LAYOUT.dialog.portrait.y).toBeGreaterThanOrEqual(HUD_Y);
    expect(HUD_LAYOUT.dialog.portrait.y + HUD_LAYOUT.dialog.portrait.height).toBeLessThanOrEqual(
      HUD_Y + HUD_H,
    );

    // Click zones are the 480×270 base zones ×4 (context 306×26, I 72×22, J 74×22).
    expect(HUD_LAYOUT.bottomBar.hintZone).toEqual({ x: 16, y: HUD_Y + 8, width: 1224, height: 104 });
    expect(HUD_LAYOUT.bottomBar.inventoryChip.zone).toEqual({
      x: SCREEN_W - 616,
      y: HUD_Y + 72,
      width: 288,
      height: 88,
    });
    expect(HUD_LAYOUT.bottomBar.journalChip.zone).toEqual({
      x: SCREEN_W - 312,
      y: HUD_Y + 72,
      width: 296,
      height: 88,
    });
    expect(HUD_LAYOUT.dialog.zone).toEqual({
      x: 16,
      y: HUD_Y,
      width: SCREEN_W - 32,
      height: HUD_H,
    });
    for (const zone of [
      HUD_LAYOUT.bottomBar.hintZone,
      HUD_LAYOUT.bottomBar.inventoryChip.zone,
      HUD_LAYOUT.bottomBar.journalChip.zone,
      HUD_LAYOUT.dialog.zone,
    ]) {
      expect(zone.x).toBeGreaterThanOrEqual(0);
      expect(zone.y).toBeGreaterThanOrEqual(0);
      expect(zone.x + zone.width).toBeLessThanOrEqual(SCREEN_W);
      expect(zone.y + zone.height).toBeLessThanOrEqual(SCREEN_H);
      expect(zone.height).toBeGreaterThanOrEqual(44);
    }
    expect(HUD_LAYOUT.dialog.x + HUD_LAYOUT.dialog.width).toBeLessThanOrEqual(SCREEN_W);
    expect(HUD_LAYOUT.dialog.y + HUD_LAYOUT.dialog.height).toBeLessThanOrEqual(SCREEN_H);
    expect(HUD_LAYOUT.topBar.member.portraitY).toBe(56);
  });

  it('renders scaled bars, portraits, fonts and interactive zones in explore HUD', async () => {
    const db = await content();
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    const scene = new UIScene();
    const host = attach(scene, session, input);
    try {
      session.mode = 'explore';
      scene.create();

      expect(host.rects).toContainEqual({
        x: 0,
        y: 0,
        w: SCREEN_W,
        h: TOP_BAR_H,
        fill: STRIP_FILL,
        alpha: HUD_LAYOUT.topBar.alpha,
      });
      expect(host.rects).toContainEqual({
        x: 0,
        y: HUD_Y,
        w: SCREEN_W,
        h: HUD_H,
        fill: STRIP_FILL,
        alpha: HUD_LAYOUT.bottomBar.alpha,
      });

      const topPortrait = host.images.find((image) => image.key === 'portraits');
      expect(topPortrait?.displayW).toBe(72);
      expect(topPortrait?.displayH).toBe(96);

      const activeLabel = session.text('party.active', { id: session.groupLabel(session.state.activeGroupId) });
      const title = host.texts.find((entry) => entry.text === activeLabel);
      expect(title?.size).toBe(36);
      const contextHint = host.texts.find((entry) => entry.text.startsWith('E/Enter/Z — '));
      expect(contextHint?.size).toBe(36);
      expect(contextHint?.width).toBe(1200);
      const inventoryChip = host.texts.find((entry) => entry.text === `I ${session.text('ui.inventory')}`);
      expect(inventoryChip?.size).toBe(32);
      const journalChip = host.texts.find((entry) => entry.text === `J ${session.text('ui.journal')}`);
      expect(journalChip?.size).toBe(32);

      expect(host.zones).toHaveLength(3);
      for (const zone of host.zones) {
        expect(zone.interactive).toBe(true);
        // Phaser fires pointerdown for both mouse and touch input.
        expect(zone.handlers.has('pointerdown')).toBe(true);
      }
      expect(host.zones.map((zone) => [zone.x, zone.y, zone.w, zone.h])).toEqual([
        [16, HUD_Y + 8, 1224, 104],
        [SCREEN_W - 616, HUD_Y + 72, 288, 88],
        [SCREEN_W - 312, HUD_Y + 72, 296, 88],
      ]);

      const handleKey = vi.spyOn(session, 'handleKey').mockImplementation(() => undefined);
      for (const zone of host.zones) zone.handlers.get('pointerdown')?.();
      expect(handleKey.mock.calls.map((call) => call[0])).toEqual(['Enter', 'KeyI', 'KeyJ']);
    } finally {
      session.destroy();
    }
  });

  it('renders the dialog strip with a 128×160 portrait, ×4 text and a full-strip click zone', async () => {
    const db = await content();
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), input);
    const scene = new UIScene();
    const host = attach(scene, session, input);
    const view = scene as unknown as { redraw: () => void };
    try {
      session.mode = 'dialog';
      session.line = { speaker: 'Глеб', text: 'Привет', portraitId: 'gleb' };
      session.lineStartedAt = Date.now();
      view.redraw();

      expect(host.rects).toContainEqual({
        x: 16,
        y: HUD_Y,
        w: SCREEN_W - 32,
        h: HUD_H,
        fill: STRIP_FILL,
        alpha: HUD_LAYOUT.dialog.alpha,
      });
      // The dialog portrait is drawn after the HUD member portraits.
      const portrait = host.images.filter((image) => image.key === 'portraits' && !image.destroyed).at(-1);
      expect(portrait).toMatchObject({
        x: 48,
        y: HUD_Y + 12,
        displayW: 128,
        displayH: 160,
      });
      expect((portrait?.y ?? 0) + (portrait?.displayH ?? 0)).toBeLessThanOrEqual(HUD_Y + HUD_H);
      expect((portrait?.y ?? 0) + (portrait?.displayH ?? 0)).toBeLessThanOrEqual(SCREEN_H);

      const speaker = host.texts.find((entry) => entry.text === 'Глеб');
      expect(speaker).toMatchObject({ x: 200, y: HUD_Y + 12, size: 36 });
      const body = host.texts.find((entry) => entry.x === 200 && entry.y === HUD_Y + 56);
      expect(body?.size).toBe(36);
      expect(body?.width).toBe(SCREEN_W - 200 - 64);

      const dialogZone = host.zones.at(-1);
      expect(dialogZone).toMatchObject({
        x: 16,
        y: HUD_Y,
        w: SCREEN_W - 32,
        h: HUD_H,
        interactive: true,
      });
      expect(dialogZone?.handlers.has('pointerdown')).toBe(true);
      const advance = vi.spyOn(session, 'advance').mockImplementation(() => undefined);
      dialogZone?.handlers.get('pointerdown')?.();
      expect(advance).toHaveBeenCalledTimes(1);

      // Without a portrait or speaker the text starts at the ×4 left inset inside the dialog strip.
      session.line = { speaker: '', text: 'Тишина' };
      view.redraw();
      const narration = host.texts.find(
        (entry) =>
          entry.x === HUD_LAYOUT.dialog.textX &&
          entry.y === HUD_LAYOUT.dialog.bodyNoSpeakerY &&
          !entry.destroyed,
      );
      expect(narration?.size).toBe(36);
      expect(narration?.width).toBe(SCREEN_W - HUD_LAYOUT.dialog.textX - 64);
    } finally {
      session.destroy();
    }
  });
});
