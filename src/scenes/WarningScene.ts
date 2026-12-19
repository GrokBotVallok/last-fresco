import Phaser from 'phaser';
import { i18nOf, inputOf } from '../ui/registry';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { consumeWarning } from '../ui/settings';
import { DrawList, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';

const ROWS = [
  { key: 'warning.continue', action: 'continue' as const },
  { key: 'warning.accessibility', action: 'settings' as const },
];

/**
 * 18+ and photosensitivity warning shown before the title (03 §4.1).
 * `Esc/X` does not close it; clicks outside the buttons are ignored.
 */
export class WarningScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;

  constructor() {
    super('Warning');
  }

  create(data?: { fromSettings?: boolean }): void {
    this.cursor = 0;
    // Mark this page launch as warned (used when the startup toggle is off).
    consumeWarning({ showWarning: true }, typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    this.cameras.main.setBackgroundColor('#0e1116');
    this.events.once('shutdown', () => this.draw.clear());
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
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 1);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 40, 24, SCREEN_W - 80, SCREEN_H - 48, 0x1c232b, 0.98);
    const title = this.draw.text(SCREEN_W / 2, 40, text('warning.title'), {
      size: 22,
      color: GOLD,
      align: 'center',
    });
    title.setOrigin(0.5, 0);
    const body = this.draw.text(SCREEN_W / 2, 84, text('warning.body'), {
      size: 9,
      color: INK,
      align: 'center',
      width: SCREEN_W - 120,
    });
    body.setOrigin(0.5, 0);
    ROWS.forEach((row, index) => {
      const y = 172 + index * 28;
      const selected = index === this.cursor;
      const label = this.draw.text(SCREEN_W / 2, y, text(row.key), {
        size: 10,
        color: selected ? GOLD : MUTED,
        align: 'center',
      });
      label.setOrigin(0.5, 0);
      if (selected) {
        g.lineStyle(2, 0xe2b14a, 1);
        g.strokeRect(SCREEN_W / 2 - 120, y - 3, 240, 18);
      }
      this.draw.zone(SCREEN_W / 2 - 120, y - 3, 240, 18, () => {
        this.cursor = index;
        this.onKey('Enter');
      });
    });
  }
}
