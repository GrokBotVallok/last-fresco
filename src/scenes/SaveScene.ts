import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { emptyStore, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { formatPlayTime } from '../ui/views';
import { DANGER, GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../ui/widgets';

export class SaveScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private confirmSlot: number | null = null;
  private store: SaveStore = emptyStore();
  private note = '';

  constructor() {
    super('Save');
  }

  create(): void {
    this.cursor = 0;
    this.confirmSlot = null;
    this.note = '';
    this.cameras.main.setBackgroundColor('#0e1116');
    const session = sessionOf(this);
    const handler = (code: string) => this.onKey(code, session);
    const offRefresh = session.bus.on('ui:refresh', () => {
      if (this.scene.isActive()) this.redraw(session);
    });
    session.menuKey = handler;
    this.events.once('shutdown', () => {
      offRefresh();
      if (session.menuKey === handler) session.menuKey = null;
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
    if (dir === 'up') this.cursor = (this.cursor + 3) % 4;
    else if (dir === 'down') this.cursor = (this.cursor + 1) % 4;
    else if (isConfirmOrInteract(code)) {
      if (this.cursor === 3) {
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
    g.fillStyle(0x0e1116, 0.72);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 60, 24, SCREEN_W - 120, SCREEN_H - 48, 0x1c232b, 0.98);
    const title = this.draw.text(SCREEN_W / 2, 34, session.text('save_screen.title'), { size: 14, color: GOLD });
    title.setOrigin(0.5, 0);
    for (let index = 0; index < 3; index += 1) {
      const y = 64 + index * 40;
      const label = this.slotLabel(session, index);
      const selected = this.cursor === index;
      panel(g, 78, y, SCREEN_W - 156, 32, selected ? 0x2a3540 : 0x1c232b, 0.95);
      this.draw.text(88, y + 5, label, { size: 9, color: selected ? GOLD : INK, width: SCREEN_W - 200 });
      const action = session.text('save_screen.save');
      this.draw.text(SCREEN_W - 90, y + 10, action, { size: 9, color: selected ? GOLD : MUTED }).setOrigin(1, 0);
      this.draw.zone(78, y, SCREEN_W - 156, 32, () => {
        this.cursor = index;
        this.onKey('Enter', session);
      });
      if (this.confirmSlot === index) {
        this.draw.text(88, y + 19, session.text('save.overwrite'), { size: 8, color: DANGER });
      }
    }
    const closeY = 64 + 3 * 40;
    const closeLabel = session.text('save_screen.close');
    this.draw.text(SCREEN_W / 2, closeY + 8, closeLabel, {
      size: 10,
      color: this.cursor === 3 ? GOLD : INK,
    }).setOrigin(0.5, 0);
    this.draw.zone(SCREEN_W / 2 - 80, closeY, 160, 24, () => {
      this.cursor = 3;
      this.onKey('Enter', session);
    });
    if (this.note) {
      this.draw.text(SCREEN_W / 2, SCREEN_H - 46, this.note, {
        size: 8,
        color: MUTED,
        align: 'center',
        width: SCREEN_W - 160,
      }).setOrigin(0.5, 0);
    }
    this.draw.text(SCREEN_W / 2, SCREEN_H - 30, session.text('ui.close_hint'), {
      size: 8,
      color: MUTED,
    }).setOrigin(0.5, 0);
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
