import { describe, expect, it, vi } from 'vitest';
import { BOOT_PROGRESS_BORDER, BOOT_PROGRESS_H, BOOT_PROGRESS_W, BOOT_PROGRESS_X, BOOT_PROGRESS_Y } from '../../src/bootConfig';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

import { BootScene } from '../../src/scenes/BootScene';

interface FakeText {
  x: number;
  y: number;
  text: string;
  destroyed: boolean;
  setOrigin: (x: number, y: number) => FakeText;
  setText: (value: string) => FakeText;
  destroy: () => void;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  style: number;
}

function bootHost() {
  const texts: FakeText[] = [];
  const fills: Rect[] = [];
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  let fillStyle = 0;
  let destroyedGraphics = 0;
  const graphics = {
    clear: () => undefined,
    fillStyle: (color: number, _alpha: number) => {
      fillStyle = color;
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      fills.push({ x, y, w, h, style: fillStyle });
    },
    lineStyle: () => undefined,
    strokeRect: () => undefined,
    destroy: () => {
      destroyedGraphics += 1;
    },
  };
  const load = {
    setBaseURL: () => undefined,
    image: () => undefined,
    tilemapTiledJSON: () => undefined,
    spritesheet: () => undefined,
    on: (event: string, fn: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
    },
    off: (event: string, fn: (...args: unknown[]) => void) => {
      const list = listeners.get(event);
      if (!list) return;
      const index = list.indexOf(fn);
      if (index >= 0) list.splice(index, 1);
    },
  };
  const add = {
    graphics: () => graphics,
    text: (x: number, y: number, value: string) => {
      const node: FakeText = {
        x,
        y,
        text: value,
        destroyed: false,
        setOrigin() {
          return node;
        },
        setText(next: string) {
          node.text = next;
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      texts.push(node);
      return node;
    },
  };
  const scene = new BootScene();
  const host = scene as unknown as { load: typeof load; add: typeof add };
  host.load = load;
  host.add = add;
  return {
    scene,
    texts,
    fills,
    listeners,
    destroyedGraphics: () => destroyedGraphics,
    progressHandlers: () => [...(listeners.get('progress') ?? [])] as Array<(value: number) => void>,
  };
}

describe('BootScene loading progress (#63)', () => {
  it('shows the progress bar and updates the fill and label as assets load', () => {
    const host = bootHost();
    host.scene.preload();
    expect(host.progressHandlers()).toHaveLength(1);
    const label = host.texts[0];
    expect(label?.text).toBe('Загрузка 0%');
    expect(label?.destroyed).toBe(false);
    const innerW = BOOT_PROGRESS_W - BOOT_PROGRESS_BORDER * 2;
    const innerH = BOOT_PROGRESS_H - BOOT_PROGRESS_BORDER * 2;

    host.progressHandlers()[0]?.(0.5);
    const filled = host.fills.at(-1);
    expect(filled).toEqual({
      x: BOOT_PROGRESS_X + BOOT_PROGRESS_BORDER,
      y: BOOT_PROGRESS_Y + BOOT_PROGRESS_BORDER,
      w: Math.round(innerW * 0.5),
      h: innerH,
      style: 0xe2b14a,
    });
    expect(label?.text).toBe('Загрузка 50%');

    host.progressHandlers()[0]?.(1);
    expect(host.fills.at(-1)?.w).toBe(innerW);
    expect(label?.text).toBe('Загрузка 100%');
  });

  it('clears the previous progress UI and listener before a repeated preload', () => {
    const host = bootHost();
    host.scene.preload();
    const firstLabel = host.texts[0];
    host.scene.preload();
    expect(firstLabel?.destroyed).toBe(true);
    expect(host.progressHandlers()).toHaveLength(1);
    expect(host.destroyedGraphics()).toBe(1);
    expect(host.texts.filter((entry) => !entry.destroyed)).toHaveLength(1);
  });
});
