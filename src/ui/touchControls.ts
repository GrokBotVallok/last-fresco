import type Phaser from 'phaser';
import type { I18nTree } from '../core/schemas';
import { t } from '../core/i18n';
import type { InputAdapter } from './InputAdapter';

const TOUCH_KEY = 'freska-touch';

export interface TouchAction {
  /** Stable data-label used by `labelTouch` and tests. */
  label: string;
  /** Key code sent to InputAdapter.tap. */
  tap: string;
  /** Candidate i18n keys, first existing one wins (new prototype keys first). */
  keys: readonly string[];
  /** Optional visual class (the QTE button is revealed only in qte mode). */
  className?: string;
}

/** Action buttons of the 480x270 prototype touch layout (PLAN §5.1). */
export const TOUCH_ACTIONS: readonly TouchAction[] = [
  { label: 'action', tap: 'Enter', keys: ['touch.action', 'touch.look', 'ui.interact'] },
  { label: 'party', tap: 'Tab', keys: ['touch.party', 'touch.group'] },
  { label: 'inventory', tap: 'KeyI', keys: ['touch.inventory', 'touch.items', 'ui.inventory'] },
  { label: 'journal', tap: 'KeyJ', keys: ['touch.journal', 'ui.notes'] },
  { label: 'map', tap: 'KeyM', keys: ['touch.map'] },
  { label: 'pause', tap: 'Escape', keys: ['touch.pause', 'touch.menu', 'ui.menu'] },
  { label: 'qte', tap: 'TouchConfirm', keys: ['touch.qte'], className: 'qte' },
];

export function touchEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const query = new URLSearchParams(window.location.search).get('touch');
  if (query === '1') return true;
  if (query === '0') return false;
  try {
    const saved = localStorage.getItem(TOUCH_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {
    /* ignore */
  }
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return coarse || window.innerWidth <= 900;
}

export function setTouchEnabled(on: boolean, game: Phaser.Game): void {
  try {
    localStorage.setItem(TOUCH_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
  applyTouch(on, game);
}

export function applyTouch(on: boolean, game: Phaser.Game): void {
  document.body.classList.toggle('show-touch', on);
  const root = document.getElementById('touch');
  if (root) root.hidden = !on;
  game.scale.refresh();
}

function firstText(tree: I18nTree, keys: readonly string[]): string {
  for (const key of keys) {
    const text = t(tree, key);
    if (text !== key && text.length > 0) return text;
  }
  return t(tree, keys[0] ?? '');
}

/** Resolved button captions for the current i18n tree (also exported for tests). */
export function touchLabels(tree: I18nTree): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const action of TOUCH_ACTIONS) labels[action.label] = firstText(tree, action.keys);
  return labels;
}

export function labelTouch(tree: I18nTree): void {
  const root = document.getElementById('touch');
  if (!root) return;
  const labels = touchLabels(tree);
  for (const [label, text] of Object.entries(labels)) {
    const button = root.querySelector(`[data-label="${label}"]`);
    if (!button) continue;
    button.textContent = text;
    button.setAttribute('aria-label', text);
  }
}

export function mountTouch(input: InputAdapter, unlock: () => void, game: Phaser.Game): void {
  const root = document.getElementById('touch');
  if (!root || root.childElementCount > 0) return;
  const actions = TOUCH_ACTIONS.map(
    (action) =>
      `<button type="button" data-tap="${action.tap}" data-label="${action.label}"${
        action.className ? ` class="${action.className}"` : ''
      }></button>`,
  ).join('');
  root.innerHTML = `
    <div class="pad">
      <button type="button" data-hold="ArrowUp" class="up" aria-label="up">▲</button>
      <button type="button" data-hold="ArrowLeft" class="left" aria-label="left">◀</button>
      <button type="button" data-hold="ArrowDown" class="down" aria-label="down">▼</button>
      <button type="button" data-hold="ArrowRight" class="right" aria-label="right">▶</button>
    </div>
    <div class="acts">${actions}</div>`;
  root.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach((button) => {
    const code = button.dataset.hold ?? '';
    const down = (event: Event) => {
      event.preventDefault();
      unlock();
      input.hold(code, true);
    };
    const up = (event: Event) => {
      event.preventDefault();
      input.hold(code, false);
    };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
  });
  root.querySelectorAll<HTMLButtonElement>('[data-tap]').forEach((button) => {
    const code = button.dataset.tap ?? '';
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      unlock();
      input.tap(code);
    });
  });
  applyTouch(touchEnabled(), game);
  window.addEventListener('resize', () => {
    const query = new URLSearchParams(window.location.search).get('touch');
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(TOUCH_KEY);
    } catch {
      saved = null;
    }
    if (query == null && saved == null) applyTouch(touchEnabled(), game);
  });
}
