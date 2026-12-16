import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_INPUT_LAYOUT,
  DEFAULT_MOVE_KEYS,
  InputAdapter,
  heldDir,
  type InputLayout,
} from '../../src/ui/InputAdapter';

const CUSTOM_LAYOUT: InputLayout = {
  move: { KeyI: 'n', KeyK: 's', KeyJ: 'w', KeyL: 'e' },
  preventDefault: ['KeyI', 'KeyK', 'KeyJ', 'KeyL'],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InputAdapter', () => {
  it('queues synthetic taps and drains them once', () => {
    const input = new InputAdapter();
    input.tap('KeyE');
    input.tap('Enter');
    expect(input.drain()).toEqual(['KeyE', 'Enter']);
    expect(input.drain()).toEqual([]);
  });

  it('tracks held directions with the default layout', () => {
    const input = new InputAdapter();
    input.hold('ArrowUp', true);
    expect(input.lastDir).toBe('n');
    expect(input.currentDir()).toBe('n');
    input.hold('KeyS', true);
    expect(input.currentDir()).toBe('s');
    input.hold('ArrowUp', false);
    input.hold('KeyS', false);
    expect(input.currentDir()).toBeNull();
  });

  it('accepts a custom layout for alternative bindings', () => {
    const input = new InputAdapter(CUSTOM_LAYOUT);
    input.hold('KeyJ', true);
    expect(input.lastDir).toBe('w');
    expect(input.currentDir()).toBe('w');
    input.hold('KeyJ', false);
    input.hold('ArrowUp', true);
    expect(input.currentDir()).toBeNull();

    input.setLayout(DEFAULT_INPUT_LAYOUT);
    expect(input.lastDir).toBe('w');
  });

  it('copies layout maps so callers cannot mutate defaults', () => {
    const input = new InputAdapter();
    input.layout.move.KeyZ = 'e';
    expect(DEFAULT_MOVE_KEYS.KeyZ).toBeUndefined();
    expect(DEFAULT_INPUT_LAYOUT.move.KeyZ).toBeUndefined();
  });

  it('listens to window keyboard events when a window exists', () => {
    const listeners = new Map<string, (event: unknown) => void>();
    const fakeWindow = {
      addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    };
    vi.stubGlobal('window', fakeWindow);
    const input = new InputAdapter(CUSTOM_LAYOUT);
    const keydown = listeners.get('keydown');
    expect(keydown).toBeTypeOf('function');
    const preventDefault = vi.fn();
    keydown?.({ code: 'KeyL', repeat: false, target: null, preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(input.lastDir).toBe('e');
    expect(input.held.has('KeyL')).toBe(true);
    expect(input.drain()).toEqual(['KeyL']);
    listeners.get('keyup')?.({ code: 'KeyL' });
    expect(input.held.has('KeyL')).toBe(false);
    input.destroy();
    expect(listeners.size).toBe(0);
  });
});

describe('heldDir', () => {
  it('prefers the last faced direction when it is still held', () => {
    expect(heldDir(new Set(['KeyA', 'KeyD']), 'e')).toBe('e');
    expect(heldDir(new Set(['KeyA', 'KeyD']), 'n')).toBe('w');
    expect(heldDir(new Set(), 'n')).toBeNull();
  });

  it('supports a layout map argument', () => {
    expect(heldDir(new Set(['KeyI']), null, CUSTOM_LAYOUT.move)).toBe('n');
    expect(heldDir(new Set(['ArrowUp']), null, CUSTOM_LAYOUT.move)).toBeNull();
  });
});
