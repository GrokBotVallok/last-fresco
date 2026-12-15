import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { createNewGame } from '../../src/systems/GameFactory';
import { autosave, loadAutosave, loadSlot, migrate, saveToSlot } from '../../src/systems/SaveSystem';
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

describe('SaveSystem', () => {
  it('migrates a version 0 snapshot', async () => {
    const db = await content();
    const current = createNewGame(db, 9);
    const legacy: Record<string, unknown> = { ...current, schemaVersion: 0 };
    delete legacy.floorItems;
    delete legacy.stepsSinceEncounter;
    delete legacy.charges;
    const next = migrate(legacy);
    expect(next.schemaVersion).toBe(SCHEMA_VERSION);
    expect(next.floorItems).toEqual([]);
    expect(next.stepsSinceEncounter).toBe(0);
    expect(next.charges).toEqual({});
    expect(next.seed).toBe(9);
  });

  it('keeps three manual slots apart from the autosave', async () => {
    const db = await content();
    const storage = memory();
    const first = createNewGame(db, 1);
    const second = createNewGame(db, 2);
    const third = createNewGame(db, 3);
    saveToSlot(storage, 0, first, 'холл');
    saveToSlot(storage, 1, second, 'коридор');
    saveToSlot(storage, 2, third, 'кабинет');
    autosave(storage, { ...first, playTimeSec: 40 }, 'авто');
    expect(loadSlot(storage, 0)?.seed).toBe(1);
    expect(loadSlot(storage, 1)?.seed).toBe(2);
    expect(loadSlot(storage, 2)?.seed).toBe(3);
    expect(loadAutosave(storage)?.playTimeSec).toBe(40);
    expect(loadSlot(storage, 0)?.playTimeSec).toBe(0);
  });
});
