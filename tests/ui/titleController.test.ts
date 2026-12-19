import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createNewGame } from '../../src/systems/GameFactory';
import { SAVE_AUTO_KEY, saveContextFor, saveToSlot, type SaveContext } from '../../src/systems/SaveSystem';
import { TitleController, type TitleControllerDeps } from '../../src/ui/titleController';
import { content } from '../helpers';

const LABELS: Record<string, string> = {
  'menu.new': 'Новая игра',
  'menu.continue': 'Продолжить',
  'menu.load': 'Загрузить',
  'menu.import': 'Импортировать',
  'menu.settings': 'Настройки',
  'menu.controls': 'Управление',
  'menu.slot': 'Слот {n}',
  'menu.autosave': 'Автосохранение',
  'menu.slot_empty': 'Пусто',
  'menu.empty': 'Пусто',
  'menu.delete': 'Удалить',
  'menu.export': 'Экспортировать',
  'menu.back': 'Назад',
  'menu.confirm': 'Подтвердить',
  'menu.cancel': 'Отмена',
  'menu.confirm_new': 'Начать новую игру? Автосохранение будет перезаписано при следующем сохранении. Ручные слоты останутся.',
  'menu.confirm_load': 'Загрузить сохранение? Несохранённый прогресс будет потерян.',
  'menu.confirm_delete': 'Удалить это сохранение?',
  'menu.error_import_format': 'Файл не похож на сохранение «Последней фрески»',
  'menu.error_import_version': 'Неподдерживаемая версия сохранения',
  'menu.error_import_write': 'Не удалось записать сохранение: хранилище браузера недоступно',
  'controls.close': 'Закрыть',
  'ui.saved': 'Сохранено',
};

const HERO_NAMES: Record<string, string> = { gleb: 'Глеб', lera: 'Лера', sonya: 'Соня', timur: 'Тимур', mark: 'Марк' };

function text(key: string, vars?: Record<string, string | number>): string {
  let value = LABELS[key] ?? key;
  for (const [name, replacement] of Object.entries(vars ?? {})) value = value.replace(`{${name}}`, String(replacement));
  return value;
}

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => data.delete(key),
    setItem: (key, value) => data.set(key, value),
  };
}

interface Harness {
  controller: TitleController;
  storage: Storage;
  onNewGame: ReturnType<typeof vi.fn>;
  onLoadState: ReturnType<typeof vi.fn>;
  onSettings: ReturnType<typeof vi.fn>;
  download: ReturnType<typeof vi.fn>;
  pickFile: ReturnType<typeof vi.fn>;
}

async function harness(storage: Storage = memory(), overrides: Partial<TitleControllerDeps> = {}): Promise<Harness> {
  const db = await content();
  const context: SaveContext = saveContextFor(db);
  const onNewGame = vi.fn();
  const onLoadState = vi.fn();
  const onSettings = vi.fn();
  const download = vi.fn();
  const pickFile = (overrides.pickFile as ReturnType<typeof vi.fn> | undefined) ?? vi.fn(async (): Promise<string | null> => null);
  const deps: TitleControllerDeps = {
    storage,
    context,
    text,
    heroName: (id) => HERO_NAMES[id] ?? id,
    onNewGame,
    onLoadState,
    onSettings,
    download,
    pickFile,
    now: () => new Date(2026, 11, 16, 14, 7),
    ...overrides,
  };
  return { controller: new TitleController(deps), storage, onNewGame, onLoadState, onSettings, download, pickFile };
}

function rowRun(controller: TitleController, label: string): Promise<void> | void {
  const row = controller.rows().find((entry) => entry.label === label || entry.label.startsWith(`${label}:`));
  if (!row) throw new Error(`row not found: ${label}; have ${controller.rows().map((entry) => entry.label).join(' | ')}`);
  return row.run();
}

async function withSavedSlot(seed = 42): Promise<{ h: Harness; state: ReturnType<typeof createNewGame>; storage: Storage }> {
  const db = await content();
  const context = saveContextFor(db);
  const storage = memory();
  const state = { ...createNewGame(db, seed), playTimeSec: 125 };
  saveToSlot(storage, 0, state, 'Вестибюль · 3 мин', context, new Date(2026, 0, 2, 9, 5));
  const h = await harness(storage);
  return { h, state, storage };
}

describe('title controller scenario flows', () => {
  it('starts a new game directly on empty storage, otherwise asks for confirmation', async () => {
    const empty = await harness(memory());
    expect(empty.controller.rows().map((row) => row.label)).toEqual([
      'Новая игра',
      'Импортировать',
      'Настройки',
      'Управление',
    ]);
    await rowRun(empty.controller, 'Новая игра');
    expect(empty.onNewGame).toHaveBeenCalledTimes(1);

    const { h } = await withSavedSlot();
    expect(h.controller.rows().map((row) => row.label)).not.toContain('Продолжить');
    await rowRun(h.controller, 'Новая игра');
    expect(h.controller.page).toBe('confirmNew');
    expect(h.controller.rows().map((row) => row.label)).toEqual(['Подтвердить', 'Отмена']);
    await rowRun(h.controller, 'Отмена');
    expect(h.controller.page).toBe('root');
    expect(h.onNewGame).not.toHaveBeenCalled();
    await rowRun(h.controller, 'Новая игра');
    await rowRun(h.controller, 'Подтвердить');
    expect(h.onNewGame).toHaveBeenCalledTimes(1);
  });

  it('confirms the selected title row with KeyE like Enter/Z', async () => {
    const empty = await harness(memory());
    empty.controller.handleKey('KeyE');
    expect(empty.onNewGame).toHaveBeenCalledTimes(1);

    const { h } = await withSavedSlot();
    h.controller.handleKey('ArrowDown');
    h.controller.handleKey('ArrowUp');
    h.controller.handleKey('KeyE');
    expect(h.controller.page).toBe('confirmNew');
    expect(h.onNewGame).not.toHaveBeenCalled();
    h.controller.handleKey('KeyE');
    expect(h.onNewGame).toHaveBeenCalledTimes(1);
  });

  it('shows Continue only with an autosave and returns from settings/controls via cancel', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const state = createNewGame(db, 9);
    saveToSlot(storage, 0, state, 'slot', context);
    // Add an autosave through the same API used by Session.
    const { autosave } = await import('../../src/systems/SaveSystem');
    autosave(storage, { ...state, seed: 10 }, 'auto', context);
    const h = await harness(storage);
    expect(h.controller.rows().map((row) => row.label)).toContain('Продолжить');
    await rowRun(h.controller, 'Продолжить');
    expect(h.onLoadState).toHaveBeenCalledTimes(1);
    expect((h.onLoadState.mock.calls[0]?.[0] as { seed: number }).seed).toBe(10);

    h.controller.reset();
    await rowRun(h.controller, 'Настройки');
    expect(h.onSettings).toHaveBeenCalledTimes(1);
    await rowRun(h.controller, 'Управление');
    expect(h.controller.page).toBe('controls');
    expect(h.controller.rows().map((row) => row.label)).toEqual(['Закрыть']);
    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('root');
  });

  it('renders slot cards with date/time, game time and active group, and refuses empty slots', async () => {
    const { h } = await withSavedSlot();
    await rowRun(h.controller, 'Загрузить');
    expect(h.controller.page).toBe('load');
    const labels = h.controller.rows().map((row) => row.label);
    expect(labels[0]).toContain('Слот 1');
    expect(labels[0]).toContain('02.01.2026 09:05');
    expect(labels[0]).toContain('02:05');
    expect(labels[0]).toContain('Глеб, Лера, Соня');
    expect(labels[1]).toBe('Слот 2: Пусто');
    expect(labels[3]).toBe('Автосохранение: Пусто');

    await rowRun(h.controller, 'Слот 2: Пусто');
    expect(h.controller.note).toBe('Пусто');
    expect(h.controller.page).toBe('load');

    await rowRun(h.controller, 'Слот 1');
    expect(h.controller.page).toBe('slot');
    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('load');
    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('root');
  });

  it('asks for load confirmation on the slot page and cancels back without loading', async () => {
    const { h, state } = await withSavedSlot();
    await rowRun(h.controller, 'Загрузить');
    await rowRun(h.controller, 'Слот 1');
    const slotLabels = h.controller.rows().map((row) => row.label);
    expect(slotLabels).toEqual(['Загрузить', 'Удалить', 'Экспортировать', 'Импортировать', 'Назад']);

    await rowRun(h.controller, 'Загрузить');
    expect(h.controller.page).toBe('confirmLoad');
    expect(h.controller.pendingLoad).toBe(0);
    expect(h.controller.text('menu.confirm_load')).toContain('Несохранённый прогресс');
    expect(h.onLoadState).not.toHaveBeenCalled();
    expect(h.controller.rows().map((row) => row.label)).toEqual(['Подтвердить', 'Отмена']);

    await rowRun(h.controller, 'Отмена');
    expect(h.controller.page).toBe('slot');
    expect(h.onLoadState).not.toHaveBeenCalled();
    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('load');
    await rowRun(h.controller, 'Слот 1');
    await rowRun(h.controller, 'Загрузить');
    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('slot');

    await rowRun(h.controller, 'Загрузить');
    await rowRun(h.controller, 'Подтвердить');
    expect(h.onLoadState).toHaveBeenCalledTimes(1);
    expect((h.onLoadState.mock.calls[0]?.[0] as { seed: number }).seed).toBe(state.seed);
  });

  it('confirms deletion and deletes only the selected manual slot', async () => {
    const { h } = await withSavedSlot();
    const storage = h.storage;
    const db = await content();
    const context = saveContextFor(db);
    saveToSlot(storage, 1, createNewGame(db, 43), 'slot2', context);
    const { autosave } = await import('../../src/systems/SaveSystem');
    autosave(storage, createNewGame(db, 44), 'auto', context);

    await rowRun(h.controller, 'Загрузить');
    await rowRun(h.controller, 'Слот 1');
    await rowRun(h.controller, 'Удалить');
    expect(h.controller.page).toBe('confirmDelete');
    await rowRun(h.controller, 'Отмена');
    expect(h.controller.page).toBe('slot');
    expect(storage.getItem('game.save.v2.slot1')).not.toBeNull();

    await rowRun(h.controller, 'Удалить');
    await rowRun(h.controller, 'Подтвердить');
    expect(h.controller.page).toBe('load');
    expect(storage.getItem('game.save.v2.slot1')).toBeNull();
    expect(storage.getItem('game.save.v2.slot2')).not.toBeNull();
    expect(storage.getItem(SAVE_AUTO_KEY)).not.toBeNull();
  });

  it('exports JSON from the slot page and reports the downloaded file', async () => {
    const { h } = await withSavedSlot();
    const storage = h.storage;
    await rowRun(h.controller, 'Загрузить');
    await rowRun(h.controller, 'Слот 1');
    await rowRun(h.controller, 'Экспортировать');
    expect(h.download).toHaveBeenCalledTimes(1);
    const [name, text] = h.download.mock.calls[0] as [string, string];
    expect(name).toBe('lastfresco-save-slot1-20261216-1407.json');
    expect(text).toBe(storage.getItem('game.save.v2.slot1'));
    expect(h.controller.note).toContain(name);
  });

  it('imports a file into a chosen slot, keeps autosave and raises readable errors', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const autoState = createNewGame(db, 50);
    const { autosave } = await import('../../src/systems/SaveSystem');
    autosave(storage, autoState, 'auto', context);
    const autoRaw = storage.getItem(SAVE_AUTO_KEY);
    const imported = JSON.stringify(createNewGame(db, 77));
    const h = await harness(storage, { pickFile: vi.fn(async () => imported) });

    await rowRun(h.controller, 'Импортировать');
    expect(h.controller.page).toBe('importSlot');
    expect(h.controller.rows().map((row) => row.label)).toEqual(['Слот 1', 'Слот 2', 'Слот 3', 'Назад']);
    await Promise.resolve(rowRun(h.controller, 'Слот 2'));
    expect(h.pickFile).toHaveBeenCalledTimes(1);
    expect(h.controller.page).toBe('load');
    expect(h.controller.cursor).toBe(1);
    expect(h.controller.note).toBe('Сохранено');
    expect(storage.getItem('game.save.v2.slot2')).not.toBeNull();
    expect(storage.getItem(SAVE_AUTO_KEY)).toBe(autoRaw);

    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('root');
    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('root');

    // Cancelled picker leaves the page untouched.
    const cancelled = await harness(memory(), { pickFile: vi.fn(async () => null) });
    await rowRun(cancelled.controller, 'Импортировать');
    await Promise.resolve(rowRun(cancelled.controller, 'Слот 1'));
    expect(cancelled.controller.page).toBe('importSlot');

    // Broken JSON and unsupported versions map to menu.error_import_*.
    const bad = await harness(memory(), { pickFile: vi.fn(async () => '{bad') });
    await rowRun(bad.controller, 'Импортировать');
    await Promise.resolve(rowRun(bad.controller, 'Слот 1'));
    expect(bad.controller.page).toBe('load');
    expect(bad.controller.note).toBe(LABELS['menu.error_import_format']);

    const old = await harness(memory(), { pickFile: vi.fn(async () => JSON.stringify({ schemaVersion: 99 })) });
    await rowRun(old.controller, 'Импортировать');
    await Promise.resolve(rowRun(old.controller, 'Слот 1'));
    expect(old.controller.note).toBe(LABELS['menu.error_import_version']);

    h.controller.goBack();
    await rowRun(h.controller, 'Импортировать');
    h.controller.handleKey('Escape');
    expect(h.controller.page).toBe('load');
  });

  it('wires the scene to the confirm-load message and controller/layout modules', () => {
    const scene = readFileSync(path.resolve('src/scenes/TitleScene.ts'), 'utf8');
    expect(scene).toContain('menu.confirm_load');
    expect(scene).toContain('TitleController');
    expect(scene).toContain('titleLayout');
  });
});
