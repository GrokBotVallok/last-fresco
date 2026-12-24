import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { createNewGame } from '../../src/systems/GameFactory';
import {
  autosave,
  deleteSaveSlot,
  exportSaveText,
  importSaveText,
  loadAutosave,
  loadSlot,
  SAVE_AUTO_KEY,
  saveContextFor,
  SaveError,
  saveToSlot,
  type SaveContext,
} from '../../src/systems/SaveSystem';
import { content } from '../helpers';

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

function legacyState(db: Awaited<ReturnType<typeof content>>, seed: number): Record<string, unknown> {
  const current = createNewGame(db, seed) as unknown as Record<string, unknown>;
  const legacy: Record<string, unknown> = { ...current, schemaVersion: 1, floorItems: [] };
  delete legacy.storyBag;
  delete legacy.counters;
  delete legacy.timers;
  delete legacy.repaint;
  delete legacy.finalChoice;
  return legacy;
}

describe('save export/import/delete (03 §4.1, §9.1)', () => {
  it('exports the stored JSON and imports it into another slot without touching autosave', async () => {
    const db = await content();
    const context: SaveContext = saveContextFor(db);
    const storage = memory();
    const state = createNewGame(db, 7);
    saveToSlot(storage, 0, state, 'Слот-метка', context, new Date('2026-01-02T03:04:05.000Z'));
    autosave(storage, state, 'Авто-метка', context);
    const exported = exportSaveText(storage, 0);
    expect(exported).toBe(storage.getItem('game.save.v2.slot1'));
    expect(importSaveText(exported ?? '', 1, storage, context)).toMatchObject({ label: 'Слот-метка' });
    expect(loadSlot(storage, 1, context)?.seed).toBe(state.seed);
    expect(loadAutosave(storage, context)?.seed).toBe(state.seed);
    expect(storage.getItem('game.save.v2.slot3')).toBeNull();
  });

  it('accepts a raw v3 state and a v1 state (migrated to the current version)', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const state = createNewGame(db, 11);
    importSaveText(JSON.stringify(state), 0, storage, context);
    expect(loadSlot(storage, 0, context)?.seed).toBe(11);
    importSaveText(JSON.stringify(legacyState(db, 12)), 1, storage, context);
    const loaded = loadSlot(storage, 1, context);
    expect(loaded?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(loaded?.seed).toBe(12);
    const rawV2 = { ...createNewGame(db, 13), schemaVersion: 2 };
    importSaveText(JSON.stringify(rawV2), 2, storage, context);
    const loadedV2 = loadSlot(storage, 2, context);
    expect(loadedV2?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(loadedV2?.seed).toBe(13);
  });

  it('reports malformed JSON, unsupported version and storage write failures with distinct codes', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const codeOf = (fn: () => unknown): string => {
      try {
        fn();
      } catch (error) {
        return error instanceof SaveError ? error.code : 'unknown';
      }
      return '';
    };
    expect(codeOf(() => importSaveText('{not json', 0, storage, context))).toBe('save.import.format');
    expect(codeOf(() => importSaveText(JSON.stringify({ schemaVersion: 99 }), 0, storage, context))).toBe(
      'save.import.version',
    );
    const failing = memory();
    failing.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const state = createNewGame(db, 3);
    expect(codeOf(() => importSaveText(JSON.stringify(state), 0, failing, context))).toBe('save.import.write');
  });

  it('deletes a manual slot while keeping other slots and autosave intact', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const state = createNewGame(db, 5);
    saveToSlot(storage, 0, state, 's1', context);
    saveToSlot(storage, 1, state, 's2', context);
    autosave(storage, state, 'auto', context);
    deleteSaveSlot(storage, 0);
    expect(storage.getItem('game.save.v2.slot1')).toBeNull();
    expect(loadSlot(storage, 1, context)).not.toBeNull();
    expect(storage.getItem(SAVE_AUTO_KEY)).not.toBeNull();
    expect(exportSaveText(storage, 0)).toBeNull();
  });
});
