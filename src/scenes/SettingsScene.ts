import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { audioOf, i18nOf, inputOf, sessionMaybe } from '../ui/registry';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, isCancel, isConfirm, menuDir, panel } from '../ui/widgets';

interface SettingsData {
  returnTo?: 'Title' | 'Game';
}

/**
 * Deliberately limited stub for #18: only the existing global sound toggle and
 * the language placeholder are shown. Accessibility/text/QTE settings and
 * persistence belong to #36 (`src/ui/settings.ts`). Do not present the remaining
 * toggles as working until #36 lands.
 */
export class SettingsScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private session: Session | null = null;

  constructor() {
    super('Settings');
  }

  create(_data?: SettingsData): void {
    this.cursor = 0;
    this.session = sessionMaybe(this);
    this.cameras.main.setBackgroundColor('#0e1116');
    const handler = (code: string) => this.onKey(code);
    const session = this.session;
    if (session) session.menuKey = handler;
    this.events.once('shutdown', () => {
      if (session && session.menuKey === handler) session.menuKey = null;
      this.draw.clear();
    });
    this.redraw();
  }

  update(): void {
    if (this.session) return;
    for (const code of inputOf(this).drain()) this.onKey(code);
  }

  private rows(): { labelKey: string; kind: 'sound' | 'static' | 'back'; staticKey?: string }[] {
    return [
      { labelKey: 'settings.volume_master', kind: 'sound' },
      { labelKey: 'settings.language', kind: 'static', staticKey: 'settings.language_value' },
      { labelKey: 'settings.back', kind: 'back' },
    ];
  }

  private onKey(code: string): void {
    const rows = this.rows();
    const dir = menuDir(code);
    if (dir === 'up' && rows.length > 0) this.cursor = (this.cursor - 1 + rows.length) % rows.length;
    else if (dir === 'down' && rows.length > 0) this.cursor = (this.cursor + 1) % rows.length;
    else if (isCancel(code)) this.back();
    else if (isConfirm(code) || code === 'KeyE') {
      const row = rows[this.cursor];
      if (!row) return;
      if (row.kind === 'back') this.back();
      else if (row.kind === 'sound') audioOf(this).toggle();
    }
    if (this.scene.isActive()) this.redraw();
  }

  private back(): void {
    if (this.session) {
      this.session.closeSettings();
      return;
    }
    this.scene.start('Title');
  }

  private redraw(): void {
    this.draw.clear();
    const tree = i18nOf(this);
    const text = (key: string, vars?: Record<string, string | number>) => {
      if (this.session) return this.session.text(key, vars);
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
    panel(g, 40, 10, SCREEN_W - 80, SCREEN_H - 20, 0x1c232b, 0.98);
    const title = this.draw.text(SCREEN_W / 2, 20, text('settings.title'), { size: 14, color: GOLD });
    title.setOrigin(0.5, 0);
    this.draw.text(SCREEN_W / 2, 44, text('settings.stub'), {
      size: 8,
      color: MUTED,
      align: 'center',
      width: SCREEN_W - 120,
    }).setOrigin(0.5, 0);
    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    rows.forEach((row, index) => {
      let label = text(row.labelKey);
      if (row.kind === 'sound') label = `${label}: ${text(audioOf(this).muted ? 'settings.off' : 'settings.on')}`;
      else if (row.kind === 'static' && row.staticKey) label = `${label}: ${text(row.staticKey)}`;
      const y = 78 + index * 22;
      this.draw.text(62, y, label, {
        size: 9,
        color: index === this.cursor ? GOLD : INK,
        width: SCREEN_W - 124,
      });
      this.draw.zone(52, y - 2, SCREEN_W - 104, 19, () => {
        this.cursor = index;
        this.onKey('Enter');
      });
    });
    this.draw.text(SCREEN_W / 2, SCREEN_H - 18, text('ui.close_hint'), { size: 8, color: MUTED }).setOrigin(0.5, 0);
  }
}
