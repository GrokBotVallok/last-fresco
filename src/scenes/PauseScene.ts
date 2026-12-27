import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { PAUSE_LAYOUT as L } from '../ui/modalLayout';
import { audioOf, sessionOf } from '../ui/registry';
import {
  GOLD,
  HINT_FILL,
  INK,
  MUTED,
  SCREEN_H,
  SCREEN_W,
  STRIP_FILL,
  STRIP_FILL_CSS,
} from '../ui/theme';
import { pauseMenuKeys, type PauseMenuKey } from '../ui/views';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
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
  private hover = new HoverCursor();

  constructor() {
    super('Pause');
  }

  create(): void {
    this.cursor = 0;
    this.page = 'root';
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
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    const titleKey = this.page === 'controls' ? 'controls.title' : 'pause.title';
    const title = this.draw.text(L.title.x, L.title.y, session.text(titleKey), {
      size: L.title.size,
      color: GOLD,
    });
    title.setOrigin(0.5, 0);
    if (this.page === 'controls') {
      CONTROL_KEYS.forEach((key, index) => {
        this.draw.text(
          L.controls.textX,
          L.controls.startY + index * L.controls.stepY,
          session.text(key),
          { size: L.controls.size, color: INK, width: L.controls.width },
        );
      });
    } else if (this.page === 'confirm') {
      this.draw.text(L.confirm.x, L.confirm.y, session.text('pause.confirm_to_title'), {
        size: L.confirm.size,
        color: INK,
        width: L.confirm.width,
      });
    } else {
      const rows = this.rows(session);
      if (this.cursor >= rows.length) this.cursor = 0;
      rows.forEach((row, index) => {
        const y = L.root.startY + index * L.root.stepY;
        const hovered = this.hover.index === index;
        paintHoverChrome(g, L.root.zoneX, y, L.root.zoneWidth, L.root.zoneHeight, hovered);
        this.draw.text(
          L.root.textX,
          y,
          `${hoverMarker(hovered, session.settings.contrastFocus)}${session.text(row.labelKey)}`,
          {
            size: L.root.textSize,
            color: index === this.cursor ? GOLD : row.disabled ? MUTED : INK,
            width: L.root.textWidth,
          },
        );
        this.draw.zone(
          L.root.zoneX,
          y,
          L.root.zoneWidth,
          L.root.zoneHeight,
          () => {
            this.cursor = index;
            this.onKey('Enter', session);
          },
          this.hover.bind(index, () => this.redraw(session)),
        );
      });
    }
    if (this.page !== 'root') {
      const rows = this.rows(session);
      rows.forEach((row, index) => {
        const y = L.sub.startY + index * L.sub.stepY;
        const hovered = this.hover.index === index;
        paintHoverChrome(g, L.sub.zoneX, y, L.sub.zoneWidth, L.sub.zoneHeight, hovered);
        this.draw.text(
          L.sub.textX,
          y,
          `${hoverMarker(hovered, session.settings.contrastFocus)}${session.text(row.labelKey)}`,
          {
            size: L.sub.textSize,
            color: index === this.cursor ? GOLD : INK,
          },
        );
        this.draw.zone(
          L.sub.zoneX,
          y,
          L.sub.zoneWidth,
          L.sub.zoneHeight,
          () => {
            this.cursor = index;
            this.onKey('Enter', session);
          },
          this.hover.bind(index, () => this.redraw(session)),
        );
      });
    }
    const hint = this.draw.text(L.hint.x, L.hint.y, session.text('ui.close_hint'), {
      size: L.hint.size,
      color: MUTED,
    });
    hint.setOrigin(0.5, 0);
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
