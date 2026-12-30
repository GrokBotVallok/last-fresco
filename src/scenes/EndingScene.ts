import Phaser from 'phaser';
import type { GameState } from '../core/schemas';
import type { Session } from '../core/Session';
import {
  endingRows,
  endingViewModel,
  epilogueCards,
  epilogueLeadKey,
  type EndingStep,
} from '../ui/endingView';
import { emptyStore, loadAutosave, loadSlot, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { inputOf, sessionMaybe } from '../ui/registry';
import { DANGER, GOLD, HINT_FILL, INK, MUTED, MUTED_FILL, SCREEN_BG, SCREEN_H, SCREEN_W, STRIP_FILL } from '../ui/theme';
import { ENDING_LAYOUT } from '../ui/endingLayout';
import { revealText, textSpeedCps } from '../ui/settings';
import { formatPlayTime } from '../ui/views';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';
import { showTitle } from './flow';

type Page = 'root' | 'load' | 'confirm';

export class EndingScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private page: Page = 'root';
  private step: EndingStep = 'text';
  private cursor = 0;
  private store: SaveStore = emptyStore();
  private note = '';
  private pending: { slot: 0 | 1 | 2 | 'auto'; label: string } | null = null;
  private hover = new HoverCursor();
  /** Epilogue reveal (T4 #130 §4.5): `revealText` + `textSpeed`, instant when cps = 0. */
  private revealStartedAt = 0;
  private revealDone = true;

  constructor() {
    super('Ending');
  }

  create(): void {
    this.page = 'root';
    this.step = 'text';
    this.cursor = 0;
    this.pending = null;
    this.note = '';
    this.revealStartedAt = 0;
    this.revealDone = true;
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
    if (this.page === 'root' && this.step === 'epilogue' && !this.revealDone) this.redraw();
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
    return endingRows(this.step, epilogueCards(session.state, session.content.heroes).length > 0).map((row) => ({
      label: session.text(row.labelKey),
      run: () => {
        if (row.id === 'enter') {
          this.step = 'epilogue';
          this.cursor = 0;
          this.revealStartedAt = Date.now();
          this.revealDone = false;
          return;
        }
        if (row.id === 'open') {
          this.step = 'text';
          this.cursor = 0;
          this.revealDone = true;
          return;
        }
        if (row.id === 'menu') {
          session.toTitle();
          return;
        }
        this.page = 'load';
        this.cursor = 0;
        this.note = '';
        this.loadStore(session);
        this.redraw();
      },
    }));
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
    if (this.page === 'root' && isCancel(code)) {
      // Esc on the epilogue step returns to the ending text; the screen never closes (§2.1).
      if (this.step === 'epilogue') {
        this.step = 'text';
        this.cursor = 0;
        this.revealDone = true;
        this.redraw();
      }
      return;
    }
    if (this.page === 'root' && this.step === 'epilogue' && !this.revealDone && isConfirmOrInteract(code)) {
      // Confirm shows the paragraphs in full; the next press activates the focused row (§4.5).
      this.revealDone = true;
      this.redraw();
      return;
    }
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

  /**
   * Epilogue wall of the five (T4 #130, docs/DESIGN-T4-epilogues.md §4): title in the
   * step-2 size, the lead line, then a 3+2 grid of 192×192 portraits with the fate text.
   * Living heroes keep the `normal` frame, the fallen get the `hurt` frame tinted with
   * `MUTED_FILL` — the state is never colour-only (DESIGN.md §3.1).
   */
  private drawEpilogue(session: Session): void {
    const layout = ENDING_LAYOUT.epilogue;
    const view = endingViewModel(session.state, session.content.endings);
    const cards = epilogueCards(session.state, session.content.heroes);
    const cps = textSpeedCps(session.settings);
    const elapsed = Date.now() - this.revealStartedAt;
    let revealedAll = true;
    const revealed = (text: string): string => {
      const shown = revealText(text, elapsed, cps);
      if (shown !== text) revealedAll = false;
      return shown;
    };
    this.draw.text(layout.title.x, layout.title.y, session.text(view.titleKey), {
      size: layout.title.size,
      color: GOLD,
      width: layout.title.width,
    });
    this.draw.text(layout.lead.x, layout.lead.y, revealed(session.text(epilogueLeadKey(view.endingId))), {
      size: layout.lead.size,
      color: GOLD,
      width: layout.lead.width,
    });
    const grid = layout.grid;
    const card = layout.card;
    cards.forEach((entry, index) => {
      const row = Math.floor(index / grid.cols);
      const col = index % grid.cols;
      const x = grid.firstX + (row === 0 ? 0 : grid.row2OffsetX) + col * (grid.cardW + grid.gapX);
      const y = grid.firstY + row * (grid.cardH + grid.gapY);
      if (this.textures.exists('portraits')) {
        const portrait = this.draw.image(x + card.portrait.offsetX, y + card.portrait.offsetY, 'portraits', entry.frame);
        portrait.setOrigin(0, 0);
        portrait.setDisplaySize(card.portrait.size, card.portrait.size);
        if (!entry.alive) portrait.setTint(MUTED_FILL);
      }
      this.draw.text(x + card.name.offsetX, y + card.name.offsetY, session.text(entry.nameKey), {
        size: card.name.size,
        color: entry.alive ? INK : MUTED,
        align: 'center',
        width: card.name.width,
      });
      entry.textKeys.slice(0, card.text.maxLines).forEach((key, line) => {
        this.draw.text(
          x + card.text.offsetX,
          y + card.text.offsetY + line * card.text.lineH,
          revealed(session.text(key)),
          { size: card.text.size, color: INK, align: 'center', width: card.text.width },
        );
      });
    });
    if (revealedAll) this.revealDone = true;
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
    if (this.page === 'root' && this.step === 'epilogue') {
      this.drawEpilogue(session);
    } else if (this.page === 'root') {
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
