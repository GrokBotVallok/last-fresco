import Phaser from 'phaser';
import { i18nOf, inputOf } from '../ui/registry';
import { GOLD, GOLD_FILL, HINT_FILL, INK, MUTED, SCREEN_BG, SCREEN_H, SCREEN_W, STRIP_FILL } from '../ui/theme';
import { consumeWarning } from '../ui/settings';
import { WARNING_LAYOUT } from '../ui/warningLayout';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { loadSettings } from '../ui/settings';
import { DrawList, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';

const ROWS = [
  { key: 'warning.continue', action: 'continue' as const },
  { key: 'warning.accessibility', action: 'settings' as const },
];

/**
 * 18+ and photosensitivity warning shown before the title (03 §4.1).
 * `Esc/X` does not close it; clicks outside the buttons are ignored.
 * Layout is scaled ×4 for the 1920×1080 screen layer (#51).
 */
export class WarningScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private hover = new HoverCursor();

  constructor() {
    super('Warning');
  }

  create(data?: { fromSettings?: boolean }): void {
    this.cursor = 0;
    this.hover.reset();
    // Mark this page launch as warned (used when the startup toggle is off).
    consumeWarning({ showWarning: true }, typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    this.cameras.main.setBackgroundColor(SCREEN_BG);
    this.events.once('shutdown', () => {
      this.hover.reset();
      this.draw.clear();
    });
    void data;
    this.redraw();
  }

  update(): void {
    for (const code of inputOf(this).drain()) this.onKey(code);
  }

  private onKey(code: string): void {
    const dir = menuDir(code);
    if (dir === 'up' || dir === 'left') {
      this.cursor = (this.cursor - 1 + ROWS.length) % ROWS.length;
      this.redraw();
      return;
    }
    if (dir === 'down' || dir === 'right') {
      this.cursor = (this.cursor + 1) % ROWS.length;
      this.redraw();
      return;
    }
    if (isConfirmOrInteract(code)) {
      const row = ROWS[this.cursor];
      if (row?.action === 'continue') this.scene.start('Title');
      else if (row?.action === 'settings') this.scene.start('Settings', { returnTo: 'Warning' });
    }
  }

  private redraw(): void {
    this.draw.clear();
    const tree = i18nOf(this);
    const text = (key: string) => {
      const parts = key.split('.');
      let node: string | Record<string, unknown> = tree as Record<string, unknown>;
      for (const part of parts) {
        if (typeof node !== 'object' || node === null) return key;
        node = node[part] as string | Record<string, unknown>;
      }
      return typeof node === 'string' ? node : key;
    };
    const layout = WARNING_LAYOUT;
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, layout.backgroundAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, layout.panel.x, layout.panel.y, layout.panel.width, layout.panel.height, HINT_FILL, layout.panel.alpha);
    const title = this.draw.text(layout.title.x, layout.title.y, text('warning.title'), {
      size: layout.title.size,
      color: GOLD,
      align: 'center',
    });
    title.setOrigin(0.5, 0);
    const body = this.draw.text(layout.body.x, layout.body.y, text('warning.body'), {
      size: layout.body.size,
      color: INK,
      align: 'center',
      width: layout.body.width,
    });
    body.setOrigin(0.5, 0);
    const rows = layout.rows;
    ROWS.forEach((row, index) => {
      const y = rows.firstY + index * rows.stepY;
      const selected = index === this.cursor;
      const hovered = this.hover.index === index;
      const zoneX = SCREEN_W / 2 - rows.zoneOffsetX;
      const zoneY = y - rows.zoneOffsetY;
      paintHoverChrome(g, zoneX, zoneY, rows.zoneWidth, rows.zoneHeight, hovered);
      const label = this.draw.text(
        SCREEN_W / 2,
        y,
        `${hoverMarker(hovered, loadSettings().contrastFocus)}${text(row.key)}`,
        {
          size: rows.size,
          color: selected ? GOLD : MUTED,
          align: 'center',
        },
      );
      label.setOrigin(0.5, 0);
      if (selected) {
        g.lineStyle(rows.lineWidth, GOLD_FILL, rows.lineAlpha);
        g.strokeRect(zoneX, zoneY, rows.zoneWidth, rows.zoneHeight);
      }
      this.draw.zone(
        zoneX,
        zoneY,
        rows.zoneWidth,
        rows.zoneHeight,
        () => {
          this.cursor = index;
          this.onKey('Enter');
        },
        this.hover.bind(index, () => this.redraw()),
      );
    });
  }
}
