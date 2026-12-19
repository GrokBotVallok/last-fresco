import Phaser from 'phaser';
import {
  BOOT_ERROR_FONT_SIZE,
  BOOT_ERROR_WRAP,
  BOOT_ERROR_X,
  BOOT_ERROR_Y,
  BOOT_SPRITESHEETS,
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
import { FONT, INK } from '../ui/theme';

export class BootScene extends Phaser.Scene {
  private failed = '';
  private onLoadError = (file: { key?: string; url?: string }): void => {
    this.failed = `${file.key ?? 'asset'} ${file.url ?? ''}`.trim();
  };

  constructor() {
    super('Boot');
  }

  preload(): void {
    // preload runs on every entry, before create, so a previous loaderror must not stick.
    this.failed = '';
    this.load.off('loaderror', this.onLoadError);
    this.load.on('loaderror', this.onLoadError);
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
    const images: ReadonlyArray<readonly [string, string]> = [
      ['wet_shadow', 'art/sprites/wet_shadow.png'],
      ['mold_rat', 'art/sprites/mold_rat.png'],
      ['rag_doll', 'art/sprites/rag_doll.png'],
      ['boss_butler', 'art/sprites/boss_butler.png'],
      ['note_01', 'art/notes/note_01.png'],
      ['note_02', 'art/notes/note_02.png'],
      ['note_03', 'art/notes/note_03.png'],
      ['fresco_01', 'art/frescoes/fresco_01.png'],
      ['fresco_02', 'art/frescoes/fresco_02.png'],
      ['fresco_02_revealed', 'art/frescoes/fresco_02_revealed.png'],
    ];
    for (const [key, url] of images) this.load.image(key, url);
  }

  async create(): Promise<void> {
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
      const texture = this.textures.exists(TILESET_KEY) ? this.textures.get(TILESET_KEY) : null;
      const source = texture?.getSourceImage() as { width?: number; height?: number } | undefined;
      const width = source?.width;
      const height = source?.height;
      const imageSize =
        typeof width === 'number' && typeof height === 'number'
          ? (file: string) => (file === TILESET_ASSET ? { width, height } : null)
          : undefined;
      const errors = validateContent(content, {
        fileExists: () => true,
        imageSize,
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
