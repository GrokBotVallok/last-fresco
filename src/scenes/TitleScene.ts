import Phaser from 'phaser';
import {
  deleteSaveSlot,
  emptyStore,
  exportSaveText,
  importSaveText,
  loadAutosave,
  loadSlot,
  readStore,
  SaveError,
  saveContextFor,
  saveErrorMessage,
  type SaveSlot,
  type SaveStore,
  type SaveTarget,
} from '../systems/SaveSystem';
import { activeGroup } from '../core/state';
import { ambienceForRoom } from '../ui/audio';
import { audioOf, contentOf, i18nOf, inputOf } from '../ui/registry';
import { Session } from '../core/Session';
import { t } from '../core/i18n';
import { downloadJsonFile, pickJsonFile, saveDownloadName, slotSummary } from '../ui/saveFiles';
import { DrawList, isCancel, isConfirm, menuDir, panel } from '../ui/widgets';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { debugFlag, querySeed } from './shot';

type Page = 'root' | 'load' | 'slot' | 'controls' | 'confirmNew' | 'confirmDelete' | 'importSlot';

interface Row {
  label: string;
  run: () => void;
}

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
  private target: SaveTarget | null = null;

  constructor() {
    super('Title');
  }

  create(): void {
    this.page = 'root';
    this.cursor = 0;
    this.note = '';
    this.storeNote = '';
    this.target = null;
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

  private text(key: string, vars?: Record<string, string | number>): string {
    return t(i18nOf(this), key, vars);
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
      this.goBack();
      audioOf(this).play('sfx_ui_deny');
    } else if (isConfirm(code) || code === 'KeyE') {
      audioOf(this).play('sfx_ui_confirm');
      rows[this.cursor]?.run();
    }
    if (this.scene.isActive()) this.redraw();
  }

  private goBack(): void {
    this.note = '';
    if (this.page === 'slot') {
      this.page = 'load';
    } else if (this.page === 'confirmDelete') {
      this.page = 'slot';
    } else if (this.page === 'load' || this.page === 'importSlot' || this.page === 'confirmNew') {
      this.page = this.page === 'importSlot' ? 'load' : 'root';
    } else {
      this.page = 'root';
    }
    this.cursor = 0;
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

  private blobOf(store: SaveStore, target: SaveTarget) {
    return target === 'auto' ? store.autosave : store.slots[target];
  }

  private slotLabel(store: SaveStore, target: SaveTarget): string {
    const name = target === 'auto' ? this.text('menu.autosave') : this.text('menu.slot', { n: target + 1 });
    const blob = this.blobOf(store, target);
    if (!blob) return `${name}: ${this.text('menu.slot_empty')}`;
    const summary = slotSummary(blob);
    return summary ? `${name}: ${summary}` : name;
  }

  private openSlot(store: SaveStore, target: SaveTarget): void {
    if (!this.blobOf(store, target)) {
      this.note = this.text('menu.empty');
      return;
    }
    this.target = target;
    this.page = 'slot';
    this.cursor = 0;
    this.note = '';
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

  private loadTarget(target: SaveTarget): void {
    try {
      const context = saveContextFor(contentOf(this));
      const state = target === 'auto' ? loadAutosave(localStorage, context) : loadSlot(localStorage, target, context);
      if (!state) this.note = this.text('menu.empty');
      else this.begin(state);
    } catch (error) {
      this.note = saveErrorMessage(error);
    }
  }

  private exportTarget(target: SaveTarget): void {
    try {
      const text = exportSaveText(localStorage, target);
      if (!text) {
        this.note = this.text('menu.empty');
        return;
      }
      const name = saveDownloadName(target);
      downloadJsonFile(name, text);
      this.note = `${this.text('menu.export')}: ${name}`;
    } catch (error) {
      this.note = saveErrorMessage(error);
    }
  }

  private importErrorMessage(error: unknown): string {
    const code = error instanceof SaveError ? error.code : '';
    if (code === 'save.import.version') return this.text('menu.error_import_version');
    if (code === 'save.import.write') return this.text('menu.error_import_write');
    return this.text('menu.error_import_format');
  }

  private async importInto(slot: SaveSlot): Promise<void> {
    const raw = await pickJsonFile();
    if (raw === null) return;
    try {
      importSaveText(raw, slot, localStorage, saveContextFor(contentOf(this)));
      this.page = 'load';
      this.cursor = slot;
      this.note = this.text('ui.saved');
    } catch (error) {
      this.page = 'load';
      this.cursor = slot;
      this.note = this.importErrorMessage(error);
    }
    if (this.scene.isActive()) this.redraw();
  }

  private rows(): Row[] {
    if (this.page === 'controls') {
      return [{ label: this.text('controls.close'), run: () => { this.page = 'root'; this.cursor = 0; } }];
    }
    if (this.page === 'confirmNew') {
      return [
        { label: this.text('menu.confirm'), run: () => this.begin(null) },
        { label: this.text('menu.cancel'), run: () => { this.page = 'root'; this.cursor = 0; } },
      ];
    }
    if (this.page === 'confirmDelete') {
      return [
        {
          label: this.text('menu.confirm'),
          run: () => {
            try {
              if (this.target !== null && this.target !== 'auto') deleteSaveSlot(localStorage, this.target);
            } catch (error) {
              this.note = saveErrorMessage(error);
            }
            this.page = 'load';
            this.cursor = 0;
          },
        },
        { label: this.text('menu.cancel'), run: () => { this.page = 'slot'; this.cursor = 0; } },
      ];
    }
    if (this.page === 'importSlot') {
      const slots: Row[] = ([0, 1, 2] as SaveSlot[]).map((slot) => ({
        label: this.text('menu.slot', { n: slot + 1 }),
        run: () => void this.importInto(slot),
      }));
      slots.push({ label: this.text('menu.back'), run: () => { this.page = 'root'; this.cursor = 0; } });
      return slots;
    }
    if (this.page === 'slot') {
      const store = this.store();
      const target = this.target;
      if (target === null) {
        this.page = 'load';
        return this.rows();
      }
      const blob = this.blobOf(store, target);
      const rows: Row[] = [];
      if (blob) {
        rows.push({ label: this.text('menu.load'), run: () => this.loadTarget(target) });
      }
      if (blob && target !== 'auto') {
        rows.push({ label: this.text('menu.delete'), run: () => { this.page = 'confirmDelete'; this.cursor = 0; } });
      }
      if (blob) {
        rows.push({ label: this.text('menu.export'), run: () => this.exportTarget(target) });
      }
      if (target !== 'auto') {
        rows.push({ label: this.text('menu.import'), run: () => { this.page = 'importSlot'; this.cursor = 0; } });
      }
      rows.push({ label: this.text('menu.back'), run: () => { this.page = 'load'; this.cursor = 0; } });
      return rows;
    }
    if (this.page === 'load') {
      const store = this.store();
      const rows: Row[] = ([0, 1, 2] as SaveSlot[]).map((slot) => ({
        label: this.slotLabel(store, slot),
        run: () => this.openSlot(store, slot),
      }));
      rows.push({
        label: this.slotLabel(store, 'auto'),
        run: () => this.openSlot(store, 'auto'),
      });
      rows.push({ label: this.text('menu.import'), run: () => { this.page = 'importSlot'; this.cursor = 0; } });
      rows.push({ label: this.text('menu.back'), run: () => { this.page = 'root'; this.cursor = 0; } });
      return rows;
    }
    this.storeNote = '';
    const store = this.store();
    const hasAuto = store.autosave !== null;
    const hasAny = hasAuto || store.slots.some((blob) => blob !== null);
    const rootRows: Row[] = [
      {
        label: this.text('menu.new'),
        run: () => {
          if (hasAny) {
            this.page = 'confirmNew';
            this.cursor = 0;
          } else this.begin(null);
        },
      },
    ];
    if (hasAuto) {
      rootRows.push({ label: this.text('menu.continue'), run: () => this.loadTarget('auto') });
    }
    if (hasAny) {
      rootRows.push({ label: this.text('menu.load'), run: () => { this.page = 'load'; this.cursor = 0; this.note = ''; } });
    }
    rootRows.push({
      label: this.text('menu.import'),
      run: () => { this.page = 'importSlot'; this.cursor = 0; this.note = ''; },
    });
    rootRows.push({
      label: this.text('menu.settings'),
      run: () => this.scene.start('Settings', { returnTo: 'Title' }),
    });
    rootRows.push({ label: this.text('menu.controls'), run: () => { this.page = 'controls'; this.cursor = 0; } });
    return rootRows;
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
    const title = this.draw.text(SCREEN_W / 2, 28, t(tree, 'game.title'), { size: 22, color: GOLD, align: 'center' });
    title.setOrigin(0.5, 0);
    const sub = this.draw.text(SCREEN_W / 2, 58, t(tree, 'game.subtitle'), { size: 10, color: MUTED, align: 'center', width: 280 });
    sub.setOrigin(0.5, 0);

    if (this.page === 'controls') {
      this.draw.text(104, 84, t(tree, 'controls.title'), { size: 12, color: GOLD });
      CONTROL_KEYS.forEach((key, index) => {
        this.draw.text(104, 104 + index * 12, t(tree, key), { size: 8, color: INK, width: 280 });
      });
      this.drawHint(tree);
      return;
    }

    if (this.page === 'confirmNew') {
      this.draw.text(SCREEN_W / 2, 86, this.text('menu.confirm_new'), {
        size: 9,
        color: INK,
        align: 'center',
        width: 272,
      }).setOrigin(0.5, 0);
    } else if (this.page === 'confirmDelete') {
      this.draw.text(SCREEN_W / 2, 96, this.text('menu.confirm_delete'), {
        size: 10,
        color: INK,
        align: 'center',
        width: 272,
      }).setOrigin(0.5, 0);
    } else if (this.page === 'slot' && this.target !== null) {
      const store = this.store();
      this.draw.text(SCREEN_W / 2, 82, this.slotLabel(store, this.target), {
        size: 9,
        color: GOLD,
        align: 'center',
        width: 272,
      }).setOrigin(0.5, 0);
    } else if (this.page === 'importSlot') {
      this.draw.text(SCREEN_W / 2, 82, this.text('menu.import'), { size: 10, color: GOLD }).setOrigin(0.5, 0);
    }

    const rows = this.rows();
    if (this.cursor >= rows.length) this.cursor = 0;
    const compact = rows.length > 5;
    const step = compact ? 19 : 22;
    const startY = this.page === 'confirmNew' || this.page === 'slot' || this.page === 'importSlot' || this.page === 'confirmDelete'
      ? 150
      : this.page === 'load'
        ? 84
        : compact
          ? 86
          : 96;
    rows.forEach((row, index) => {
      const y = startY + index * step;
      const text = this.draw.text(SCREEN_W / 2, y, row.label, {
        size: compact ? 9 : 11,
        color: index === this.cursor ? GOLD : INK,
        align: 'center',
        width: 280,
      });
      text.setOrigin(0.5, 0);
      this.draw.zone(100, y, 280, 18, () => {
        this.cursor = index;
        row.run();
        if (this.scene.isActive()) this.redraw();
      });
    });
    const noteText = this.note || this.storeNote;
    if (noteText) {
      const note = this.draw.text(SCREEN_W / 2, 224, noteText, {
        size: 8,
        color: MUTED,
        align: 'center',
        width: 280,
      });
      note.setOrigin(0.5, 0);
    }
    this.drawHint(tree);
  }

  private drawHint(tree: ReturnType<typeof i18nOf>): void {
    const storage = this.draw.text(SCREEN_W / 2, 240, t(tree, 'menu.storage_note'), {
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
