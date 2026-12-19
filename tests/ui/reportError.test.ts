import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { installErrorReporting, type ErrorOverlayNode, type ErrorReportHost } from '../../src/ui/reportError';

function host(): {
  target: ErrorReportHost;
  overlay: ErrorOverlayNode;
  logs: unknown[][];
  fire(type: 'error' | 'unhandledrejection', event: { error?: unknown; message?: string; reason?: unknown; target?: unknown }): void;
} {
  const overlay: ErrorOverlayNode = { id: 'error-overlay', hidden: true, textContent: '' };
  const logs: unknown[][] = [];
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const target: ErrorReportHost = {
    eventTarget: { kind: 'window' },
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener as (event: unknown) => void);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => {
      listeners.get(type)?.delete(listener as (event: unknown) => void);
    },
    console: { error: (...args: unknown[]) => logs.push(args) },
    document: { getElementById: (id) => (id === 'error-overlay' ? overlay : null) },
  };
  return {
    target,
    overlay,
    logs,
    fire: (type, event) => {
      for (const listener of [...(listeners.get(type) ?? [])]) listener(event);
    },
  };
}

describe('unhandled error reporting', () => {
  it('shows battle.unfinished on the overlay and in the console', () => {
    const page = host();
    const stop = installErrorReporting(page.target);
    const error = new Error('battle.unfinished');
    page.fire('error', { error, message: 'Uncaught Error: battle.unfinished', target: page.target.eventTarget });
    expect(page.overlay.hidden).toBe(false);
    expect(page.overlay.textContent).toContain('battle.unfinished');
    expect(page.logs.some((entry) => entry.includes(error))).toBe(true);

    page.overlay.hidden = true;
    page.fire('unhandledrejection', { reason: new Error('battle.unfinished') });
    expect(page.overlay.hidden).toBe(false);
    expect(page.overlay.textContent).toContain('battle.unfinished');
    stop();
    page.overlay.hidden = true;
    page.fire('error', { error: new Error('after-uninstall'), target: page.target.eventTarget });
    expect(page.overlay.hidden).toBe(true);
  });

  it('ignores resource load errors that are not script exceptions', () => {
    const page = host();
    installErrorReporting(page.target);
    page.fire('error', { message: 'mansion.png', target: { kind: 'image' } });
    expect(page.overlay.hidden).toBe(true);
    expect(page.logs).toHaveLength(0);
  });

  it('is installed from the page shell', () => {
    const main = readFileSync(path.resolve('src/main.ts'), 'utf8');
    const html = readFileSync(path.resolve('index.html'), 'utf8');
    expect(main).toContain('installErrorReporting');
    expect(html).toContain('id="error-overlay"');
  });
});
