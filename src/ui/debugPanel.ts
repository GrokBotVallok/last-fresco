import type Phaser from 'phaser';
import type { ContentDB } from '../core/ContentLoader';
import type { Session } from '../core/Session';
import type { I18nTree } from '../core/schemas';
import { t } from '../core/i18n';

function sessionOf(game: Phaser.Game): Session | null {
  return (game.registry.get('session') as Session | null | undefined) ?? null;
}

export function mountDebug(game: Phaser.Game): void {
  if (typeof window === 'undefined') return;
  if (new URLSearchParams(window.location.search).get('debug') !== '1') return;
  const root = document.getElementById('debug');
  if (!root) return;
  root.hidden = false;
  root.innerHTML = `
    <button type="button" id="debug-toggle"></button>
    <div id="debug-panel" hidden>
      <p id="debug-title"></p>
      <button type="button" data-act="god"></button>
      <button type="button" data-act="enc"></button>
      <button type="button" data-act="heal"></button>
      <button type="button" data-act="kill"></button>
      <button type="button" data-act="battle"></button>
      <label><select id="debug-warp"></select></label>
      <button type="button" data-act="warp"></button>
      <label><select id="debug-end"></select></label>
      <button type="button" data-act="ending"></button>
      <pre id="debug-flags"></pre>
      <button type="button" data-act="close"></button>
    </div>`;
  const panel = document.getElementById('debug-panel');
  document.getElementById('debug-toggle')?.addEventListener('click', () => {
    if (!panel) return;
    panel.hidden = !panel.hidden;
    paintFlags(game);
  });
  root.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((button) => {
    button.addEventListener('click', () => {
      const session = sessionOf(game);
      const act = button.dataset.act;
      if (act === 'close') {
        if (panel) panel.hidden = true;
        return;
      }
      if (!session) return;
      if (act === 'god') session.god = !session.god;
      if (act === 'enc') session.noEncounters = !session.noEncounters;
      if (act === 'heal') session.healAll();
      if (act === 'kill') session.killLeader();
      if (act === 'battle') void session.debugBattle();
      if (act === 'warp') {
        const id = (document.getElementById('debug-warp') as HTMLSelectElement | null)?.value;
        if (id) void session.warp(id);
      }
      if (act === 'ending') {
        const id = (document.getElementById('debug-end') as HTMLSelectElement | null)?.value;
        if (id) session.loadTest(id);
      }
      paintFlags(game);
      paintToggles(game);
    });
  });
}

export function bindDebug(content: ContentDB, tree: I18nTree): void {
  const root = document.getElementById('debug');
  if (!root || root.hidden) return;
  const set = (id: string, key: string) => {
    const node = document.getElementById(id);
    if (node) node.textContent = t(tree, key);
  };
  set('debug-toggle', 'debug.open');
  set('debug-title', 'debug.title');
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-act]');
  const keys: Record<string, string> = {
    god: 'debug.god',
    enc: 'debug.no_encounters',
    heal: 'debug.heal',
    kill: 'debug.kill',
    battle: 'debug.battle',
    warp: 'debug.warp',
    ending: 'debug.ending',
    close: 'debug.close',
  };
  buttons.forEach((button) => {
    const key = keys[button.dataset.act ?? ''];
    if (key) button.textContent = t(tree, key);
  });
  const warp = document.getElementById('debug-warp');
  const ending = document.getElementById('debug-end');
  if (warp) {
    warp.innerHTML = content.rooms
      .map((room) => `<option value="${room.id}">${t(tree, room.nameKey)}</option>`)
      .join('');
  }
  if (ending) {
    ending.innerHTML = content.testSaves
      .map((spec) => `<option value="${spec.id}">${t(tree, content.endings.find((item) => item.id === spec.endingId)?.titleKey ?? spec.id)}</option>`)
      .join('');
  }
}

function paintFlags(game: Phaser.Game): void {
  const node = document.getElementById('debug-flags');
  const session = sessionOf(game);
  if (!node || !session) return;
  const flags = Object.entries(session.state.flags)
    .filter(([, on]) => on)
    .map(([key]) => key)
    .join('\n');
  node.textContent = flags;
}

function paintToggles(game: Phaser.Game): void {
  const session = sessionOf(game);
  if (!session) return;
  const god = document.querySelector<HTMLButtonElement>('[data-act="god"]');
  const enc = document.querySelector<HTMLButtonElement>('[data-act="enc"]');
  if (god) god.classList.toggle('on', session.god);
  if (enc) enc.classList.toggle('on', session.noEncounters);
}
