import Phaser from 'phaser';
import type { GameState } from '../core/schemas';
import type { Session } from '../core/Session';
import { endingViewModel } from '../ui/endingView';
import { emptyStore, loadAutosave, loadSlot, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { inputOf, sessionMaybe } from '../ui/registry';
import { DANGER, GOLD, HINT_FILL, INK, MUTED, SCREEN_BG, SCREEN_H, SCREEN_W, STRIP_FILL } from '../ui/theme';
import { ENDING_LAYOUT } from '../ui/endingLayout';
import { formatPlayTime } from '../ui/views';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';
import { showTitle } from './flow';

type Page = 'root' | 'load' | 'confirm';

export class EndingScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private page: Page = 'root';
  private cursor = 0;
  private store: SaveStore = emptyStore();
  private note = '';
  private pending: { slot: 0 | 1 | 2 | 'auto'; label: string } | null = null;
  private hover = new HoverCursor();

  constructor() {
    super('Ending');
  }

  create(): void {
    this.page = 'root';
    this.cursor = 0;
    this.pending = null;
    this.note = '';
    this.hover.reset();
    this.store = emptyStore();
    this.cameras.main.setBackgroundColor(SCREEN_BG);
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
    const layout = ENDING_LAYOUT;
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, layout.backgroundAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, layout.panel.x, layout.panel.y, layout.panel.width, layout.panel.height, HINT_FILL, layout.panel.alpha);
    if (!session) return;
    const tutorialHint = session.peekHint();
    if (tutorialHint?.id === 'ui_tut_ending_save') session.ackHint(tutorialHint.id);
    if (this.page === 'root') {
      const view = endingViewModel(session.state, session.content.endings);
      const root = layout.root;
      this.draw.text(root.title.x, root.title.y, session.text(view.titleKey), {
        size: root.title.size,
        color: GOLD,
        width: root.title.width,
      });
      const subtitleKey =
        view.endingId === 'ending_0' ? 'ending.0.p1' : (view.extraKeys[0] ?? '');
      if (view.fallback || subtitleKey) {
        this.draw.text(root.subtitle.x, root.subtitle.y, session.text(view.fallback ? 'ending.fallback' : subtitleKey), {
          size: root.subtitle.size,
          color: view.endingId === 'ending_0' ? DANGER : GOLD,
          width: root.subtitle.width,
        });
      }
      let y = root.body.firstY;
      const bodyKeys =
        view.endingId === 'ending_0'
          ? view.bodyKeys
          : [...view.bodyKeys, ...view.extraKeys.filter((key) => key !== subtitleKey)];
      for (const key of bodyKeys) {
        const line = this.draw.text(root.body.x, y, session.text(key), {
          size: root.body.size,
          color: INK,
          width: root.body.width,
        });
        y += line.height + root.body.gapY;
      }
      const truth = session.state.counters.truth_count ?? 0;
      const order = session.content.heroes;
      const alive = order.filter((def) => session.state.heroes.find((hero) => hero.id === def.id)?.alive);
      const dead = order.filter((def) => !session.state.heroes.find((hero) => hero.id === def.id)?.alive);
      const names = (list: typeof order) =>
        list.length === 0 ? session.text('ending.stats.nobody') : list.map((def) => session.text(def.nameKey)).join(', ');
      const lines = [
        `${session.text('ending.stats.time')}: ${formatPlayTime(session.state.playTimeSec)}`,
        ...(session.content.manifest.mode === 'full'
          ? [session.text('ending.stats.truth_max', { n: truth })]
          : [session.text('ending.stats.truth', { n: truth }), session.text('ending.stats.truth_full', { n: truth })]),
        `${session.text('ending.stats.survived')}: ${names(alive)}`,
        `${session.text('ending.stats.died')}: ${names(dead)}`,
        session.content.manifest.mode === 'full'
          ? session.state.flags.boss_seversky_dead === true
            ? session.text('ending.stats.seversky_defeated')
            : session.text('ending.stats.seversky_not_defeated')
          : session.state.flags.boss_butler_dead === true
            ? session.text('ending.stats.boss_defeated')
            : session.text('ending.stats.boss_not_defeated'),
      ];
      lines.forEach((line, index) => {
        this.draw.text(root.stats.x, root.stats.firstY + index * root.stats.stepY, line, {
          size: root.stats.size,
          color: index === (session.content.manifest.mode === 'full' ? root.stats.mutedIndexFull : root.stats.mutedIndex) ? MUTED : INK,
          width: root.stats.width,
        });
      });
    } else if (this.page === 'confirm' && this.pending) {
      this.draw.text(layout.confirm.text.x, layout.confirm.text.y, `${session.text('menu.confirm_load')}\n${this.pending.label}`, {
        size: layout.confirm.text.size,
        color: INK,
        align: 'center',
        width: layout.confirm.text.width,
      });
    } else {
      this.draw.text(layout.load.heading.x, layout.load.heading.y, session.text('ending.buttons.load'), {
        size: layout.load.heading.size,
        color: GOLD,
      }).setOrigin(0.5, 0);
    }

    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    if (this.page === 'root') {
      const buttons = layout.root.buttons;
      rows.forEach((row, index) => {
        const x = buttons.firstX + index * buttons.stepX;
        const y = buttons.y;
        const hovered = this.hover.index === index;
        paintHoverChrome(
          g,
          x - buttons.zoneOffsetX,
          y - buttons.zoneOffsetY,
          buttons.zoneWidth,
          buttons.zoneHeight,
          hovered,
        );
        const contrast = session.settings.contrastFocus;
        const text = this.draw.text(x, y, `${hoverMarker(hovered, contrast)}${row.label}`, {
          size: buttons.size,
          color: index === this.cursor ? GOLD : INK,
          align: 'center',
          width: buttons.width,
        });
        text.setOrigin(0.5, 0);
        this.draw.zone(
          x - buttons.zoneOffsetX,
          y - buttons.zoneOffsetY,
          buttons.zoneWidth,
          buttons.zoneHeight,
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
          color: index === this.cursor ? GOLD : INK,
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
