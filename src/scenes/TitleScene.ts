import Phaser from 'phaser';
import { emptyStore, loadAutosave, loadSlot, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { activeGroup } from '../core/state';
import { ambienceForRoom } from '../ui/audio';
import { audioOf, contentOf, i18nOf, inputOf } from '../ui/registry';
import { Session } from '../core/Session';
import { t } from '../core/i18n';
import { DrawList, isConfirm, menuDir, panel } from '../ui/widgets';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { debugFlag, querySeed } from './shot';

type Page = 'root' | 'load';

export class TitleScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private backdrop: Phaser.Tilemaps.Tilemap | null = null;
  private page: Page = 'root';
  private cursor = 0;
  private note = '';
  private storeNote = '';

  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#100c0a');
    const off = () => {
      this.backdrop?.destroy();
      this.backdrop = null;
      this.draw.clear();
    };
    this.events.once('shutdown', off);
    this.events.once('destroy', off);
    this.redraw();
  }

  update(): void {
    const input = inputOf(this);
    for (const code of input.drain()) this.onKey(code);
  }

  private onKey(code: string): void {
    audioOf(this).unlock();
    const rows = this.rows();
    const dir = menuDir(code);
    if (dir === 'up' || dir === 'down') {
      this.cursor = dir === 'up' ? (this.cursor - 1 + rows.length) % rows.length : (this.cursor + 1) % rows.length;
      audioOf(this).play('sfx_ui_move');
    } else if (code === 'Escape' && this.page !== 'root') {
      this.page = 'root';
      this.cursor = 0;
      audioOf(this).play('sfx_ui_deny');
    } else if (isConfirm(code) || code === 'KeyE') {
      audioOf(this).play('sfx_ui_confirm');
      rows[this.cursor]?.run();
    }
    if (this.scene.isActive()) this.redraw();
  }

  private rows(): { label: string; run: () => void }[] {
    const tree = i18nOf(this);
    const text = (key: string, vars?: Record<string, string | number>) => t(tree, key, vars);
    if (this.page === 'load') {
      const context = saveContextFor(contentOf(this));
      let store: SaveStore;
      this.storeNote = '';
      try {
        store = readStore(localStorage, context);
        if (store.errors[0]) this.storeNote = saveErrorMessage(store.errors[0]);
      } catch (error) {
        this.storeNote = saveErrorMessage(error);
        store = emptyStore();
      }
      const slots = store.slots.map((blob, index) => ({
        label: blob ? `${text('menu.slot', { n: index + 1 })}: ${blob.label}` : `${text('menu.slot', { n: index + 1 })}: ${text('menu.slot_empty')}`,
        run: () => {
          try {
            const state = loadSlot(localStorage, index as 0 | 1 | 2, context);
            if (!state) this.note = text('menu.empty');
            else this.begin(state);
          } catch (error) {
            this.note = saveErrorMessage(error);
          }
        },
      }));
      const auto = store.autosave;
      slots.push({
        label: auto ? `${text('menu.autosave')}: ${auto.label}` : `${text('menu.autosave')}: ${text('menu.slot_empty')}`,
        run: () => {
          try {
            const state = loadAutosave(localStorage, context);
            if (!state) this.note = text('menu.empty');
            else this.begin(state);
          } catch (error) {
            this.note = saveErrorMessage(error);
          }
        },
      });
      slots.push({ label: text('menu.back'), run: () => { this.page = 'root'; this.cursor = 0; } });
      return slots;
    }
    this.storeNote = '';
    return [
      { label: text('menu.new'), run: () => this.begin(null) },
      {
        label: text('menu.continue'),
        run: () => {
          try {
            const state = loadAutosave(localStorage, saveContextFor(contentOf(this)));
            if (!state) this.note = text('menu.empty');
            else this.begin(state);
          } catch (error) {
            this.note = saveErrorMessage(error);
          }
        },
      },
      { label: text('menu.load'), run: () => { this.page = 'load'; this.cursor = 0; } },
    ];
  }

  private begin(loaded: ReturnType<typeof loadAutosave>): void {
    const prev = this.registry.get('session') as Session | null;
    prev?.destroy();
    const session = new Session(this.game, contentOf(this), i18nOf(this), audioOf(this), inputOf(this));
    if (loaded) session.assume(loaded);
    else {
      session.newGame(querySeed());
      if (debugFlag('god')) session.god = true;
      if (debugFlag('noenc')) session.noEncounters = true;
    }
    this.registry.set('session', session);
    if (typeof window !== 'undefined') window.__FRESKA__ = { session, ready: true };
    audioOf(this).unlock();
    const roomId = loaded ? activeGroup(loaded)?.roomId : contentOf(this).manifest.startRoom;
    audioOf(this).loopPlay(ambienceForRoom(roomId));
    this.scene.start('Explore');
  }

  private redraw(): void {
    this.backdrop?.destroy();
    this.backdrop = null;
    this.draw.clear();
    const tree = i18nOf(this);
    const startRoom = contentOf(this).manifest.startRoom;
    if (this.cache.tilemap.exists(startRoom)) {
      const map = this.make.tilemap({ key: startRoom });
      const tiles = map.addTilesetImage('mansion', 'mansion');
      if (tiles) {
        map.createLayer('ground', tiles, 0, 0)?.setAlpha(0.45);
        map.createLayer('walls', tiles, 0, 0)?.setAlpha(0.45);
        this.backdrop = map;
      }
    }
    const veil = this.add.rectangle(SCREEN_W / 2, SCREEN_H / 2, SCREEN_W, SCREEN_H, 0x100c0a, 0.66);
    this.draw.add(veil);
    const g = this.draw.gfx();
    panel(g, 90, 28, 300, 250, 0x140e0c, 0.88);
    const title = this.draw.text(SCREEN_W / 2, 44, t(tree, 'game.title'), { size: 28, color: GOLD, align: 'center' });
    title.setOrigin(0.5, 0);
    const sub = this.draw.text(SCREEN_W / 2, 82, t(tree, 'game.subtitle'), { size: 13, color: MUTED, align: 'center', width: 260 });
    sub.setOrigin(0.5, 0);
    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    rows.forEach((row, index) => {
      const y = 124 + index * 28;
      const text = this.draw.text(SCREEN_W / 2, y, row.label, {
        size: 18,
        color: index === this.cursor ? GOLD : INK,
        align: 'center',
      });
      text.setOrigin(0.5, 0);
      this.draw.zone(120, y, 240, 26, () => {
        this.cursor = index;
        row.run();
        if (this.scene.isActive()) this.redraw();
      });
    });
    const noteText = this.note || this.storeNote;
    if (noteText) {
      const note = this.draw.text(SCREEN_W / 2, 236, noteText, { size: 13, color: MUTED, align: 'center' });
      note.setOrigin(0.5, 0);
    }
    const hint = this.draw.text(SCREEN_W / 2, 286, t(tree, 'menu.hint'), { size: 12, color: MUTED, align: 'center', width: 440 });
    hint.setOrigin(0.5, 0);
  }
}
