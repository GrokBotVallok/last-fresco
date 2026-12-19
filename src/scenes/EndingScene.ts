import Phaser from 'phaser';
import type { GameState } from '../core/schemas';
import type { Session } from '../core/Session';
import { resolveEnding } from '../systems/EndingSystem';
import { emptyStore, loadAutosave, loadSlot, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { inputOf, sessionMaybe } from '../ui/registry';
import { DANGER, GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { formatPlayTime } from '../ui/views';
import { DrawList, isCancel, isConfirm, menuDir, panel } from '../ui/widgets';
import { showTitle } from './flow';

type Page = 'root' | 'load' | 'confirm';

export class EndingScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private page: Page = 'root';
  private cursor = 0;
  private store: SaveStore = emptyStore();
  private note = '';
  private pending: { slot: 0 | 1 | 2 | 'auto'; label: string } | null = null;

  constructor() {
    super('Ending');
  }

  create(): void {
    this.page = 'root';
    this.cursor = 0;
    this.pending = null;
    this.note = '';
    this.store = emptyStore();
    this.cameras.main.setBackgroundColor('#0e1116');
    this.events.once('shutdown', () => this.draw.clear());
    this.redraw();
  }

  update(): void {
    for (const code of inputOf(this).drain()) this.onKey(code);
  }

  private session(): Session | null {
    return sessionMaybe(this);
  }

  private loadStore(session: Session): void {
    try {
      this.store = readStore(localStorage, saveContextFor(session.content));
      if (this.store.errors[0]) this.note = saveErrorMessage(this.store.errors[0]);
    } catch (error) {
      this.store = emptyStore();
      this.note = saveErrorMessage(error);
    }
  }

  private rows(): { label: string; run: () => void }[] {
    const session = this.session();
    if (!session) return [];
    if (this.page === 'confirm') {
      return [
        { label: session.text('menu.confirm'), run: () => this.loadPending() },
        { label: session.text('menu.cancel'), run: () => { this.page = 'load'; this.cursor = 0; } },
      ];
    }
    if (this.page === 'load') {
      this.loadStore(session);
      const rows = this.store.slots.map((blob, index) => ({
        label: blob
          ? `${session.text('menu.slot', { n: index + 1 })}: ${blob.label}`
          : `${session.text('menu.slot', { n: index + 1 })}: ${session.text('save_screen.empty')}`,
        run: () => {
          this.pending = { slot: index as 0 | 1 | 2, label: session.text('menu.slot', { n: index + 1 }) };
          this.page = 'confirm';
          this.cursor = 0;
          this.redraw();
        },
      }));
      const auto = this.store.autosave;
      rows.push({
        label: auto
          ? `${session.text('menu.autosave')}: ${auto.label}`
          : `${session.text('menu.autosave')}: ${session.text('save_screen.empty')}`,
        run: () => {
          this.pending = { slot: 'auto', label: session.text('menu.autosave') };
          this.page = 'confirm';
          this.cursor = 0;
          this.redraw();
        },
      });
      rows.push({
        label: session.text('ending.buttons.back'),
        run: () => { this.page = 'root'; this.cursor = 0; },
      });
      return rows;
    }
    return [
      { label: session.text('ending.buttons.menu'), run: () => session.toTitle() },
      {
        label: session.text('ending.buttons.load'),
        run: () => { this.page = 'load'; this.cursor = 0; this.note = ''; this.loadStore(session); this.redraw(); },
      },
    ];
  }

  private loadPending(): void {
    const session = this.session();
    if (!session || !this.pending) return;
    const slot = this.pending.slot;
    let next: GameState | null = null;
    try {
      const context = saveContextFor(session.content);
      next = slot === 'auto' ? loadAutosave(localStorage, context) : loadSlot(localStorage, slot, context);
    } catch (error) {
      this.note = saveErrorMessage(error);
      return;
    }
    if (!next) {
      this.note = session.text('menu.empty');
      return;
    }
    if (!session.loadInto(slot)) return;
    this.scene.stop('UI');
    this.scene.start('Explore');
  }

  private onKey(code: string): void {
    const session = this.session();
    if (!session) {
      if (isConfirm(code) || isCancel(code) || code === 'KeyE') showTitle(this.game);
      return;
    }
    if (this.page !== 'root' && isCancel(code)) {
      this.page = this.page === 'confirm' ? 'load' : 'root';
      this.cursor = 0;
      this.redraw();
      return;
    }
    if (this.page === 'root' && isCancel(code)) return;
    const rows = this.rows();
    if (rows.length <= 0) return;
    const dir = menuDir(code);
    if (dir === 'up' || dir === 'down') {
      this.cursor = dir === 'up' ? (this.cursor - 1 + rows.length) % rows.length : (this.cursor + 1) % rows.length;
    } else if (isConfirm(code) || code === 'KeyE') {
      rows[Math.min(this.cursor, rows.length - 1)]?.run();
      if (!this.scene.isActive()) return;
    }
    this.redraw();
  }

  private redraw(): void {
    this.draw.clear();
    const session = this.session();
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 1);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 14, 10, SCREEN_W - 28, SCREEN_H - 20, 0x1c232b, 0.98);
    if (!session) return;
    const tutorialHint = session.peekHint();
    if (tutorialHint?.id === 'ui_tut_ending_save') session.ackHint(tutorialHint.id);
    if (this.page === 'root') {
      const ending = resolveEnding(session.content.endings, session.state);
      this.draw.text(28, 22, session.text(ending.titleKey), { size: 18, color: GOLD, width: SCREEN_W - 56 });
      this.draw.text(28, 48, session.text('ending.0.p1'), { size: 12, color: DANGER, width: SCREEN_W - 56 });
      let y = 66;
      for (const key of ending.bodyKeys) {
        const line = this.draw.text(28, y, session.text(key), { size: 9, color: INK, width: SCREEN_W - 56 });
        y += line.height + 4;
      }
      const truth = session.state.counters.truth_count ?? 0;
      const order = session.content.heroes;
      const alive = order.filter((def) => session.state.heroes.find((hero) => hero.id === def.id)?.alive);
      const dead = order.filter((def) => !session.state.heroes.find((hero) => hero.id === def.id)?.alive);
      const names = (list: typeof order) =>
        list.length === 0 ? session.text('ending.stats.nobody') : list.map((def) => session.text(def.nameKey)).join(', ');
      const statsY = 100;
      const lines = [
        `${session.text('ending.stats.time')}: ${formatPlayTime(session.state.playTimeSec)}`,
        session.text('ending.stats.truth', { n: truth }),
        session.text('ending.stats.truth_full', { n: truth }),
        `${session.text('ending.stats.survived')}: ${names(alive)}`,
        `${session.text('ending.stats.died')}: ${names(dead)}`,
        session.state.flags.boss_butler_dead === true
          ? session.text('ending.stats.boss_defeated')
          : session.text('ending.stats.boss_not_defeated'),
      ];
      lines.forEach((line, index) => {
        this.draw.text(28, statsY + index * 13, line, { size: 8, color: index === 4 ? MUTED : INK, width: SCREEN_W - 56 });
      });
    } else if (this.page === 'confirm' && this.pending) {
      this.draw.text(28, 60, `${session.text('menu.confirm_load')}\n${this.pending.label}`, {
        size: 10,
        color: INK,
        align: 'center',
        width: SCREEN_W - 56,
      });
    } else {
      this.draw.text(SCREEN_W / 2, 46, session.text('ending.buttons.load'), { size: 10, color: GOLD }).setOrigin(0.5, 0);
    }

    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    if (this.page === 'root') {
      rows.forEach((row, index) => {
        const x = 140 + index * 160;
        const y = 232;
        const text = this.draw.text(x, y, row.label, {
          size: 10,
          color: index === this.cursor ? GOLD : INK,
          align: 'center',
          width: 150,
        });
        text.setOrigin(0.5, 0);
        this.draw.zone(x - 75, y - 2, 150, 18, () => {
          this.cursor = index;
          this.onKey('Enter');
        });
      });
    } else {
      rows.forEach((row, index) => {
        const y = 70 + index * 22;
        this.draw.text(40, y, row.label, {
          size: 9,
          color: index === this.cursor ? GOLD : INK,
          width: SCREEN_W - 80,
        });
        this.draw.zone(30, y - 2, SCREEN_W - 60, 20, () => {
          this.cursor = index;
          this.onKey('Enter');
        });
      });
    }
    if (this.note) {
      this.draw.text(SCREEN_W / 2, SCREEN_H - 24, this.note, {
        size: 8,
        color: MUTED,
        align: 'center',
        width: SCREEN_W - 60,
      }).setOrigin(0.5, 0);
    }
  }
}
