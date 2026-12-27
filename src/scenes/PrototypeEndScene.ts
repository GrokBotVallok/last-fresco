import Phaser from 'phaser';
import type { GameState } from '../core/schemas';
import type { Session } from '../core/Session';
import { emptyStore, loadAutosave, loadSlot, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { inputOf, sessionMaybe } from '../ui/registry';
import { GOLD, HINT_FILL, INK, MUTED, SCREEN_BG, SCREEN_H, SCREEN_W, STRIP_FILL } from '../ui/theme';
import { PROTOTYPE_END_LAYOUT } from '../ui/prototypeEndLayout';
import { prototypeEndModel } from '../ui/views';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';
import { showTitle } from './flow';

type Page = 'root' | 'load' | 'confirm';

export class PrototypeEndScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private page: Page = 'root';
  private cursor = 0;
  private store: SaveStore = emptyStore();
  private note = '';
  private pending: { slot: 0 | 1 | 2 | 'auto'; label: string } | null = null;
  private hover = new HoverCursor();
  private autosaveLine = '';

  constructor() {
    super('PrototypeEnd');
  }

  create(): void {
    this.page = 'root';
    this.cursor = 0;
    this.pending = null;
    this.note = '';
    this.hover.reset();
    this.autosaveLine = '';
    this.cameras.main.setBackgroundColor(SCREEN_BG);
    this.store = emptyStore();
    this.events.once('shutdown', () => {
      this.hover.reset();
      this.draw.clear();
    });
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
      if (isConfirmOrInteract(code) || isCancel(code)) showTitle(this.game);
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
    } else if (isConfirmOrInteract(code)) {
      rows[Math.min(this.cursor, rows.length - 1)]?.run();
      if (!this.scene.isActive()) return;
    }
    this.redraw();
  }

  private redraw(): void {
    this.draw.clear();
    const session = this.session();
    const layout = PROTOTYPE_END_LAYOUT;
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, layout.backgroundAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, layout.panel.x, layout.panel.y, layout.panel.width, layout.panel.height, HINT_FILL, layout.panel.alpha);
    if (!session) return;
    const tutorialHint = session.peekHint();
    if (tutorialHint?.id === 'ui_tut_ending_save') session.ackHint(tutorialHint.id);
    const title = this.draw.text(layout.title.x, layout.title.y, session.text('prototype_end.title'), {
      size: layout.title.size,
      color: GOLD,
    });
    title.setOrigin(0.5, 0);

    if (this.page === 'root') {
      const root = layout.root;
      this.draw.text(root.paragraph1.x, root.paragraph1.y, session.text('prototype_end.p1'), {
        size: root.paragraph1.size,
        color: INK,
        width: root.paragraph1.width,
      });
      this.draw.text(root.paragraph2.x, root.paragraph2.y, session.text('prototype_end.p2'), {
        size: root.paragraph2.size,
        color: INK,
        width: root.paragraph2.width,
      });
      const model = prototypeEndModel(session.state, session.content, session.i18n);
      const colX = root.columns.leftX;
      const col2 = root.columns.rightX;
      let y = root.columns.firstY;
      this.draw.text(colX, y, `${session.text('prototype_end.stats.time')}: ${model.timeText}`, {
        size: root.statsSize,
        color: INK,
      });
      y += root.left.timeStepY;
      this.draw.text(colX, y, model.truthText, { size: root.statsSize, color: INK });
      this.draw.text(colX, y + root.left.truthFullOffsetY, model.truthFullText, {
        size: root.left.truthFullSize,
        color: MUTED,
      });
      y += root.left.notesGapY;
      this.draw.text(colX, y, session.text('prototype_end.stats.notes', { n: model.foundNotes, max: model.totalNotes }), {
        size: root.statsSize,
        color: INK,
      });
      y += root.left.notesStepY;
      this.draw.text(colX, y, model.foundTitles.join(', ') || session.text('ui.nobody'), {
        size: root.left.titlesSize,
        color: MUTED,
        width: root.left.titlesWidth,
      });
      let y2 = root.columns.firstY;
      this.draw.text(
        col2,
        y2,
        `${session.text('prototype_end.stats.survived')}: ${model.survived.join(', ') || session.text('ui.nobody')}`,
        { size: root.statsSize, color: INK, width: root.columns.rightWidth },
      );
      y2 += root.right.stepY;
      this.draw.text(
        col2,
        y2,
        `${session.text('prototype_end.stats.died')}: ${model.died.join(', ') || session.text('ui.nobody')}`,
        { size: root.statsSize, color: MUTED, width: root.columns.rightWidth },
      );
      y2 += root.right.stepY;
      if (model.bossDefeated) {
        this.draw.text(col2, y2, session.text('prototype_end.stats.boss_defeated'), {
          size: root.statsSize,
          color: INK,
          width: root.columns.rightWidth,
        });
      }
      this.loadStore(session);
      const auto = this.store.autosave;
      this.autosaveLine = auto
        ? session.text('prototype_end.autosave', { label: auto.label || auto.savedAt })
        : '';
      if (this.autosaveLine) {
        this.draw.text(colX, y + root.left.notesStepY, this.autosaveLine, {
          size: root.left.titlesSize,
          color: MUTED,
          width: root.left.titlesWidth,
        });
      }
    } else if (this.page === 'confirm' && this.pending) {
      this.draw.text(layout.confirm.text.x, layout.confirm.text.y, `${session.text('menu.confirm_load')}\n${this.pending.label}`, {
        size: layout.confirm.text.size,
        color: INK,
        align: 'center',
        width: layout.confirm.text.width,
      });
    } else if (this.page === 'load') {
      this.draw.text(layout.load.heading.x, layout.load.heading.y, session.text('prototype_end.buttons.load'), {
        size: layout.load.heading.size,
        color: GOLD,
      }).setOrigin(0.5, 0);
    }

    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    if (this.page === 'root') {
      const rowLayout = layout.root.rows;
      rows.forEach((row, index) => {
        const x = rowLayout.firstX + index * rowLayout.stepX;
        const y = rowLayout.y;
        const hovered = this.hover.index === index;
        paintHoverChrome(
          g,
          x - rowLayout.zoneOffsetX,
          y - rowLayout.zoneOffsetY,
          rowLayout.zoneWidth,
          rowLayout.zoneHeight,
          hovered,
        );
        const text = this.draw.text(x, y, `${hoverMarker(hovered, session.settings.contrastFocus)}${row.label}`, {
          size: rowLayout.size,
          color: index === this.cursor ? GOLD : INK,
          align: 'center',
          width: rowLayout.width,
        });
        text.setOrigin(0.5, 0);
        this.draw.zone(
          x - rowLayout.zoneOffsetX,
          y - rowLayout.zoneOffsetY,
          rowLayout.zoneWidth,
          rowLayout.zoneHeight,
          () => {
            this.cursor = index;
            this.onKey('Enter');
          },
          this.hover.bind(index, () => this.redraw()),
        );
      });
    } else {
      const rowLayout = layout.load.rows;
      rows.forEach((row, index) => {
        const y = rowLayout.firstY + index * rowLayout.stepY;
        const hovered = this.hover.index === index;
        paintHoverChrome(
          g,
          rowLayout.zoneX,
          y - rowLayout.zoneOffsetY,
          rowLayout.zoneWidth,
          rowLayout.zoneHeight,
          hovered,
        );
        this.draw.text(rowLayout.x, y, `${hoverMarker(hovered, session.settings.contrastFocus)}${row.label}`, {
          size: rowLayout.size,
          color: index === this.cursor ? GOLD : row.enabled ? INK : MUTED,
          width: rowLayout.width,
        });
        this.draw.zone(
          rowLayout.zoneX,
          y - rowLayout.zoneOffsetY,
          rowLayout.zoneWidth,
          rowLayout.zoneHeight,
          () => {
            this.cursor = index;
            this.onKey('Enter');
          },
          this.hover.bind(index, () => this.redraw()),
        );
      });
    }
    if (this.note) {
      this.draw.text(layout.note.x, SCREEN_H - layout.note.bottomInset, this.note, {
        size: layout.note.size,
        color: MUTED,
        align: 'center',
        width: layout.note.width,
      }).setOrigin(0.5, 0);
    }
  }
}
