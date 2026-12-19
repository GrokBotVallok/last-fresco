import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { pauseMenuKeys, type PauseMenuKey } from '../ui/views';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../ui/widgets';

const CONTROL_KEYS = [
  'controls.move',
  'controls.interact',
  'controls.back',
  'controls.switch',
  'controls.groups',
  'controls.inventory',
  'controls.journal',
  'controls.map',
  'controls.qte',
  'controls.battle',
];

interface PauseRow {
  labelKey: string;
  disabled?: boolean;
  run: () => void;
}

export class PauseScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private page: 'root' | 'controls' | 'confirm' = 'root';

  constructor() {
    super('Pause');
  }

  create(): void {
    this.cursor = 0;
    this.page = 'root';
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
    this.redraw(session);
  }

  private rootRow(session: Session, key: PauseMenuKey, mapOpen: boolean): PauseRow {
    if (key === 'resume') return { labelKey: 'pause.resume', run: () => session.closeScreen() };
    if (key === 'inventory') return { labelKey: 'pause.inventory', run: () => void session.openScreen('inventory') };
    if (key === 'journal') return { labelKey: 'pause.journal', run: () => void session.openScreen('journal') };
    if (key === 'map') {
      return {
        labelKey: 'pause.map',
        disabled: !mapOpen,
        run: () => {
          if (!mapOpen) {
            audioOf(this).play('sfx_ui_deny');
            session.toast(session.text('ui.map_unavailable'));
            return;
          }
          void session.openScreen('map');
        },
      };
    }
    if (key === 'settings') return { labelKey: 'pause.settings', run: () => session.openSettings('pause') };
    if (key === 'controls') return { labelKey: 'pause.controls', run: () => { this.page = 'controls'; this.cursor = 0; } };
    return { labelKey: 'pause.to_title', run: () => { this.page = 'confirm'; this.cursor = 0; } };
  }

  private rows(session: Session): PauseRow[] {
    if (this.page === 'controls') {
      return [{ labelKey: 'pause.close', run: () => { this.page = 'root'; this.cursor = 0; } }];
    }
    if (this.page === 'confirm') {
      return [
        { labelKey: 'menu.confirm', run: () => session.toTitle() },
        { labelKey: 'menu.cancel', run: () => { this.page = 'root'; this.cursor = 0; } },
      ];
    }
    const mapOpen = session.state.flags.map_opened === true;
    return pauseMenuKeys(session.isBattlePause()).map((key) => this.rootRow(session, key, mapOpen));
  }

  private onKey(code: string, session: Session): void {
    if (this.page === 'controls' && isCancel(code)) {
      this.page = 'root';
      this.cursor = 0;
      this.redraw(session);
      return;
    }
    if (this.page === 'confirm' && isCancel(code)) {
      this.page = 'root';
      this.cursor = 0;
      this.redraw(session);
      return;
    }
    const rows = this.rows(session);
    const dir = menuDir(code);
    if (dir === 'up' && rows.length > 0) {
      this.cursor = (this.cursor - 1 + rows.length) % rows.length;
      audioOf(this).play('sfx_ui_move');
    } else if (dir === 'down' && rows.length > 0) {
      this.cursor = (this.cursor + 1) % rows.length;
      audioOf(this).play('sfx_ui_move');
    } else if (isCancel(code)) {
      if (this.page !== 'root') {
        this.page = 'root';
        this.cursor = 0;
      } else {
        session.closeScreen();
        return;
      }
    } else if (isConfirmOrInteract(code)) {
      const row = rows[this.cursor];
      if (row) {
        audioOf(this).play('sfx_ui_confirm');
        row.run();
      }
    }
    if (this.scene.isActive()) this.redraw(session);
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 0.72);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 100, 26, 280, 214, 0x1c232b, 0.98);
    const titleKey = this.page === 'controls' ? 'controls.title' : 'pause.title';
    const title = this.draw.text(SCREEN_W / 2, 36, session.text(titleKey), { size: 14, color: GOLD });
    title.setOrigin(0.5, 0);
    if (this.page === 'controls') {
      CONTROL_KEYS.forEach((key, index) => {
        this.draw.text(118, 62 + index * 12, session.text(key), { size: 8, color: INK, width: 244 });
      });
    } else if (this.page === 'confirm') {
      this.draw.text(118, 70, session.text('pause.confirm_to_title'), { size: 9, color: INK, width: 244 });
    } else {
      const rows = this.rows(session);
      if (this.cursor >= rows.length) this.cursor = 0;
      rows.forEach((row, index) => {
        const y = 64 + index * 22;
        this.draw.text(118, y, session.text(row.labelKey), {
          size: 11,
          color: index === this.cursor ? GOLD : row.disabled ? MUTED : INK,
          width: 244,
        });
        this.draw.zone(110, y, 260, 20, () => {
          this.cursor = index;
          this.onKey('Enter', session);
        });
      });
    }
    if (this.page !== 'root') {
      const rows = this.rows(session);
      rows.forEach((row, index) => {
        const y = 190 + index * 18;
        this.draw.text(118, y, session.text(row.labelKey), {
          size: 9,
          color: index === this.cursor ? GOLD : INK,
        });
        this.draw.zone(110, y, 260, 16, () => {
          this.cursor = index;
          this.onKey('Enter', session);
        });
      });
    }
    const hint = this.draw.text(SCREEN_W / 2, SCREEN_H - 14, session.text('ui.close_hint'), {
      size: 8,
      color: MUTED,
    });
    hint.setOrigin(0.5, 0);
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
