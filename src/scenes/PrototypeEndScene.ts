import Phaser from 'phaser';
import type { GameState } from '../core/schemas';
import type { Session } from '../core/Session';
import { emptyStore, loadAutosave, loadSlot, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { inputOf, sessionMaybe } from '../ui/registry';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { prototypeEndModel } from '../ui/views';
import { DrawList, isCancel, isConfirm, menuDir, panel } from '../ui/widgets';
import { showTitle } from './flow';

type Page = 'root' | 'load' | 'confirm';

export class PrototypeEndScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private page: Page = 'root';
  private cursor = 0;
  private store: SaveStore = emptyStore();
  private note = '';
  private pending: { slot: 0 | 1 | 2 | 'auto'; label: string } | null = null;

  constructor() {
    super('PrototypeEnd');
  }

  create(): void {
    this.page = 'root';
    this.cursor = 0;
    this.pending = null;
    this.note = '';
    this.cameras.main.setBackgroundColor('#0e1116');
    this.store = emptyStore();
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

  private rows(): { label: string; enabled: boolean; run: () => void }[] {
    const session = this.session();
    if (!session) return [];
    if (this.page === 'confirm') {
      return [
        { label: session.text('menu.confirm'), enabled: true, run: () => this.loadPending() },
        { label: session.text('menu.cancel'), enabled: true, run: () => { this.page = 'load'; this.cursor = 0; } },
      ];
    }
    if (this.page === 'load') {
      this.loadStore(session);
      const rows = this.store.slots.map((blob, index) => ({
        label: blob
          ? `${session.text('menu.slot', { n: index + 1 })}: ${blob.label}`
          : `${session.text('menu.slot', { n: index + 1 })}: ${session.text('save_screen.empty')}`,
        enabled: true,
        run: () => this.confirmSlot(index as 0 | 1 | 2, `${session.text('menu.slot', { n: index + 1 })}`),
      }));
      const auto = this.store.autosave;
      rows.push({
        label: auto
          ? `${session.text('menu.autosave')}: ${auto.label}`
          : `${session.text('menu.autosave')}: ${session.text('save_screen.empty')}`,
        enabled: true,
        run: () => this.confirmSlot('auto', session.text('menu.autosave')),
      });
      rows.push({
        label: session.text('prototype_end.buttons.back'),
        enabled: true,
        run: () => { this.page = 'root'; this.cursor = 0; },
      });
      return rows;
    }
    return [
      {
        label: session.text('prototype_end.buttons.menu'),
        enabled: true,
        run: () => session.toTitle(),
      },
      {
        label: session.text('prototype_end.buttons.load'),
        enabled: true,
        run: () => { this.page = 'load'; this.cursor = 0; this.note = ''; this.loadStore(session); this.redraw(); },
      },
    ];
  }

  private confirmSlot(slot: 0 | 1 | 2 | 'auto', label: string): void {
    this.pending = { slot, label };
    this.page = 'confirm';
    this.cursor = 0;
    this.redraw();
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
    const title = this.draw.text(SCREEN_W / 2, 18, session.text('prototype_end.title'), { size: 16, color: GOLD });
    title.setOrigin(0.5, 0);

    if (this.page === 'root') {
      this.draw.text(28, 42, session.text('prototype_end.p1'), { size: 9, color: INK, width: SCREEN_W - 56 });
      this.draw.text(28, 62, session.text('prototype_end.p2'), { size: 9, color: INK, width: SCREEN_W - 56 });
      const model = prototypeEndModel(session.state, session.content, session.i18n);
      const colX = 28;
      const col2 = 250;
      let y = 92;
      this.draw.text(colX, y, `${session.text('prototype_end.stats.time')}: ${model.timeText}`, { size: 9, color: INK });
      y += 16;
      this.draw.text(colX, y, model.truthText, { size: 9, color: INK });
      this.draw.text(colX, y + 11, model.truthFullText, { size: 8, color: MUTED });
      y += 28;
      this.draw.text(colX, y, session.text('prototype_end.stats.notes', { n: model.foundNotes, max: model.totalNotes }), {
        size: 9,
        color: INK,
      });
      y += 12;
      this.draw.text(colX, y, model.foundTitles.join(', ') || session.text('ui.nobody'), {
        size: 8,
        color: MUTED,
        width: 200,
      });
      let y2 = 92;
      this.draw.text(col2, y2, `${session.text('prototype_end.stats.survived')}: ${model.survived.join(', ') || session.text('ui.nobody')}`, {
        size: 9,
        color: INK,
        width: 200,
      });
      y2 += 16;
      this.draw.text(col2, y2, `${session.text('prototype_end.stats.died')}: ${model.died.join(', ') || session.text('ui.nobody')}`, {
        size: 9,
        color: MUTED,
        width: 200,
      });
      y2 += 16;
      if (model.bossDefeated) {
        this.draw.text(col2, y2, session.text('prototype_end.stats.boss_defeated'), { size: 9, color: INK, width: 200 });
      }
    } else if (this.page === 'confirm' && this.pending) {
      this.draw.text(28, 60, `${session.text('menu.confirm_load')}\n${this.pending.label}`, {
        size: 10,
        color: INK,
        align: 'center',
        width: SCREEN_W - 56,
      });
    } else if (this.page === 'load') {
      this.draw.text(SCREEN_W / 2, 46, session.text('prototype_end.buttons.load'), { size: 10, color: GOLD }).setOrigin(0.5, 0);
    }

    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    if (this.page === 'root') {
      rows.forEach((row, index) => {
        const x = 120 + index * 140;
        const y = 232;
        const text = this.draw.text(x, y, row.label, {
          size: 10,
          color: index === this.cursor ? GOLD : INK,
          align: 'center',
          width: 120,
        });
        text.setOrigin(0.5, 0);
        this.draw.zone(x - 60, y - 2, 120, 18, () => {
          this.cursor = index;
          this.onKey('Enter');
        });
      });
    } else {
      rows.forEach((row, index) => {
        const y = 70 + index * 22;
        this.draw.text(40, y, row.label, {
          size: 9,
          color: index === this.cursor ? GOLD : row.enabled ? INK : MUTED,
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
