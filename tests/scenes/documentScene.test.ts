import { describe, expect, it, vi } from 'vitest';
import { Session, type GameLike } from '../../src/core/Session';
import type { ContentDB } from '../../src/core/ContentLoader';
import type { NoteDef } from '../../src/core/schemas';
import {
  DOC_BODY_SIZE,
  DOC_I18N,
  DOC_LINE_H,
  DOC_NOTE_TEXT_COLOR,
  DOC_SCROLLBAR_FILL,
  DOC_TRUTH_BORDER_COLOR,
  DOC_TRUTH_BORDER_W,
  FRESCO_COLUMN_W,
  FRESCO_COLUMN_X,
  FRESCO_H,
  FRESCO_REVEALED_IMAGES,
  FRESCO_W,
  FRESCO_X,
  FRESCO_Y,
  NOTE_H,
  NOTE_TEXT_X,
  NOTE_TEXT_Y,
  NOTE_W,
  NOTE_X,
  NOTE_Y,
  SCROLLBAR_W,
} from '../../src/documentConfig';
import { DocumentScene } from '../../src/scenes/DocumentScene';
import { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { INK } from '../../src/ui/theme';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

interface TextStyle {
  fontSize?: string;
  color?: string;
  wordWrap?: { width: number };
}

interface TextNode {
  x: number;
  y: number;
  value: string;
  style: TextStyle;
  width: number;
  height: number;
  destroyed: boolean;
  setOrigin: () => TextNode;
  destroy: () => void;
}

interface ImageNode {
  x: number;
  y: number;
  key: string;
  displayW: number;
  displayH: number;
  destroyed: boolean;
  setOrigin: () => ImageNode;
  setDisplaySize: (w: number, h: number) => ImageNode;
  destroy: () => void;
}

interface RectNode {
  x: number;
  y: number;
  w: number;
  h: number;
  color?: number;
}

interface StrokeNode {
  x: number;
  y: number;
  w: number;
  h: number;
  color?: number;
  width?: number;
  alpha?: number;
  owner: { destroyed: boolean };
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

interface RectChain {
  fillStyle: (color: number, alpha?: number) => RectChain;
  fillRect: (x: number, y: number, w: number, h: number) => RectChain;
  lineStyle: (width: number, color: number, alpha?: number) => RectChain;
  strokeRect: (x: number, y: number, w: number, h: number) => RectChain;
  setOrigin: () => RectChain;
  setInteractive: () => RectChain;
  on: () => RectChain;
  destroy: () => void;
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

function words(prefix: string, count = 80): string {
  return Array.from({ length: count }, (_item, index) => `${prefix}${String(index).padStart(2, '0')}`).join(' ');
}

async function documentDb(options: {
  kind: 'note' | 'fresco';
  id?: string;
  truth?: 0 | 1;
  revealedKey?: string;
  revealedBody?: string;
}): Promise<ContentDB> {
  const base = await content();
  const id = options.id ?? (options.kind === 'note' ? 'note_01' : 'fresco_01');
  const note: NoteDef = {
    id,
    kind: options.kind,
    titleKey: `note.${id}.title`,
    bodyKey: `note.${id}.${options.revealedKey ? 'body_unrevealed' : 'body'}`,
    truth: options.truth ?? 1,
    ...(options.revealedKey ? { revealedKey: options.revealedKey } : {}),
  };
  const noteText: Record<string, string> = {
    title: 'Title',
    body: words(id),
    caption: 'Caption',
  };
  if (options.revealedKey) {
    noteText.body_unrevealed = words(`${id}-hidden`, 20);
    noteText.revealed = options.revealedBody ?? words(`${id}-revealed`, 20);
  }
  return {
    ...base,
    notes: [note],
    i18n: {
      ...base.i18n,
      note: { [id]: noteText },
      ui: {
        document_note: 'Записка',
        document_fresco: 'Фреска',
        document_added: 'Добавлено в журнал',
        truth_plus: 'Правда +1',
        close: 'Закрыть',
        apply_hint: 'E/Enter/Z — применить · Esc/X — закрыть',
      },
    },
  };
}

function attachScene(session: Session): {
  scene: DocumentScene;
  texts: TextNode[];
  images: ImageNode[];
  rects: RectNode[];
  strokes: StrokeNode[];
  liveStrokes: () => StrokeNode[];
  zones: ZoneNode[];
} {
  const texts: TextNode[] = [];
  const images: ImageNode[] = [];
  const rects: RectNode[] = [];
  const strokes: StrokeNode[] = [];
  const zones: ZoneNode[] = [];
  const registry = new Map<string, unknown>([
    ['session', session],
    ['content', session.content],
    ['i18n', session.content.i18n],
    ['input', new InputAdapter()],
    ['audio', new AudioBus()],
  ]);
  const scene = new DocumentScene();
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: (color: string) => void } };
    registry: { get: (key: string) => unknown; set: (key: string, value: unknown) => void };
    events: { once: (event: string, fn: () => void) => void };
    textures: { exists: (key: string) => boolean };
    scene: { stop: () => void };
    add: {
      text: (x: number, y: number, value: string, style?: TextStyle) => TextNode;
      graphics: () => RectChain;
      image: (x: number, y: number, key: string) => ImageNode;
      zone: (x: number, y: number, w: number, h: number) => ZoneNode;
    };
  };
  host.cameras = { main: { setBackgroundColor: () => undefined } };
  host.registry = {
    get: (key) => registry.get(key),
    set: (key, value) => {
      registry.set(key, value);
    },
  };
  host.events = { once: () => undefined };
  host.textures = { exists: () => true };
  host.scene = { stop: () => undefined };
  const makeGraphics = (): RectChain => {
    let fill: number | undefined;
    let lineWidth: number | undefined;
    let lineColor: number | undefined;
    let lineAlpha: number | undefined;
    const owner = { destroyed: false };
    const chain: RectChain = {
      fillStyle: (next) => {
        fill = next;
        return chain;
      },
      fillRect: (x, y, w, h) => {
        rects.push({ x, y, w, h, color: fill });
        return chain;
      },
      lineStyle: (width, color, alpha) => {
        lineWidth = width;
        lineColor = color;
        lineAlpha = alpha;
        return chain;
      },
      strokeRect: (x, y, w, h) => {
        strokes.push({ x, y, w, h, color: lineColor, width: lineWidth, alpha: lineAlpha, owner });
        return chain;
      },
      setOrigin: () => chain,
      setInteractive: () => chain,
      on: () => chain,
      destroy: () => {
        owner.destroyed = true;
      },
    };
    return chain;
  };
  host.add = {
    text: (x, y, value, style = {}) => {
      const size = Number.parseFloat(style.fontSize ?? '16');
      const lineH = Math.round(size * 1.2);
      const charW = size * 0.5;
      const wrapWidth = style.wordWrap?.width;
      const lines = value.split('\n').reduce((total, paragraph) => {
        if (!wrapWidth) return total + 1;
        const perLine = Math.max(1, Math.floor(wrapWidth / charW));
        return total + Math.max(1, Math.ceil(paragraph.length / perLine));
      }, 0);
      const node: TextNode = {
        x,
        y,
        value,
        style,
        width: Math.max(8, value.length * charW),
        height: lines * lineH,
        destroyed: false,
        setOrigin: () => node,
        destroy: () => {
          node.destroyed = true;
        },
      };
      texts.push(node);
      return node;
    },
    graphics: makeGraphics,
    image: (x, y, key) => {
      const node: ImageNode = {
        x,
        y,
        key,
        displayW: 0,
        displayH: 0,
        destroyed: false,
        setOrigin: () => node,
        setDisplaySize: (w, h) => {
          node.displayW = w;
          node.displayH = h;
          return node;
        },
        destroy: () => {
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
  return {
    scene,
    texts,
    images,
    rects,
    strokes,
    liveStrokes: () => strokes.filter((stroke) => !stroke.owner.destroyed),
    zones,
  };
}

function liveTexts(texts: TextNode[]): TextNode[] {
  return texts.filter((entry) => !entry.destroyed);
}

describe('DocumentScene ×4 rendering (#50)', () => {
  it('shows a note with ×4 body text, scrollbar and working scroll', async () => {
    const db = await documentDb({ kind: 'note' });
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'doc';
    session.doc = { kind: 'note', id: 'note_01', revealed: false, firstRead: true };
    const host = attachScene(session);
    try {
      host.scene.create();
      const image = host.images.find((entry) => !entry.destroyed && entry.key === 'note_01');
      expect(image).toMatchObject({ x: NOTE_X, y: NOTE_Y, displayW: NOTE_W, displayH: NOTE_H });
      expect(image?.displayW).toBe(640);
      expect(image?.displayH).toBe(800);

      const bodyLines = () =>
        liveTexts(host.texts).filter(
          (entry) => entry.style.fontSize === `${DOC_BODY_SIZE}px` && entry.style.color === DOC_NOTE_TEXT_COLOR,
        );
      const firstPage = bodyLines();
      expect(firstPage.length).toBeGreaterThan(1);
      expect(firstPage[0]?.x).toBe(NOTE_TEXT_X);
      expect(firstPage[0]?.y).toBe(NOTE_TEXT_Y);
      expect(firstPage[0]?.style.fontSize).toBe('40px');
      expect((firstPage[1]?.y ?? 0) - (firstPage[0]?.y ?? 0)).toBe(DOC_LINE_H);
      expect((firstPage[1]?.y ?? 0) - (firstPage[0]?.y ?? 0)).toBe(48);

      const scrollbar = host.rects.find((rect) => rect.w === SCROLLBAR_W && rect.color === DOC_SCROLLBAR_FILL);
      expect(scrollbar?.w).toBe(8);

      const before = firstPage[0]?.value;
      session.handleKey('ArrowDown');
      const nextPage = bodyLines();
      expect(nextPage[0]?.value).not.toBe(before);
      expect(nextPage[0]?.y).toBe(NOTE_TEXT_Y);
    } finally {
      session.destroy();
    }
  });

  it('shows a fresco centred with ×4 text and scrollbar', async () => {
    const db = await documentDb({ kind: 'fresco' });
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'doc';
    session.doc = { kind: 'fresco', id: 'fresco_01', revealed: false, firstRead: true };
    const host = attachScene(session);
    try {
      host.scene.create();
      const image = host.images.find((entry) => !entry.destroyed && entry.key === 'fresco_01');
      expect(image).toMatchObject({ x: FRESCO_X, y: FRESCO_Y, displayW: FRESCO_W, displayH: FRESCO_H });
      expect(image?.displayW).toBe(1280);
      expect(image?.displayH).toBe(720);

      const bodyLines = liveTexts(host.texts).filter(
        (entry) => entry.style.fontSize === `${DOC_BODY_SIZE}px` && entry.style.color === INK,
      );
      expect(bodyLines.length).toBeGreaterThan(0);
      expect(bodyLines[0]?.style.fontSize).toBe('40px');
      expect(bodyLines[0]?.x).toBe(FRESCO_COLUMN_X);
      expect(bodyLines[0]?.style.wordWrap?.width).toBe(FRESCO_COLUMN_W);

      const scrollbar = host.rects.find((rect) => rect.w === SCROLLBAR_W && rect.color === DOC_SCROLLBAR_FILL);
      expect(scrollbar?.w).toBe(8);
    } finally {
      session.destroy();
    }
  });

  it('closes/applies the document from the close zone and confirm/cancel keys', async () => {
    const db = await documentDb({ kind: 'note' });
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'doc';
    session.doc = { kind: 'note', id: 'note_01', revealed: false, firstRead: true };
    const host = attachScene(session);
    const complete = vi.spyOn(session, 'completeDoc');
    try {
      host.scene.create();
      expect(liveTexts(host.texts).some((entry) => entry.value === session.text(DOC_I18N.close))).toBe(true);
      expect(liveTexts(host.texts).some((entry) => entry.value === session.text(DOC_I18N.applyHint))).toBe(true);

      const closeZone = host.zones.find((zone) => !zone.destroyed && zone.interactive);
      expect(closeZone?.handlers.has('pointerdown')).toBe(true);
      closeZone?.handlers.get('pointerdown')?.();
      expect(complete).toHaveBeenCalledTimes(1);

      session.handleKey('Enter');
      session.handleKey('KeyE');
      expect(complete).toHaveBeenCalledTimes(3);

      session.handleKey('Escape');
      session.handleKey('KeyX');
      expect(complete).toHaveBeenCalledTimes(5);
    } finally {
      complete.mockRestore();
      session.destroy();
    }
  });

  it('shows the truth badge only on the first read of a truth note', async () => {
    const db = await documentDb({ kind: 'note', truth: 1 });
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'doc';
    session.doc = { kind: 'note', id: 'note_01', revealed: false, firstRead: true };
    const host = attachScene(session);
    try {
      const truthBorder = (stroke: StrokeNode) =>
        stroke.color === DOC_TRUTH_BORDER_COLOR && stroke.width === DOC_TRUTH_BORDER_W;
      host.scene.create();
      expect(liveTexts(host.texts).some((entry) => entry.value === session.text(DOC_I18N.truth))).toBe(true);
      expect(host.liveStrokes().some(truthBorder)).toBe(true);

      session.doc = { kind: 'note', id: 'note_01', revealed: false, firstRead: false };
      host.scene.create();
      expect(liveTexts(host.texts).some((entry) => entry.value === session.text(DOC_I18N.truth))).toBe(false);
      expect(host.liveStrokes().some(truthBorder)).toBe(false);
    } finally {
      session.destroy();
    }
  });

  it('uses the revealed fresco_02 texture and revealed body when the fresco is revealed', async () => {
    const db = await documentDb({
      kind: 'fresco',
      id: 'fresco_02',
      revealedKey: 'note.fresco_02.revealed',
      revealedBody: 'revealed-beta revealed-gamma',
    });
    expect(FRESCO_REVEALED_IMAGES.fresco_02).toBe('fresco_02_revealed');
    expect(FRESCO_REVEALED_IMAGES.fresco_04).toBe('fresco_04_revealed');
    expect(FRESCO_REVEALED_IMAGES.fresco_07).toBe('fresco_07_revealed');
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'doc';
    session.doc = { kind: 'fresco', id: 'fresco_02', revealed: false, firstRead: false };
    const host = attachScene(session);
    try {
      host.scene.create();
      expect(host.images.filter((image) => !image.destroyed).map((image) => image.key)).toContain('fresco_02');
      expect(
        liveTexts(host.texts).some((entry) => entry.value.includes('fresco_02-hidden00')),
      ).toBe(true);

      session.doc = { kind: 'fresco', id: 'fresco_02', revealed: true, firstRead: false };
      host.scene.create();
      expect(host.images.filter((image) => !image.destroyed).map((image) => image.key)).toContain(
        FRESCO_REVEALED_IMAGES.fresco_02,
      );
      expect(host.images.filter((image) => !image.destroyed).map((image) => image.key)).toContain(
        'fresco_02_revealed',
      );
      expect(liveTexts(host.texts).some((entry) => entry.value.includes('revealed-beta'))).toBe(true);
    } finally {
      session.destroy();
    }
  });
});
