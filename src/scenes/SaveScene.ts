import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { SAVE_LAYOUT as L } from '../ui/modalLayout';
import { audioOf, sessionOf } from '../ui/registry';
import { emptyStore, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import {
  DANGER,
  GOLD,
  HINT_FILL,
  INK,
  MUTED,
  SCREEN_H,
  SCREEN_W,
  SELECTED_FILL,
  STRIP_FILL,
  STRIP_FILL_CSS,
} from '../ui/theme';
import { formatPlayTime } from '../ui/views';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../ui/widgets';

export class SaveScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private confirmSlot: number | null = null;
  private store: SaveStore = emptyStore();
  private note = '';
  private hover = new HoverCursor();

  constructor() {
    super('Save');
  }

  create(): void {
    this.cursor = 0;
    this.confirmSlot = null;
    this.note = '';
    this.hover.reset();
    this.cameras.main.setBackgroundColor(STRIP_FILL_CSS);
    const session = sessionOf(this);
    const handler = (code: string) => this.onKey(code, session);
    const offRefresh = session.bus.on('ui:refresh', () => {
      if (this.scene.isActive()) this.redraw(session);
    });
    session.menuKey = handler;
    this.events.once('shutdown', () => {
      offRefresh();
      if (session.menuKey === handler) session.menuKey = null;
      this.hover.reset();
      this.draw.clear();
    });
    this.reload(session);
  }

  private reload(session: Session): void {
    this.note = '';
    try {
      this.store = readStore(localStorage, saveContextFor(session.content));
      if (this.store.errors[0]) this.note = saveErrorMessage(this.store.errors[0]);
    } catch (error) {
      this.store = emptyStore();
      this.note = saveErrorMessage(error);
    }
    this.redraw(session);
  }

  private onKey(code: string, session: Session): void {
    const dir = menuDir(code);
    if (isCancel(code)) {
      if (this.confirmSlot !== null) {
        this.confirmSlot = null;
        this.redraw(session);
      } else {
        session.closeScreen();
      }
      return;
    }
    const rowCount = L.slots.count + 1;
    if (dir === 'up') this.cursor = (this.cursor + rowCount - 1) % rowCount;
    else if (dir === 'down') this.cursor = (this.cursor + 1) % rowCount;
    else if (isConfirmOrInteract(code)) {
      if (this.cursor === L.slots.count) {
        session.closeScreen();
        return;
      }
      const slot = this.cursor as 0 | 1 | 2;
      const occupied = this.store.slots[slot] !== null;
      if (occupied && this.confirmSlot !== slot) {
        this.confirmSlot = slot;
        this.redraw(session);
        return;
      }
      audioOf(this).play('sfx_ui_confirm');
      this.confirmSlot = null;
      if (session.saveTo(slot)) {
        session.closeScreen();
        return;
      }
      this.reload(session);
      return;
    }
    if (this.scene.isActive()) this.redraw(session);
  }

  private slotLabel(session: Session, index: number): string {
    const blob = this.store.slots[index];
    if (!blob) return `${session.text('menu.slot', { n: index + 1 })}: ${session.text('save_screen.empty')}`;
    let when = blob.savedAt;
    try {
      when = new Date(blob.savedAt).toLocaleString('ru-RU');
    } catch {
      /* keep ISO text */
    }
    const time = formatPlayTime(blob.state.playTimeSec);
    return `${session.text('menu.slot', { n: index + 1 })} · ${when} · ${time}`;
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    const title = this.draw.text(L.title.x, L.title.y, session.text('save_screen.title'), {
      size: L.title.size,
      color: GOLD,
    });
    title.setOrigin(0.5, 0);
    const s = L.slots;
    for (let index = 0; index < s.count; index += 1) {
      const y = s.startY + index * s.stepY;
      const label = this.slotLabel(session, index);
      const selected = this.cursor === index;
      const hovered = this.hover.index === index;
      paintHoverChrome(g, s.panelX, y, s.panelWidth, s.panelHeight, hovered);
      panel(g, s.panelX, y, s.panelWidth, s.panelHeight, selected ? SELECTED_FILL : HINT_FILL, s.panelAlpha);
      this.draw.text(s.labelX, y + s.labelOffsetY, `${hoverMarker(hovered, session.settings.contrastFocus)}${label}`, {
        size: s.labelSize,
        color: selected ? GOLD : INK,
        width: s.labelWidth,
      });
      const action = session.text('save_screen.save');
      this.draw
        .text(SCREEN_W - s.actionRight, y + s.actionOffsetY, action, {
          size: s.actionSize,
          color: selected ? GOLD : MUTED,
        })
        .setOrigin(1, 0);
      this.draw.zone(
        s.panelX,
        y,
        s.panelWidth,
        s.panelHeight,
        () => {
          this.cursor = index;
          this.onKey('Enter', session);
        },
        this.hover.bind(index, () => this.redraw(session)),
      );
      if (this.confirmSlot === index) {
        this.draw.text(s.labelX, y + s.overwriteOffsetY, session.text('save.overwrite'), {
          size: s.overwriteSize,
          color: DANGER,
        });
      }
    }
    const closeY = s.startY + L.close.rowIndex * s.stepY;
    const closeLabel = session.text('save_screen.close');
    this.draw
      .text(SCREEN_W / 2, closeY + L.close.labelOffsetY, closeLabel, {
        size: L.close.labelSize,
        color: this.cursor === L.close.rowIndex ? GOLD : INK,
      })
      .setOrigin(0.5, 0);
    paintHoverChrome(
      g,
      SCREEN_W / 2 - L.close.zoneOffsetX,
      closeY,
      L.close.zoneWidth,
      L.close.zoneHeight,
      this.hover.index === L.close.rowIndex,
    );
    this.draw.zone(
      SCREEN_W / 2 - L.close.zoneOffsetX,
      closeY,
      L.close.zoneWidth,
      L.close.zoneHeight,
      () => {
        this.cursor = L.close.rowIndex;
        this.onKey('Enter', session);
      },
      this.hover.bind(L.close.rowIndex, () => this.redraw(session)),
    );
    if (this.note) {
      this.draw.text(L.note.x, L.note.y, this.note, {
        size: L.note.size,
        color: MUTED,
        align: 'center',
        width: L.note.width,
      }).setOrigin(0.5, 0);
    }
    this.draw.text(L.hint.x, L.hint.y, session.text('ui.close_hint'), {
      size: L.hint.size,
      color: MUTED,
    }).setOrigin(0.5, 0);
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
