import type { Dir } from '../core/schemas';

export type MoveKeys = Record<string, Dir>;

/**
 * Keyboard layout used by InputAdapter. Pass a custom layout to support
 * different bindings (for example WASD-only or localised layouts) without
 * touching the input queue or held-key logic.
 */
export interface InputLayout {
  move: MoveKeys;
  /** Key codes whose browser default action should be suppressed. */
  preventDefault: readonly string[];
}

export const DEFAULT_MOVE_KEYS: MoveKeys = {
  ArrowUp: 'n',
  ArrowDown: 's',
  ArrowLeft: 'w',
  ArrowRight: 'e',
  KeyW: 'n',
  KeyS: 's',
  KeyA: 'w',
  KeyD: 'e',
};

export const DEFAULT_INPUT_LAYOUT: InputLayout = {
  move: DEFAULT_MOVE_KEYS,
  preventDefault: [...Object.keys(DEFAULT_MOVE_KEYS), 'Space', 'Tab'],
};

function copyLayout(layout: InputLayout): InputLayout {
  return {
    move: { ...layout.move },
    preventDefault: [...layout.preventDefault],
  };
}

function typingTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Window keyboard plus synthetic presses from the on-screen pad.
 * Arrow keys are held, not queued, so a menu and a walk cannot both eat them.
 * Bindings live in `layout`, so controls can be extended without changing
 * the queue/hold mechanics. No-ops when there is no window, so unit tests can
 * import callers safely.
 */
export class InputAdapter {
  readonly held = new Set<string>();
  lastDir: Dir | null = null;
  layout: InputLayout;
  private queue: string[] = [];
  private onDown = (event: KeyboardEvent) => {
    if (typingTarget(event.target)) return;
    if (event.code in this.layout.move || this.layout.preventDefault.includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    const dir = this.layout.move[event.code];
    if (dir) this.lastDir = dir;
    this.held.add(event.code);
    this.queue.push(event.code);
  };
  private onUp = (event: KeyboardEvent) => {
    this.held.delete(event.code);
  };

  constructor(layout: InputLayout = DEFAULT_INPUT_LAYOUT) {
    this.layout = copyLayout(layout);
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
  }

  setLayout(layout: InputLayout): void {
    this.layout = copyLayout(layout);
  }

  hold(code: string, down: boolean): void {
    const dir = this.layout.move[code];
    if (down) {
      if (dir) this.lastDir = dir;
      this.held.add(code);
      return;
    }
    this.held.delete(code);
  }

  tap(code: string): void {
    this.queue.push(code);
  }

  drain(): string[] {
    const all = this.queue;
    this.queue = [];
    return all;
  }

  /** Direction currently held, following the active layout. */
  currentDir(): Dir | null {
    return heldDir(this.held, this.lastDir, this.layout.move);
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    this.held.clear();
    this.queue = [];
  }
}

export function heldDir(
  held: Set<string>,
  last: Dir | null,
  move: MoveKeys = DEFAULT_MOVE_KEYS,
): Dir | null {
  const active: Dir[] = [];
  for (const code of held) {
    const dir = move[code];
    if (dir && !active.includes(dir)) active.push(dir);
  }
  if (active.length === 0) return null;
  if (last && active.includes(last)) return last;
  return active[0] ?? null;
}
