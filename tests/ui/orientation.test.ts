import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  mountOrientation,
  PORTRAIT_CLASS,
  portraitPausesGame,
  shouldShowPortraitStub,
  type OrientationDocLike,
  type OrientationObserver,
  type OrientationWindowLike,
} from '../../src/ui/orientation';

function fakeWindow(width: number, height: number, coarse: boolean) {
  const listeners = new Map<string, Set<() => void>>();
  const win: OrientationWindowLike & { fire(type: string): void } = {
    innerWidth: width,
    innerHeight: height,
    matchMedia: () => ({ matches: coarse }),
    addEventListener: (type, handler) => {
      const set = listeners.get(type) ?? new Set();
      set.add(handler);
      listeners.set(type, set);
    },
    removeEventListener: (type, handler) => {
      listeners.get(type)?.delete(handler);
    },
    fire: (type) => {
      for (const handler of [...(listeners.get(type) ?? [])]) handler();
    },
  };
  return { win, listeners };
}

function fakeDoc(mode: string) {
  const classes = new Set<string>();
  const doc: OrientationDocLike = {
    body: {
      classList: {
        toggle: (name, force) => {
          if (force === undefined) {
            if (classes.has(name)) classes.delete(name);
            else classes.add(name);
          } else if (force) classes.add(name);
          else classes.delete(name);
          return classes.has(name);
        },
      },
      dataset: { mode },
    },
  };
  return { doc, classes };
}

describe('portrait orientation stub', () => {
  it('shows only on coarse-pointer portrait viewports', () => {
    expect(shouldShowPortraitStub({ width: 390, height: 844, coarse: true })).toBe(true);
    expect(shouldShowPortraitStub({ width: 844, height: 390, coarse: true })).toBe(false);
    expect(shouldShowPortraitStub({ width: 390, height: 844, coarse: false })).toBe(false);
  });

  it('pauses the game everywhere except QTE, where the window keeps running', () => {
    expect(portraitPausesGame(true, 'explore')).toBe(true);
    expect(portraitPausesGame(true, 'battle')).toBe(true);
    expect(portraitPausesGame(true, 'qte')).toBe(false);
    expect(portraitPausesGame(false, 'explore')).toBe(false);
    expect(portraitPausesGame(true, undefined)).toBe(true);
  });

  it('mounts the stub, sleeps the loop, clears input and follows data-mode changes', () => {
    const { doc, classes } = fakeDoc('explore');
    const { win, listeners } = fakeWindow(390, 844, true);
    const sleep = vi.fn();
    const wake = vi.fn();
    const refresh = vi.fn();
    const drain = vi.fn(() => [] as string[]);
    const held = new Set(['ArrowUp']);
    const input = { held, drain };
    const holder = { trigger: () => {} };
    const observer: OrientationObserver = { observe: vi.fn(), disconnect: vi.fn() };
    const dispose = mountOrientation(
      { scale: { refresh }, loop: { sleep, wake } },
      input,
      doc,
      win,
      {
        observerFactory: (onChange) => {
          holder.trigger = onChange;
          return observer;
        },
      },
    );
    expect(classes.has(PORTRAIT_CLASS)).toBe(true);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(wake).not.toHaveBeenCalled();
    expect(held.size).toBe(0);
    expect(drain).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(observer.observe).toHaveBeenCalledWith(doc.body, { attributes: true, attributeFilter: ['data-mode'] });

    doc.body.dataset.mode = 'qte';
    holder.trigger();
    expect(classes.has(PORTRAIT_CLASS)).toBe(true);
    expect(wake).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledTimes(1);

    doc.body.dataset.mode = 'explore';
    held.add('ArrowUp');
    holder.trigger();
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(held.size).toBe(0);

    // Rotate to landscape: stub hides and the sleeping loop wakes up.
    win.innerWidth = 844;
    win.innerHeight = 390;
    win.fire('resize');
    expect(classes.has(PORTRAIT_CLASS)).toBe(false);
    expect(wake).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(4);

    dispose();
    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect([...(listeners.get('resize') ?? [])]).toHaveLength(0);
    expect([...(listeners.get('orientationchange') ?? [])]).toHaveLength(0);
  });

  it('keeps the game loop running on desktop/landscape viewports', () => {
    const { doc, classes } = fakeDoc('explore');
    const { win } = fakeWindow(1440, 900, false);
    const sleep = vi.fn();
    const wake = vi.fn();
    const refresh = vi.fn();
    const dispose = mountOrientation(
      { scale: { refresh }, loop: { sleep, wake } },
      { held: new Set(), drain: () => [] },
      doc,
      win,
      { observerFactory: () => ({ observe: vi.fn(), disconnect: vi.fn() }) },
    );
    expect(classes.has(PORTRAIT_CLASS)).toBe(false);
    expect(sleep).not.toHaveBeenCalled();
    expect(wake).not.toHaveBeenCalled();
    dispose();
  });

  it('hides the stub over QTE in CSS and wires mountOrientation in main', () => {
    const css = readFileSync(path.resolve('src/styles.css'), 'utf8');
    const main = readFileSync(path.resolve('src/main.ts'), 'utf8');
    const html = readFileSync(path.resolve('index.html'), 'utf8');
    expect(css).toMatch(/body\.show-portrait\s+#portrait\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/body\.show-portrait\[data-mode=['"]qte['"]\]\s+#portrait\s*\{[^}]*display:\s*none/);
    expect(main).toContain('mountOrientation(game, input)');
    expect(html).toContain('id="portrait"');
    expect(html).toContain('id="portrait-text"');
  });
});
