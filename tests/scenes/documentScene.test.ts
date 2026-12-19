import { describe, expect, it, vi } from 'vitest';
import { Session, type GameLike } from '../../src/core/Session';
import type { ContentDB } from '../../src/core/ContentLoader';
import type { NoteDef } from '../../src/core/schemas';
import {
  DOC_BODY_SIZE,
  DOC_LINE_H,
  DOC_NOTE_TEXT_COLOR,
  DOC_SCROLLBAR_FILL,
  FRESCO_COLUMN_W,
  FRESCO_COLUMN_X,
  FRESCO_H,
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

interface RectChain {
  fillStyle: (color: number) => RectChain;
  fillRect: (x: number, y: number, w: number, h: number) => RectChain;
  lineStyle: (...args: unknown[]) => RectChain;
  strokeRect: (...args: unknown[]) => RectChain;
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

async function documentDb(kind: 'note' | 'fresco'): Promise<ContentDB> {
  const base = await content();
  const id = kind === 'note' ? 'note_01' : 'fresco_01';
  const words = Array.from({ length: 80 }, (_item, index) => `word${String(index).padStart(2, '0')}`).join(' ');
  const note: NoteDef = {
    id,
    kind,
    titleKey: `note.${id}.title`,
    bodyKey: `note.${id}.body`,
    truth: 1,
  };
  return {
    ...base,
    notes: [note],
    i18n: {
      ...base.i18n,
      note: { [id]: { title: 'Title', body: words, caption: 'Caption' } },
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
} {
  const texts: TextNode[] = [];
  const images: ImageNode[] = [];
  const rects: RectNode[] = [];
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
      zone: () => RectChain;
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
    graphics: () => {
      let color: number | undefined;
      const chain: RectChain = {
        fillStyle: (next) => {
          color = next;
          return chain;
        },
        fillRect: (x, y, w, h) => {
          rects.push({ x, y, w, h, color });
          return chain;
        },
        lineStyle: () => chain,
        strokeRect: () => chain,
        setOrigin: () => chain,
        setInteractive: () => chain,
        on: () => chain,
        destroy: () => undefined,
      };
      return chain;
    },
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
    zone: () => {
      const chain: RectChain = {
        fillStyle: () => chain,
        fillRect: () => chain,
        lineStyle: () => chain,
        strokeRect: () => chain,
        setOrigin: () => chain,
        setInteractive: () => chain,
        on: () => chain,
        destroy: () => undefined,
      };
      return chain;
    },
  };
  return { scene, texts, images, rects };
}

function liveTexts(texts: TextNode[]): TextNode[] {
  return texts.filter((entry) => !entry.destroyed);
}

describe('DocumentScene ×4 rendering (#50)', () => {
  it('shows a note at 640×800 with ×4 body text and working scroll', async () => {
    const db = await documentDb('note');
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'doc';
    session.doc = { kind: 'note', id: 'note_01', revealed: false, firstRead: true };
    const host = attachScene(session);
    try {
      host.scene.create();
      const image = host.images.find((entry) => !entry.destroyed && entry.key === 'note_01');
      expect(image).toBeTruthy();
      expect(image?.x).toBe(NOTE_X);
      expect(image?.y).toBe(NOTE_Y);
      expect(image?.displayW).toBe(NOTE_W);
      expect(image?.displayH).toBe(NOTE_H);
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
      expect((firstPage[1]?.y ?? 0) - (firstPage[0]?.y ?? 0)).toBe(DOC_LINE_H);

      const scrollbar = host.rects.find((rect) => rect.w === SCROLLBAR_W && rect.color === DOC_SCROLLBAR_FILL);
      expect(scrollbar).toBeTruthy();

      const before = firstPage[0]?.value;
      session.handleKey('ArrowDown');
      const nextPage = bodyLines();
      expect(nextPage[0]?.value).not.toBe(before);
      expect(nextPage[0]?.y).toBe(NOTE_TEXT_Y);
    } finally {
      session.destroy();
    }
  });

  it('shows a fresco at 1280×720 centred with ×4 text and scrollbar', async () => {
    const db = await documentDb('fresco');
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'doc';
    session.doc = { kind: 'fresco', id: 'fresco_01', revealed: false, firstRead: true };
    const host = attachScene(session);
    try {
      host.scene.create();
      const image = host.images.find((entry) => !entry.destroyed && entry.key === 'fresco_01');
      expect(image).toBeTruthy();
      expect(image?.x).toBe(FRESCO_X);
      expect(image?.y).toBe(FRESCO_Y);
      expect(image?.displayW).toBe(FRESCO_W);
      expect(image?.displayH).toBe(FRESCO_H);
      expect(image?.displayW).toBe(1280);
      expect(image?.displayH).toBe(720);

      const bodyLines = liveTexts(host.texts).filter(
        (entry) => entry.style.fontSize === `${DOC_BODY_SIZE}px` && entry.style.color === INK,
      );
      expect(bodyLines.length).toBeGreaterThan(0);
      expect(bodyLines[0]?.x).toBe(FRESCO_COLUMN_X);
      expect(bodyLines[0]?.style.wordWrap?.width).toBe(FRESCO_COLUMN_W);

      const scrollbar = host.rects.find((rect) => rect.w === SCROLLBAR_W && rect.color === DOC_SCROLLBAR_FILL);
      expect(scrollbar).toBeTruthy();
    } finally {
      session.destroy();
    }
  });
});
