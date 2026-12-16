import { afterEach, describe, expect, it, vi } from 'vitest';
import { debugFlag, querySeed } from '../../src/scenes/shot';
import { mountDebug } from '../../src/ui/debugPanel';

function stubSearch(search: string): void {
  vi.stubGlobal('window', { location: { search } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('prototype URL modes (?seed and ?debug=1)', () => {
  it('parses ?seed and falls back deterministically for missing or invalid values', () => {
    stubSearch('?seed=42');
    expect(querySeed()).toBe(42);

    stubSearch('?seed=0');
    expect(querySeed()).toBe(0);

    stubSearch('?seed=4294967297');
    expect(querySeed()).toBe(1);

    stubSearch('?seed=-1');
    expect(querySeed()).toBe(4294967295);

    stubSearch('?seed=abc');
    expect(querySeed()).toBe(1);

    stubSearch('');
    const generated = querySeed();
    expect(Number.isInteger(generated)).toBe(true);
    expect(generated).toBeGreaterThanOrEqual(0);
    expect(generated).toBeLessThan(100000);
  });

  it('enables debug flags only when both ?debug=1 and the named flag are set', () => {
    stubSearch('?debug=1&god=1&noenc=1');
    expect(debugFlag('god')).toBe(true);
    expect(debugFlag('noenc')).toBe(true);
    expect(debugFlag('missing')).toBe(false);

    stubSearch('?debug=0&god=1');
    expect(debugFlag('god')).toBe(false);

    stubSearch('?god=1');
    expect(debugFlag('god')).toBe(false);

    stubSearch('?debug=1&god=0');
    expect(debugFlag('god')).toBe(false);
  });

  it('mounts the debug panel only with ?debug=1 and leaves the DOM untouched otherwise', () => {
    const fakeGame = {} as unknown as Parameters<typeof mountDebug>[0];

    const hiddenRoot = { hidden: true, innerHTML: '', querySelectorAll: () => [] as unknown[] };
    stubSearch('?seed=3');
    vi.stubGlobal('document', {
      getElementById: (id: string) => (id === 'debug' ? hiddenRoot : null),
    });
    mountDebug(fakeGame);
    expect(hiddenRoot.hidden).toBe(true);
    expect(hiddenRoot.innerHTML).toBe('');

    const visibleRoot = { hidden: true, innerHTML: '', querySelectorAll: () => [] as unknown[] };
    stubSearch('?debug=1&seed=3');
    vi.stubGlobal('document', {
      getElementById: (id: string) => (id === 'debug' ? visibleRoot : null),
    });
    mountDebug(fakeGame);
    expect(visibleRoot.hidden).toBe(false);
    expect(visibleRoot.innerHTML).toContain('id="debug-panel"');
    expect(visibleRoot.innerHTML).toContain('data-act="god"');
    expect(visibleRoot.innerHTML).toContain('data-act="enc"');
    expect(visibleRoot.innerHTML).toContain('data-act="battle"');
    expect(visibleRoot.innerHTML).toContain('id="debug-warp"');
    expect(visibleRoot.innerHTML).toContain('id="debug-end"');
  });
});
