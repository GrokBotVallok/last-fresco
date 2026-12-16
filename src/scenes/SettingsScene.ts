import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { audioOf, i18nOf, inputOf, sessionMaybe } from '../ui/registry';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, isCancel, isConfirm, menuDir, panel } from '../ui/widgets';

interface SettingsData {
  returnTo?: 'Title' | 'Game';
}

type ToggleKey = 'hints' | 'qteWindow' | 'reduceFlashes' | 'reduceAnimations' | 'screenShake' | 'contrastFocus' | 'showWarning';

interface SettingRow {
  labelKey: string;
  kind: 'toggle' | 'action' | 'static' | 'back';
  toggle?: ToggleKey;
  staticKey?: string;
  run?: () => void;
}

/** Shell screen of accessibility/sound/text settings; full persistence lands in #36. */
export class SettingsScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private session: Session | null = null;
  private returnToTitle = false;
  private toggles: Record<ToggleKey, boolean> = {
    hints: true,
    qteWindow: false,
    reduceFlashes: false,
    reduceAnimations: false,
    screenShake: false,
    contrastFocus: false,
    showWarning: true,
  };

  constructor() {
    super('Settings');
  }

  create(data?: SettingsData): void {
    this.cursor = 0;
    this.returnToTitle = data?.returnTo === 'Title';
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

  private rows(): SettingRow[] {
    return [
      { labelKey: 'settings.volume_master', kind: 'action', run: () => { audioOf(this).toggle(); } },
      { labelKey: 'settings.hints', kind: 'toggle', toggle: 'hints' },
      { labelKey: 'settings.qte_window', kind: 'toggle', toggle: 'qteWindow' },
      { labelKey: 'settings.reduce_flashes', kind: 'toggle', toggle: 'reduceFlashes' },
      { labelKey: 'settings.reduce_animations', kind: 'toggle', toggle: 'reduceAnimations' },
      { labelKey: 'settings.screen_shake', kind: 'toggle', toggle: 'screenShake' },
      { labelKey: 'settings.contrast_focus', kind: 'toggle', toggle: 'contrastFocus' },
      { labelKey: 'settings.show_warning', kind: 'toggle', toggle: 'showWarning' },
      { labelKey: 'settings.language', kind: 'static', staticKey: 'settings.language_value' },
      {
        labelKey: 'settings.reset',
        kind: 'action',
        run: () => {
          this.toggles = {
            hints: true,
            qteWindow: false,
            reduceFlashes: false,
            reduceAnimations: false,
            screenShake: false,
            contrastFocus: false,
            showWarning: true,
          };
          audioOf(this).setMuted(false);
        },
      },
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
      else if (row.kind === 'toggle' && row.toggle) this.toggles[row.toggle] = !this.toggles[row.toggle];
      else if (row.run) row.run();
    }
    if (this.scene.isActive()) this.redraw();
  }

  private back(): void {
    if (this.session) {
      this.session.closeSettings();
      return;
    }
    void this.returnToTitle;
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
    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    rows.forEach((row, index) => {
      let label = text(row.labelKey);
      if (row.kind === 'toggle' && row.toggle) {
        const on = this.toggles[row.toggle];
        label = `${label}: ${text(on ? 'settings.on' : 'settings.off')}`;
      } else if (row.kind === 'static' && row.staticKey) {
        label = `${label}: ${text(row.staticKey)}`;
      } else if (row.labelKey === 'settings.volume_master') {
        label = `${label}: ${text(audioOf(this).muted ? 'settings.off' : 'settings.on')}`;
      }
      const y = 42 + index * 18;
      this.draw.text(62, y, label, {
        size: 9,
        color: index === this.cursor ? GOLD : INK,
        width: SCREEN_W - 124,
      });
      this.draw.zone(52, y, SCREEN_W - 104, 17, () => {
        this.cursor = index;
        this.onKey('Enter');
      });
    });
    this.draw.text(SCREEN_W / 2, SCREEN_H - 18, text('ui.close_hint'), { size: 8, color: MUTED }).setOrigin(0.5, 0);
  }
}
