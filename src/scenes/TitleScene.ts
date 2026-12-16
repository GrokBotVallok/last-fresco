import Phaser from 'phaser';
import { emptyStore, loadAutosave, loadSlot, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import { activeGroup } from '../core/state';
import { ambienceForRoom } from '../ui/audio';
import { audioOf, contentOf, i18nOf, inputOf } from '../ui/registry';
import { Session } from '../core/Session';
import { t } from '../core/i18n';
import { DrawList, isCancel, isConfirm, menuDir, panel } from '../ui/widgets';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { debugFlag, querySeed } from './shot';

type Page = 'root' | 'load' | 'controls';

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
    this.page = 'root';
    this.cursor = 0;
    this.note = '';
    this.storeNote = '';
    this.cameras.main.setBackgroundColor('#0e1116');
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
      if (rows.length > 0) {
        this.cursor = dir === 'up' ? (this.cursor - 1 + rows.length) % rows.length : (this.cursor + 1) % rows.length;
      }
      audioOf(this).play('sfx_ui_move');
    } else if (isCancel(code) && this.page !== 'root') {
      this.page = 'root';
      this.cursor = 0;
      audioOf(this).play('sfx_ui_deny');
    } else if (isConfirm(code) || code === 'KeyE') {
      audioOf(this).play('sfx_ui_confirm');
      rows[this.cursor]?.run();
    }
    if (this.scene.isActive()) this.redraw();
  }

  private store(): SaveStore {
    const context = saveContextFor(contentOf(this));
    this.storeNote = '';
    try {
      const store = readStore(localStorage, context);
      if (store.errors[0]) this.storeNote = saveErrorMessage(store.errors[0]);
      return store;
    } catch (error) {
      this.storeNote = saveErrorMessage(error);
      return emptyStore();
    }
  }

  private rows(): { label: string; run: () => void }[] {
    const tree = i18nOf(this);
    const text = (key: string, vars?: Record<string, string | number>) => t(tree, key, vars);
    if (this.page === 'controls') {
      return [{ label: text('controls.close'), run: () => { this.page = 'root'; this.cursor = 0; } }];
    }
    if (this.page === 'load') {
      const context = saveContextFor(contentOf(this));
      const store = this.store();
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
    const store = this.store();
    const hasAuto = store.autosave !== null;
    const hasAny = hasAuto || store.slots.some((blob) => blob !== null);
    const rootRows: { label: string; run: () => void }[] = [
      { label: text('menu.new'), run: () => this.begin(null) },
    ];
    if (hasAuto) {
      rootRows.push({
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
      });
    }
    if (hasAny) {
      rootRows.push({ label: text('menu.load'), run: () => { this.page = 'load'; this.cursor = 0; } });
    }
    rootRows.push({
      label: text('menu.settings'),
      run: () => this.scene.start('Settings', { returnTo: 'Title' }),
    });
    rootRows.push({ label: text('menu.controls'), run: () => { this.page = 'controls'; this.cursor = 0; } });
    return rootRows;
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
    const veil = this.add.rectangle(SCREEN_W / 2, SCREEN_H / 2, SCREEN_W, SCREEN_H, 0x0e1116, 0.66);
    this.draw.add(veil);
    const g = this.draw.gfx();
    panel(g, 84, 18, 312, SCREEN_H - 36, 0x1c232b, 0.92);
    const title = this.draw.text(SCREEN_W / 2, 30, t(tree, 'game.title'), { size: 22, color: GOLD, align: 'center' });
    title.setOrigin(0.5, 0);
    const sub = this.draw.text(SCREEN_W / 2, 62, t(tree, 'game.subtitle'), { size: 10, color: MUTED, align: 'center', width: 280 });
    sub.setOrigin(0.5, 0);

    if (this.page === 'controls') {
      this.draw.text(104, 88, t(tree, 'controls.title'), { size: 12, color: GOLD });
      CONTROL_KEYS.forEach((key, index) => {
        this.draw.text(104, 108 + index * 12, t(tree, key), { size: 8, color: INK, width: 280 });
      });
      this.drawHint(tree);
      return;
    }

    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    const startY = this.page === 'load' ? 86 : 96;
    rows.forEach((row, index) => {
      const y = startY + index * 22;
      const text = this.draw.text(SCREEN_W / 2, y, row.label, {
        size: 12,
        color: index === this.cursor ? GOLD : INK,
        align: 'center',
        width: 280,
      });
      text.setOrigin(0.5, 0);
      this.draw.zone(100, y, 280, 20, () => {
        this.cursor = index;
        row.run();
        if (this.scene.isActive()) this.redraw();
      });
    });
    const noteText = this.note || this.storeNote;
    if (noteText) {
      const note = this.draw.text(SCREEN_W / 2, 226, noteText, { size: 8, color: MUTED, align: 'center', width: 280 });
      note.setOrigin(0.5, 0);
    }
    this.drawHint(tree);
  }

  private drawHint(tree: ReturnType<typeof i18nOf>): void {
    const storage = this.draw.text(SCREEN_W / 2, 238, t(tree, 'menu.storage_note'), {
      size: 8,
      color: MUTED,
      align: 'center',
      width: 420,
    });
    storage.setOrigin(0.5, 0);
    const version = this.draw.text(SCREEN_W - 8, SCREEN_H - 12, t(tree, 'game.version'), { size: 8, color: MUTED });
    version.setOrigin(1, 0);
  }
}
