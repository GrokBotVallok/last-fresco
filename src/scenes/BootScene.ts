import Phaser from 'phaser';
import {
  BOOT_ERROR_FONT_SIZE,
  BOOT_ERROR_WRAP,
  BOOT_ERROR_X,
  BOOT_ERROR_Y,
  BOOT_IMAGES,
  BOOT_PROGRESS_BORDER,
  BOOT_PROGRESS_FONT_SIZE,
  BOOT_PROGRESS_H,
  BOOT_PROGRESS_LABEL_X,
  BOOT_PROGRESS_LABEL_Y,
  BOOT_PROGRESS_W,
  BOOT_PROGRESS_X,
  BOOT_PROGRESS_Y,
  BOOT_SPRITESHEETS,
  bootProgressText,
  clampBootProgress,
} from '../bootConfig';
import { loadContent } from '../core/ContentLoader';
import { t } from '../core/i18n';
import { MAP_IDS } from '../core/mapIds';
import { TILESET_ASSET, TILESET_KEY } from '../core/tilemapConfig';
import { validateContent } from '../systems/ContentValidate';
import { audioOf } from '../ui/registry';
import { bindDebug } from '../ui/debugPanel';
import { labelTouch } from '../ui/touchControls';
import { consumeWarning, loadSettings } from '../ui/settings';
import { FONT, GOLD_FILL, INK, STRIP_FILL } from '../ui/theme';

export class BootScene extends Phaser.Scene {
  private failed = '';
  private progress = 0;
  private progressBar?: Phaser.GameObjects.Graphics;
  private progressLabel?: Phaser.GameObjects.Text;
  private onLoadError = (file: { key?: string; url?: string }): void => {
    this.failed = `${file.key ?? 'asset'} ${file.url ?? ''}`.trim();
  };
  private onLoadProgress = (value: number): void => {
    this.progress = clampBootProgress(value);
    this.drawProgress();
  };

  constructor() {
    super('Boot');
  }

  preload(): void {
    // preload runs on every entry, before create, so previous loader UI/listeners must not stick.
    this.failed = '';
    this.clearProgress();
    this.load.off('loaderror', this.onLoadError);
    this.load.on('loaderror', this.onLoadError);
    this.showProgress();
    this.load.on('progress', this.onLoadProgress);
    const base = import.meta.env.BASE_URL;
    this.load.setBaseURL(base);
    this.load.image(TILESET_KEY, TILESET_ASSET);
    for (const id of MAP_IDS) this.load.tilemapTiledJSON(id, `maps/${id}.tmj`);
    for (const [key, sheet] of Object.entries(BOOT_SPRITESHEETS)) {
      this.load.spritesheet(key, sheet.url, {
        frameWidth: sheet.frameWidth,
        frameHeight: sheet.frameHeight,
      });
    }
    for (const [key, url] of BOOT_IMAGES) this.load.image(key, url);
  }

  async create(): Promise<void> {
    this.clearProgress();
    if (typeof window !== 'undefined') window.__FRESKA__ = { session: null, ready: false };
    // Textures keep Phaser's default LINEAR filter (pixelArt is off in RENDER_CONFIG, #46).
    if (this.failed) {
      this.showError(this.failed);
      return;
    }
    const base = import.meta.env.BASE_URL;
    try {
      const [content] = await Promise.all([
        loadContent(async (file) => {
          const res = await fetch(`${base}${file}`);
          if (!res.ok) throw new Error(`${file} ${res.status}`);
          return res.text();
        }),
        audioOf(this).load(base),
      ]);
      const tilesetSize = this.textureSize(TILESET_KEY);
      const imageSize = tilesetSize
        ? (file: string) => (file === TILESET_ASSET ? tilesetSize : null)
        : undefined;
      const spritesheetSizes: Record<string, { width: number; height: number } | null> = {};
      for (const key of Object.keys(BOOT_SPRITESHEETS)) {
        spritesheetSizes[key] = this.textureSize(key);
      }
      const errors = validateContent(content, {
        fileExists: () => true,
        imageSize,
        spritesheetSizes,
        mode: content.manifest.mode,
      });
      if (errors.length > 0) throw new Error(errors.slice(0, 8).join('\n'));
      this.registry.set('content', content);
      this.registry.set('i18n', content.i18n);
      labelTouch(content.i18n);
      const rotate = document.getElementById('portrait-text');
      if (rotate) rotate.textContent = t(content.i18n, 'ui.rotate');
      bindDebug(content, content.i18n);
      if (typeof window !== 'undefined') window.__FRESKA__ = { session: null, ready: true };
      const settings = loadSettings();
      const session = typeof sessionStorage !== 'undefined' ? sessionStorage : null;
      if (consumeWarning(settings, session)) this.scene.start('Warning');
      else this.scene.start('Title');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'boot';
      this.showError(message);
    }
  }

  /** Real pixel size of a loaded Phaser texture, or null when unavailable (#73). */
  private textureSize(key: string): { width: number; height: number } | null {
    const texture = this.textures.exists(key) ? this.textures.get(key) : null;
    const source = texture?.getSourceImage() as { width?: number; height?: number } | undefined;
    return typeof source?.width === 'number' && typeof source?.height === 'number'
      ? { width: source.width, height: source.height }
      : null;
  }

  /** Removes the loader progress UI and progress listener (#63). */
  private clearProgress(): void {
    this.load.off('progress', this.onLoadProgress);
    this.progressBar?.destroy();
    this.progressBar = undefined;
    this.progressLabel?.destroy();
    this.progressLabel = undefined;
    this.progress = 0;
  }

  /** Creates the ×4 loading progress bar and label shown while preload runs (#63). */
  private showProgress(): void {
    this.progress = 0;
    this.progressBar = this.add.graphics();
    this.progressLabel = this.add
      .text(BOOT_PROGRESS_LABEL_X, BOOT_PROGRESS_LABEL_Y, bootProgressText(0), {
        fontFamily: FONT,
        fontSize: `${BOOT_PROGRESS_FONT_SIZE}px`,
        color: INK,
      })
      .setOrigin(0.5, 0);
    this.drawProgress();
  }

  private drawProgress(): void {
    const bar = this.progressBar;
    if (!bar) return;
    const value = clampBootProgress(this.progress);
    bar.clear();
    bar.fillStyle(STRIP_FILL, 1);
    bar.fillRect(BOOT_PROGRESS_X, BOOT_PROGRESS_Y, BOOT_PROGRESS_W, BOOT_PROGRESS_H);
    bar.lineStyle(BOOT_PROGRESS_BORDER, GOLD_FILL, 1);
    bar.strokeRect(BOOT_PROGRESS_X, BOOT_PROGRESS_Y, BOOT_PROGRESS_W, BOOT_PROGRESS_H);
    const innerW = BOOT_PROGRESS_W - BOOT_PROGRESS_BORDER * 2;
    const innerH = BOOT_PROGRESS_H - BOOT_PROGRESS_BORDER * 2;
    const filled = Math.round(innerW * value);
    if (filled > 0) {
      bar.fillStyle(GOLD_FILL, 1);
      bar.fillRect(
        BOOT_PROGRESS_X + BOOT_PROGRESS_BORDER,
        BOOT_PROGRESS_Y + BOOT_PROGRESS_BORDER,
        filled,
        innerH,
      );
    }
    this.progressLabel?.setText(bootProgressText(value));
  }

  private showError(message: string): void {
    if (typeof window !== 'undefined') window.__FRESKA__ = { session: null, ready: false, error: message };
    this.add.text(BOOT_ERROR_X, BOOT_ERROR_Y, message, {
      fontFamily: FONT,
      fontSize: `${BOOT_ERROR_FONT_SIZE}px`,
      color: INK,
      wordWrap: { width: BOOT_ERROR_WRAP },
    });
  }
}
