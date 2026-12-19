import type { GameState } from '../core/schemas';
import {
  deleteSaveSlot,
  emptyStore,
  exportSaveText,
  importSaveText,
  loadAutosave,
  loadSlot,
  readStore,
  SaveError,
  saveErrorMessage,
  type SaveContext,
  type SaveSlot,
  type SaveStore,
  type SaveTarget,
} from '../systems/SaveSystem';
import { saveDownloadName, slotSummary } from './saveFiles';
import { isCancel, isConfirmOrInteract, menuDir } from './widgets';

export type TitlePage =
  | 'root'
  | 'load'
  | 'slot'
  | 'controls'
  | 'confirmNew'
  | 'confirmDelete'
  | 'confirmLoad'
  | 'importSlot';

export interface TitleRow {
  label: string;
  run: () => void | Promise<void>;
}

export interface TitleControllerDeps {
  storage: Storage;
  context: SaveContext;
  text: (key: string, vars?: Record<string, string | number>) => string;
  heroName?: (id: string) => string;
  onNewGame: () => void;
  onLoadState: (state: GameState) => void;
  onSettings: () => void;
  download?: (name: string, text: string) => void;
  pickFile?: () => Promise<string | null>;
  now?: () => Date;
  onChanged?: () => void;
}

/**
 * Pure state machine behind the title screen (03 §4.1).
 * Renderer (`TitleScene`) only draws `page`, `cursor`, `rows()` and forwards keys.
 */
export class TitleController {
  page: TitlePage = 'root';
  cursor = 0;
  note = '';
  storeNote = '';
  target: SaveTarget | null = null;
  pendingLoad: SaveTarget | null = null;

  constructor(private readonly deps: TitleControllerDeps) {}

  reset(): void {
    this.page = 'root';
    this.cursor = 0;
    this.note = '';
    this.storeNote = '';
    this.target = null;
    this.pendingLoad = null;
  }

  text(key: string, vars?: Record<string, string | number>): string {
    return this.deps.text(key, vars);
  }

  handleKey(code: string): void {
    const rows = this.rows();
    const dir = menuDir(code);
    if (dir === 'up' || dir === 'down') {
      if (rows.length > 0) {
        this.cursor = dir === 'up' ? (this.cursor - 1 + rows.length) % rows.length : (this.cursor + 1) % rows.length;
      }
      return;
    }
    if (isCancel(code) && this.page !== 'root') {
      this.goBack();
      return;
    }
    if (isConfirmOrInteract(code)) {
      void rows[this.cursor]?.run();
    }
  }

  goBack(): void {
    this.note = '';
    switch (this.page) {
      case 'slot':
        this.page = 'load';
        break;
      case 'confirmDelete':
      case 'confirmLoad':
        this.page = 'slot';
        break;
      case 'importSlot':
        this.page = 'load';
        break;
      case 'confirmNew':
      case 'load':
      case 'controls':
      default:
        this.page = 'root';
        break;
    }
    this.cursor = 0;
  }

  store(): SaveStore {
    this.storeNote = '';
    try {
      const store = readStore(this.deps.storage, this.deps.context);
      if (store.errors[0]) this.storeNote = saveErrorMessage(store.errors[0]);
      return store;
    } catch (error) {
      this.storeNote = saveErrorMessage(error);
      return emptyStore();
    }
  }

  blobOf(store: SaveStore, target: SaveTarget) {
    return target === 'auto' ? store.autosave : store.slots[target];
  }

  slotLabel(store: SaveStore, target: SaveTarget): string {
    const name = target === 'auto' ? this.text('menu.autosave') : this.text('menu.slot', { n: target + 1 });
    const blob = this.blobOf(store, target);
    if (!blob) return `${name}: ${this.text('menu.slot_empty')}`;
    const summary = slotSummary(blob, this.deps.heroName);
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

  private performLoad(target: SaveTarget): void {
    this.note = '';
    try {
      const state =
        target === 'auto'
          ? loadAutosave(this.deps.storage, this.deps.context)
          : loadSlot(this.deps.storage, target, this.deps.context);
      if (!state) {
        this.note = this.text('menu.empty');
      } else {
        this.page = 'slot';
        this.cursor = 0;
        this.deps.onLoadState(state);
        return;
      }
    } catch (error) {
      this.note = saveErrorMessage(error);
    }
    this.page = 'slot';
    this.cursor = 0;
  }

  private exportTarget(target: SaveTarget): void {
    try {
      const text = exportSaveText(this.deps.storage, target);
      if (!text) {
        this.note = this.text('menu.empty');
        return;
      }
      const name = saveDownloadName(target, this.deps.now?.() ?? new Date());
      this.deps.download?.(name, text);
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

  async importInto(slot: SaveSlot): Promise<void> {
    const raw = await this.deps.pickFile?.();
    if (raw === null || raw === undefined) return;
    try {
      importSaveText(raw, slot, this.deps.storage, this.deps.context, this.deps.now?.() ?? new Date());
      this.page = 'load';
      this.cursor = slot;
      this.note = this.text('ui.saved');
    } catch (error) {
      this.page = 'load';
      this.cursor = slot;
      this.note = this.importErrorMessage(error);
    }
    this.deps.onChanged?.();
  }

  rows(): TitleRow[] {
    if (this.page === 'controls') {
      return [{ label: this.text('controls.close'), run: () => { this.page = 'root'; this.cursor = 0; } }];
    }
    if (this.page === 'confirmNew') {
      return [
        { label: this.text('menu.confirm'), run: () => this.deps.onNewGame() },
        { label: this.text('menu.cancel'), run: () => { this.page = 'root'; this.cursor = 0; } },
      ];
    }
    if (this.page === 'confirmLoad') {
      const target = this.pendingLoad ?? this.target;
      return [
        {
          label: this.text('menu.confirm'),
          run: () => {
            if (target !== null) this.performLoad(target);
          },
        },
        { label: this.text('menu.cancel'), run: () => { this.page = 'slot'; this.cursor = 0; } },
      ];
    }
    if (this.page === 'confirmDelete') {
      return [
        {
          label: this.text('menu.confirm'),
          run: () => {
            try {
              if (this.target !== null && this.target !== 'auto') deleteSaveSlot(this.deps.storage, this.target);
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
      const slots: TitleRow[] = ([0, 1, 2] as SaveSlot[]).map((slot) => ({
        label: this.text('menu.slot', { n: slot + 1 }),
        run: () => this.importInto(slot),
      }));
      slots.push({ label: this.text('menu.back'), run: () => this.goBack() });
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
      const rows: TitleRow[] = [];
      if (blob) {
        rows.push({
          label: this.text('menu.load'),
          run: () => {
            this.pendingLoad = target;
            this.page = 'confirmLoad';
            this.cursor = 0;
            this.note = '';
          },
        });
      }
      if (blob && target !== 'auto') {
        rows.push({
          label: this.text('menu.delete'),
          run: () => {
            this.page = 'confirmDelete';
            this.cursor = 0;
          },
        });
      }
      if (blob) {
        rows.push({ label: this.text('menu.export'), run: () => this.exportTarget(target) });
      }
      if (target !== 'auto') {
        rows.push({
          label: this.text('menu.import'),
          run: () => {
            this.page = 'importSlot';
            this.cursor = 0;
          },
        });
      }
      rows.push({ label: this.text('menu.back'), run: () => this.goBack() });
      return rows;
    }
    if (this.page === 'load') {
      const store = this.store();
      const rows: TitleRow[] = ([0, 1, 2] as SaveSlot[]).map((slot) => ({
        label: this.slotLabel(store, slot),
        run: () => this.openSlot(store, slot),
      }));
      rows.push({
        label: this.slotLabel(store, 'auto'),
        run: () => this.openSlot(store, 'auto'),
      });
      rows.push({
        label: this.text('menu.import'),
        run: () => {
          this.page = 'importSlot';
          this.cursor = 0;
        },
      });
      rows.push({ label: this.text('menu.back'), run: () => this.goBack() });
      return rows;
    }
    const store = this.store();
    const hasAuto = store.autosave !== null;
    const hasAny = hasAuto || store.slots.some((blob) => blob !== null);
    const rootRows: TitleRow[] = [
      {
        label: this.text('menu.new'),
        run: () => {
          if (hasAny) {
            this.page = 'confirmNew';
            this.cursor = 0;
          } else this.deps.onNewGame();
        },
      },
    ];
    if (hasAuto) {
      rootRows.push({ label: this.text('menu.continue'), run: () => this.performLoad('auto') });
    }
    if (hasAny) {
      rootRows.push({
        label: this.text('menu.load'),
        run: () => {
          this.page = 'load';
          this.cursor = 0;
          this.note = '';
        },
      });
    }
    rootRows.push({
      label: this.text('menu.import'),
      run: () => {
        this.page = 'importSlot';
        this.cursor = 0;
        this.note = '';
      },
    });
    rootRows.push({ label: this.text('menu.settings'), run: () => this.deps.onSettings() });
    rootRows.push({
      label: this.text('menu.controls'),
      run: () => {
        this.page = 'controls';
        this.cursor = 0;
      },
    });
    return rootRows;
  }
}
