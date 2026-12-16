import Phaser from 'phaser';
import { loadContent } from '../core/ContentLoader';
import { validateContent } from '../systems/ContentValidate';
import { audioOf } from '../ui/registry';
import { bindDebug } from '../ui/debugPanel';
import { labelTouch } from '../ui/touchControls';
import { FONT } from '../ui/theme';

const MAPS = ['hall', 'corridor', 'gallery', 'study', 'atelier'];
const SPRITES = ['soot', 'shard', 'draft', 'walled', 'glass'];

export class BootScene extends Phaser.Scene {
  private failed = '';

  constructor() {
    super('Boot');
  }

  preload(): void {
    const base = import.meta.env.BASE_URL;
    this.load.setBaseURL(base);
    this.load.image('mansion', 'tilesets/mansion.png');
    for (const id of MAPS) this.load.tilemapTiledJSON(id, `maps/${id}.tmj`);
    this.load.spritesheet('heroes', 'art/sprites/heroes.png', { frameWidth: 16, frameHeight: 24 });
    this.load.spritesheet('portraits', 'art/portraits.png', { frameWidth: 32, frameHeight: 40 });
    this.load.spritesheet('icons', 'art/icons.png', { frameWidth: 16, frameHeight: 16 });
    for (const id of SPRITES) this.load.image(id, `art/sprites/${id}.png`);
    this.load.image('fresco_hall', 'art/frescoes/hall.png');
    this.load.image('fresco_hall_revealed', 'art/frescoes/hall_revealed.png');
    this.load.image('fresco_gallery', 'art/frescoes/gallery.png');
    this.load.image('fresco_gallery_revealed', 'art/frescoes/gallery_revealed.png');
    this.load.on('loaderror', (file: { key?: string; url?: string }) => {
      this.failed = `${file.key ?? 'asset'} ${file.url ?? ''}`.trim();
    });
  }

  async create(): Promise<void> {
    if (typeof window !== 'undefined') window.__FRESKA__ = { session: null, ready: false };
    for (const key of this.textures.getTextureKeys()) {
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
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
      const errors = validateContent(content, { fileExists: () => true, mode: content.manifest.mode });
      if (errors.length > 0) throw new Error(errors.slice(0, 8).join('\n'));
      this.registry.set('content', content);
      this.registry.set('i18n', content.i18n);
      labelTouch(content.i18n);
      bindDebug(content, content.i18n);
      if (typeof window !== 'undefined') window.__FRESKA__ = { session: null, ready: true };
      this.scene.start('Title');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'boot';
      this.showError(message);
    }
  }

  private showError(message: string): void {
    if (typeof window !== 'undefined') window.__FRESKA__ = { session: null, ready: false, error: message };
    this.add.text(16, 16, message, {
      fontFamily: FONT,
      fontSize: '14px',
      color: '#f3e6d0',
      wordWrap: { width: 448 },
    });
  }
}
