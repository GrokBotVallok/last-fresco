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
  it('migrates a version 1 snapshot to v2', async () => {
    const db = await content();
    const current = createNewGame(db, 9);
    const legacy: Record<string, unknown> = {
      ...current,
      schemaVersion: 1,
      charges: { medkit: 2 },
      stepsSinceEncounter: 5,
      floorItems: [{ itemId: 'lighter', roomId: 'hall', x: 3, y: 4 }],
    };
    delete legacy.storyBag;
    delete legacy.counters;
    delete legacy.timers;
    delete legacy.repaint;
    delete legacy.finalChoice;
    const next = migrate(legacy);
    expect(next.schemaVersion).toBe(SCHEMA_VERSION);
    expect(next.schemaVersion).toBe(2);
    expect(next.floorItems).toEqual({ hall: [{ itemId: 'lighter', x: 3, y: 4 }] });
    expect(next.storyBag).toEqual([]);
    expect(next.counters).toEqual({ truth_count: 0, encounter_cooldown: 0 });
    expect(next.timers).toEqual([]);
    expect(next.repaint).toEqual({});
    expect(next.finalChoice).toBeNull();
    expect('charges' in next).toBe(false);
    expect('stepsSinceEncounter' in next).toBe(false);
    expect(next.seed).toBe(9);
  });

  it('fills v2 defaults when migrating a version 0 snapshot', async () => {
    const db = await content();
    const current = createNewGame(db, 4);
    const legacy: Record<string, unknown> = { ...current, schemaVersion: 0 };
    delete legacy.storyBag;
    delete legacy.floorItems;
    delete legacy.counters;
    delete legacy.timers;
    delete legacy.repaint;
    delete legacy.finalChoice;
    delete legacy.notesFound;
    delete legacy.roomsVisited;
    delete legacy.flags;
    const next = migrate(legacy);
    expect(next.schemaVersion).toBe(2);
    expect(next.storyBag).toEqual([]);
    expect(next.floorItems).toEqual({});
    expect(next.counters).toEqual({ truth_count: 0, encounter_cooldown: 0 });
    expect(next.timers).toEqual([]);
    expect(next.repaint).toEqual({});
    expect(next.finalChoice).toBeNull();
    expect(next.notesFound).toEqual([]);
    expect(next.roomsVisited).toEqual([]);
    expect(next.flags).toEqual({});
    expect(next.seed).toBe(4);
  });

  it('keeps three manual slots apart from the autosave', async () => {
    const db = await content();
    const storage = memory();
    const first = createNewGame(db, 1);
    const second = createNewGame(db, 2);
    const third = createNewGame(db, 3);
    saveToSlot(storage, 0, first, 'A');
    saveToSlot(storage, 1, second, 'B');
    saveToSlot(storage, 2, third, 'C');
    autosave(storage, { ...first, playTimeSec: 40 }, 'auto');
    expect(loadSlot(storage, 0)?.seed).toBe(1);
    expect(loadSlot(storage, 1)?.seed).toBe(2);
    expect(loadSlot(storage, 2)?.seed).toBe(3);
    expect(loadAutosave(storage)?.playTimeSec).toBe(40);
    expect(loadSlot(storage, 0)?.playTimeSec).toBe(0);
  });
});
