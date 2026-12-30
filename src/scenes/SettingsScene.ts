import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { SETTINGS_LAYOUT as L } from '../ui/modalLayout';
import { audioOf, i18nOf, inputOf, sessionMaybe } from '../ui/registry';
import {
  applyAudioSettings,
  formatSettingRow,
  loadSettings,
  nextTextSpeed,
  patchSettings,
  resetSettings as resetStoredSettings,
  saveSettings,
  type SettingsData,
} from '../ui/settings';
import {
  GOLD,
  GOLD_FILL,
  HINT_FILL,
  INK,
  MUTED,
  SCREEN_H,
  SCREEN_W,
  STRIP_FILL,
  STRIP_FILL_CSS,
} from '../ui/theme';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';
import { resetHints } from '../ui/tutorial';

interface SettingsSceneData {
  returnTo?: 'Title' | 'Game' | 'Warning';
}

type RowKind =
  | { type: 'volume'; key: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume'; label: string }
  | { type: 'speed'; label: string }
  | { type: 'toggle'; key: 'showHints' | 'qteWindowPlus' | 'reduceFlashes' | 'reduceAnimations' | 'screenShake' | 'contrastFocus' | 'showSubtitles' | 'showWarning'; label: string }
  | { type: 'action'; action: 'hintsReset' | 'reset' | 'back'; label: string }
  | { type: 'static'; label: string; valueKey: string };

function rows(): RowKind[] {
  return [
    { type: 'volume', key: 'masterVolume', label: 'settings.volume_master' },
    { type: 'volume', key: 'musicVolume', label: 'settings.volume_music' },
    { type: 'volume', key: 'sfxVolume', label: 'settings.volume_sfx' },
    { type: 'volume', key: 'ambientVolume', label: 'settings.volume_ambient' },
    { type: 'speed', label: 'settings.text_speed' },
    { type: 'toggle', key: 'showHints', label: 'settings.hints' },
    { type: 'action', action: 'hintsReset', label: 'settings.hints_reset' },
    { type: 'toggle', key: 'qteWindowPlus', label: 'settings.qte_window' },
    { type: 'toggle', key: 'reduceFlashes', label: 'settings.reduce_flashes' },
    { type: 'toggle', key: 'reduceAnimations', label: 'settings.reduce_animations' },
    { type: 'toggle', key: 'screenShake', label: 'settings.screen_shake' },
    { type: 'toggle', key: 'contrastFocus', label: 'settings.contrast_focus' },
    { type: 'toggle', key: 'showSubtitles', label: 'settings.subtitles' },
    { type: 'toggle', key: 'showWarning', label: 'settings.show_warning' },
    { type: 'static', label: 'settings.language', valueKey: 'settings.language_value' },
    { type: 'action', action: 'reset', label: 'settings.reset' },
    { type: 'action', action: 'back', label: 'settings.back' },
  ];
}

/** Settings screen shared by the title, warning screen and pause menu (03 §8.1). */
export class SettingsScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private session: Session | null = null;
  private local: SettingsData = loadSettings();
  private returnTo: 'Title' | 'Game' | 'Warning' = 'Title';

  constructor() {
    super('Settings');
  }

  private hover = new HoverCursor();

  create(data?: SettingsSceneData): void {
    this.cursor = 0;
    this.hover.reset();
    this.session = sessionMaybe(this);
    this.returnTo = data?.returnTo ?? (this.session ? 'Game' : 'Title');
    this.local = this.session ? this.session.settings : loadSettings();
    this.cameras.main.setBackgroundColor(STRIP_FILL_CSS);
    const handler = (code: string) => this.onKey(code);
    const session = this.session;
    if (session) session.menuKey = handler;
    this.events.once('shutdown', () => {
      if (session && session.menuKey === handler) session.menuKey = null;
      this.hover.reset();
      this.draw.clear();
    });
    this.redraw();
  }

  update(): void {
    if (this.session) return;
    for (const code of inputOf(this).drain()) this.onKey(code);
  }

  private current(): SettingsData {
    return this.session ? this.session.settings : this.local;
  }

  private apply(patch: Partial<SettingsData>): void {
    if (this.session) {
      this.session.updateSettings(patch);
    } else {
      this.local = patchSettings(this.local, patch);
      saveSettings(this.local);
      applyAudioSettings(audioOf(this), this.local);
    }
  }

  private text(key: string, vars?: Record<string, string | number>): string {
    if (this.session) return this.session.text(key, vars);
    const tree = i18nOf(this);
    const parts = key.split('.');
    let node: string | Record<string, unknown> = tree as Record<string, unknown>;
    for (const part of parts) {
      if (typeof node !== 'object' || node === null) return key;
      node = node[part] as string | Record<string, unknown>;
    }
    return typeof node === 'string' ? node : key;
  }

  private onKey(code: string): void {
    const list = rows();
    const dir = menuDir(code);
    if (dir === 'up' && list.length > 0) {
      this.cursor = (this.cursor - 1 + list.length) % list.length;
      audioOf(this).play('sfx_ui_move');
    } else if (dir === 'down' && list.length > 0) {
      this.cursor = (this.cursor + 1) % list.length;
      audioOf(this).play('sfx_ui_move');
    } else if (dir === 'left' || dir === 'right') {
      this.adjust(this.cursor, dir === 'right' ? 1 : -1);
    } else if (isCancel(code)) {
      this.back();
      return;
    } else if (isConfirmOrInteract(code)) {
      this.activate(this.cursor);
    }
    if (this.scene.isActive()) this.redraw();
  }

  private adjust(index: number, delta: 1 | -1): void {
    const row = rows()[index];
    if (!row) return;
    const current = this.current();
    if (row.type === 'volume') {
      const value = Math.max(0, Math.min(100, current[row.key] + delta * 10));
      this.apply({ [row.key]: value } as Partial<SettingsData>);
      audioOf(this).play('sfx_ui_move');
      return;
    }
    if (row.type === 'speed') {
      this.apply({ textSpeed: nextTextSpeed(current.textSpeed, delta) });
      return;
    }
    if (row.type === 'toggle') {
      if (row.key === 'screenShake' && current.reduceAnimations) {
        audioOf(this).play('sfx_ui_deny');
        return;
      }
      this.toggle(row.key);
    }
  }

  private toggle(key: Extract<RowKind, { type: 'toggle' }>['key']): void {
    const current = this.current();
    this.apply({ [key]: !current[key] } as Partial<SettingsData>);
    audioOf(this).play('sfx_ui_confirm');
  }

  private activate(index: number): void {
    const row = rows()[index];
    if (!row) return;
    if (row.type === 'toggle') {
      if (row.key === 'screenShake' && this.current().reduceAnimations) {
        audioOf(this).play('sfx_ui_deny');
        return;
      }
      this.toggle(row.key);
      return;
    }
    if (row.type === 'speed') {
      this.apply({ textSpeed: nextTextSpeed(this.current().textSpeed, 1) });
      audioOf(this).play('sfx_ui_confirm');
      return;
    }
    if (row.type === 'volume') {
      audioOf(this).play('sfx_ui_confirm');
      return;
    }
    if (row.type === 'action') {
      if (row.action === 'back') {
        this.back();
        return;
      }
      if (row.action === 'hintsReset') {
        if (this.session) this.session.resetHints();
        else resetHints();
        audioOf(this).play('sfx_ui_confirm');
        return;
      }
      if (row.action === 'reset') {
        if (this.session) this.session.resetSettings();
        else {
          this.local = resetStoredSettings();
          applyAudioSettings(audioOf(this), this.local);
        }
        audioOf(this).play('sfx_ui_confirm');
      }
    }
  }

  private back(): void {
    if (this.returnTo === 'Warning') {
      this.scene.start('Warning');
      return;
    }
    if (this.returnTo === 'Title') {
      this.scene.start('Title');
      return;
    }
    if (this.session) {
      this.session.closeSettings();
      return;
    }
    this.scene.start('Title');
  }

  private rowValue(row: RowKind, settings: SettingsData): string {
    if (row.type === 'volume') return formatSettingRow(this.text(row.label), `${settings[row.key]}%`);
    if (row.type === 'speed') {
      const key = `settings.text_speed_${settings.textSpeed}`;
      return formatSettingRow(this.text(row.label), this.text(key));
    }
    if (row.type === 'toggle') {
      if (row.key === 'qteWindowPlus') {
        const value = settings.qteWindowPlus ? this.text('settings.qte_window_plus') : this.text('settings.off');
        return formatSettingRow(this.text(row.label), value);
      }
      if (row.key === 'screenShake' && settings.reduceAnimations) {
        return formatSettingRow(this.text(row.label), this.text('settings.disabled'));
      }
      return formatSettingRow(this.text(row.label), this.text(settings[row.key] ? 'settings.on' : 'settings.off'));
    }
    if (row.type === 'static') return formatSettingRow(this.text(row.label), this.text(row.valueKey));
    return this.text(row.label);
  }

  private redraw(): void {
    this.draw.clear();
    const settings = this.current();
    const list = rows();
    if (this.cursor >= list.length) this.cursor = 0;
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    const title = this.draw.text(L.title.x, L.title.y, this.text('settings.title'), {
      size: L.title.size,
      color: GOLD,
    });
    title.setOrigin(0.5, 0);
    list.forEach((row, index) => {
      const y = L.rows.startY + index * L.rows.stepY;
      const selected = index === this.cursor;
      const label = this.rowValue(row, settings);
      const hovered = this.hover.index === index;
      paintHoverChrome(g, L.rows.zoneX, y - L.rows.zonePadY, L.rows.zoneWidth, L.rows.zoneHeight, hovered);
      const marker = selected && settings.contrastFocus ? '› ' : selected ? ' ' : '  ';
      this.draw.text(L.rows.textX, y, `${hoverMarker(hovered, settings.contrastFocus)}${marker}${label}`, {
        size: L.rows.textSize,
        color: selected ? GOLD : row.type === 'toggle' && row.key === 'screenShake' && settings.reduceAnimations ? MUTED : INK,
        width: L.rows.textWidth,
      });
      if (selected) {
        g.lineStyle(
          settings.contrastFocus ? L.rows.focusLineContrast : L.rows.focusLine,
          GOLD_FILL,
          L.rows.focusAlpha,
        );
        g.strokeRect(
          L.rows.focusX,
          y - L.rows.focusPadY,
          L.rows.focusWidth,
          L.rows.focusHeight,
        );
      }
      this.draw.zone(
        L.rows.zoneX,
        y - L.rows.zonePadY,
        L.rows.zoneWidth,
        L.rows.zoneHeight,
        () => {
          this.cursor = index;
          this.onKey('Enter');
        },
        this.hover.bind(index, () => this.redraw()),
      );
    });
    const hint = this.draw.text(L.hint.x, L.hint.y, this.text('ui.close_hint'), {
      size: L.hint.size,
      color: MUTED,
    });
    hint.setOrigin(0.5, 0);
  }
}
