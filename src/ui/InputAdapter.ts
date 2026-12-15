import type { Dir } from '../core/schemas';

const MOVE: Record<string, Dir> = {
  ArrowUp: 'n',
  ArrowDown: 's',
  ArrowLeft: 'w',
  ArrowRight: 'e',
  KeyW: 'n',
  KeyS: 's',
  KeyA: 'w',
  KeyD: 'e',
};

function typingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Window keyboard plus synthetic presses from the on-screen pad.
 * Arrow keys are held, not queued, so a menu and a walk cannot both eat them.
 * No-ops when there is no window, so unit tests can import callers safely.
 */
export class InputAdapter {
  readonly held = new Set<string>();
  lastDir: Dir | null = null;
  private queue: string[] = [];
  private onDown = (event: KeyboardEvent) => {
    if (typingTarget(event.target)) return;
    if (event.code in MOVE || event.code === 'Space' || event.code === 'Tab') event.preventDefault();
    if (event.repeat) return;
    const dir = MOVE[event.code];
    if (dir) this.lastDir = dir;
    this.held.add(event.code);
    this.queue.push(event.code);
  };
  private onUp = (event: KeyboardEvent) => {
    this.held.delete(event.code);
  };

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
  }

  hold(code: string, down: boolean): void {
    const dir = MOVE[code];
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

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    this.held.clear();
    this.queue = [];
  }
}

export function heldDir(held: Set<string>, last: Dir | null): Dir | null {
  const active: Dir[] = [];
  for (const code of held) {
    const dir = MOVE[code];
    if (dir && !active.includes(dir)) active.push(dir);
  }
  if (active.length === 0) return null;
  if (last && active.includes(last)) return last;
  return active[0] ?? null;
}
