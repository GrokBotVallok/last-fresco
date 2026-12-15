import type Phaser from 'phaser';
import type { I18nTree } from '../core/schemas';
import { t } from '../core/i18n';
import type { InputAdapter } from './InputAdapter';

const TOUCH_KEY = 'freska-touch';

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

export function labelTouch(tree: I18nTree): void {
  const root = document.getElementById('touch');
  if (!root) return;
  const map: Record<string, string> = {
    look: t(tree, 'touch.look'),
    items: t(tree, 'touch.items'),
    party: t(tree, 'touch.party'),
    menu: t(tree, 'touch.menu'),
    next: t(tree, 'touch.next'),
  };
  for (const [key, text] of Object.entries(map)) {
    const button = root.querySelector(`[data-label="${key}"]`);
    if (button) button.textContent = text;
  }
}

export function mountTouch(input: InputAdapter, unlock: () => void, game: Phaser.Game): void {
  const root = document.getElementById('touch');
  if (!root || root.childElementCount > 0) return;
  root.innerHTML = `
    <div class="pad">
      <button type="button" data-hold="ArrowUp" class="up" aria-label="up">▲</button>
      <button type="button" data-hold="ArrowLeft" class="left" aria-label="left">◀</button>
      <button type="button" data-hold="ArrowDown" class="down" aria-label="down">▼</button>
      <button type="button" data-hold="ArrowRight" class="right" aria-label="right">▶</button>
    </div>
    <div class="acts">
      <button type="button" data-tap="KeyE" data-label="look">Осм</button>
      <button type="button" data-tap="KeyI" data-label="items">Вещи</button>
      <button type="button" data-tap="KeyP" data-label="party">Отряд</button>
      <button type="button" data-tap="Escape" data-label="menu">Меню</button>
      <button type="button" data-tap="TouchConfirm" data-label="next">Дальше</button>
    </div>`;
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
