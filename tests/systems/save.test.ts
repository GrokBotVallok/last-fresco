import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { createNewGame } from '../../src/systems/GameFactory';
import {
  autosave,
  LEGACY_SAVE_KEY,
  loadAutosave,
  loadSlot,
  migrate,
  readStore,
  SAVE_AUTO_KEY,
  SAVE_KEYS,
  SAVE_REJECTED_MESSAGE,
  SAVE_SLOT_KEYS,
  SaveError,
  saveToSlot,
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

const PROTOTYPE_HERO_IDS = ['gleb', 'lera', 'timur', 'sonya', 'mark'];

/** Rebuilds the shape the old vertical-slice v1 SaveSystem wrote. */
function legacySnapshot(db: ContentDB, seed: number): Record<string, unknown> {
  const current = createNewGame(db, seed);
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
  return legacy;
}

describe('SaveSystem', () => {
  it('migrates a version 1 snapshot to v2 and canonicalizes group ids', async () => {
    const db = await content();
    const knownHeroIds = db.heroes.map((hero) => hero.id);
    const legacy = {
      ...legacySnapshot(db, 9),
      activeGroupId: 'g2',
    };

    const next = migrate(legacy, { knownHeroIds });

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

    expect(next.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(next.activeGroupId).toBe('group_b');
    for (const group of next.groups) {
      for (const member of group.members) {
        expect(next.heroes.find((hero) => hero.id === member)?.groupId).toBe(group.id);
      }
    }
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
    expect(next.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
  });

  it('converts legacy string floor items to the room entry tile', async () => {
    const db = await content();
    const knownHeroIds = db.heroes.map((hero) => hero.id);
    const legacy = {
      ...legacySnapshot(db, 3),
      floorItems: { hall: ['medkit', { itemId: 'lighter', x: 1, y: 2 }] },
    };

    const next = migrate(legacy, { knownHeroIds, roomEntry: { hall: { x: 7, y: 8 } } });

    expect(next.floorItems).toEqual({
      hall: [
        { itemId: 'medkit', x: 7, y: 8 },
        { itemId: 'lighter', x: 1, y: 2 },
      ],
    });
  });

  it('repairs group invariants and falls back to a valid active group', async () => {
    const db = await content();
    const knownHeroIds = db.heroes.map((hero) => hero.id);
    const base = createNewGame(db, 6);
    const broken = {
      ...legacySnapshot(db, 6),
      activeGroupId: 'missing',
      heroes: base.heroes.map((hero) => {
        if (hero.id === 'lev') return { ...hero, alive: false, hp: 0 };
        if (hero.id === 'mira') return { ...hero, groupId: '' };
        return hero;
      }),
      groups: base.groups.map((group) =>
        group.id === 'g2' ? { ...group, members: group.members.filter((id) => id !== 'mira') } : group,
      ),
    };

    const next = migrate(broken, { knownHeroIds });

    expect(next.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(next.activeGroupId).toBe('group_a');
    const lev = next.heroes.find((hero) => hero.id === 'lev');
    expect(lev?.groupId).toBe('');
    for (const group of next.groups) {
      expect(group.members.length).toBeGreaterThan(0);
      expect(group.members.length).toBeLessThanOrEqual(3);
      expect(group.members).not.toContain('lev');
      for (const member of group.members) {
        expect(next.heroes.find((hero) => hero.id === member)?.groupId).toBe(group.id);
      }
    }
    const living = next.heroes.filter((hero) => hero.alive).map((hero) => hero.id);
    const members = next.groups.flatMap((group) => group.members);
    expect(members.sort()).toEqual(living.sort());
  });

  it('rejects a save with more than two groups using a clear message', async () => {
    const db = await content();
    const knownHeroIds = db.heroes.map((hero) => hero.id);
    const base = createNewGame(db, 6);
    const threeGroups = {
      ...base,
      groups: [
        { ...base.groups[0]!, id: 'g1', members: ['lev'] },
        { ...base.groups[0]!, id: 'g2', members: ['asya', 'nina'] },
        { ...base.groups[0]!, id: 'g3', members: ['gleb', 'mira'] },
      ],
    };

    expect(() => migrate(threeGroups, { knownHeroIds })).toThrow(SaveError);
    expect(() => migrate(threeGroups, { knownHeroIds })).toThrow(SAVE_REJECTED_MESSAGE);
  });

  it('rejects the old vertical slice when its heroes are not in current content', async () => {
    const db = await content();
    const oldSlice = createNewGame(db, 5);

    try {
      migrate(oldSlice, { knownHeroIds: PROTOTYPE_HERO_IDS });
      throw new Error('expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(SaveError);
      expect((error as SaveError).message).toBe(SAVE_REJECTED_MESSAGE);
      expect((error as SaveError).code).toMatch(/^save\.heroes/);
    }
  });

  it('writes separate v2 JSON blobs under the four new keys', async () => {
    const db = await content();
    const storage = memory();
    const first = createNewGame(db, 1);
    const second = createNewGame(db, 2);
    const third = createNewGame(db, 3);
    const savedAt = new Date('2026-01-02T03:04:05.000Z');

    saveToSlot(storage, 0, first, 'A', savedAt);
    saveToSlot(storage, 1, second, 'B', savedAt);
    saveToSlot(storage, 2, third, 'C', savedAt);
    autosave(storage, { ...first, playTimeSec: 40 }, 'auto', savedAt);

    for (const key of SAVE_KEYS) expect(storage.getItem(key)).not.toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();

    const raw = JSON.parse(storage.getItem(SAVE_SLOT_KEYS[0]) ?? '{}') as Record<string, unknown>;
    expect(Object.keys(raw).sort()).toEqual(['label', 'savedAt', 'state']);
    expect(raw.label).toBe('A');
    expect(raw.savedAt).toBe(savedAt.toISOString());

    expect(loadSlot(storage, 0)?.seed).toBe(1);
    expect(loadSlot(storage, 1)?.seed).toBe(2);
    expect(loadSlot(storage, 2)?.seed).toBe(3);
    expect(loadAutosave(storage)?.playTimeSec).toBe(40);
    expect(loadSlot(storage, 0)?.playTimeSec).toBe(0);

    // Overwriting one slot leaves the others alone.
    saveToSlot(storage, 1, createNewGame(db, 22), 'B2', savedAt);
    expect(loadSlot(storage, 0)?.seed).toBe(1);
    expect(loadSlot(storage, 1)?.seed).toBe(22);
    expect(loadSlot(storage, 2)?.seed).toBe(3);
    expect(loadAutosave(storage)?.playTimeSec).toBe(40);
  });

  it('reads legacy storage once and migrates its shape into v2 keys', async () => {
    const db = await content();
    const knownHeroIds = db.heroes.map((hero) => hero.id);
    const storage = memory();
    const slot1 = { savedAt: '2025-01-01T00:00:00.000Z', label: 'Old A', state: legacySnapshot(db, 11) };
    const slot3 = { savedAt: '2025-01-02T00:00:00.000Z', label: 'Old C', state: legacySnapshot(db, 33) };
    const auto = { savedAt: '2025-01-03T00:00:00.000Z', label: 'Old auto', state: legacySnapshot(db, 44) };
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify({ slots: [slot1, null, slot3], autosave: auto }));

    const store = readStore(storage, { knownHeroIds });

    expect(store.slots[0]?.label).toBe('Old A');
    expect(store.slots[0]?.savedAt).toBe(slot1.savedAt);
    expect(store.slots[0]?.state.schemaVersion).toBe(2);
    expect(store.slots[0]?.state.seed).toBe(11);
    expect(store.slots[0]?.state.floorItems).toEqual({ hall: [{ itemId: 'lighter', x: 3, y: 4 }] });
    expect(store.slots[0]?.state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(store.slots[1]).toBeNull();
    expect(store.slots[2]?.state.seed).toBe(33);
    expect(store.autosave?.state.seed).toBe(44);

    expect(storage.getItem(SAVE_SLOT_KEYS[0])).not.toBeNull();
    expect(storage.getItem(SAVE_SLOT_KEYS[1])).toBeNull();
    expect(storage.getItem(SAVE_SLOT_KEYS[2])).not.toBeNull();
    expect(storage.getItem(SAVE_AUTO_KEY)).not.toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();

    // The next read uses the v2 keys.
    const again = readStore(storage, { knownHeroIds });
    expect(again.slots[0]?.state.seed).toBe(11);
    expect(again.autosave?.state.seed).toBe(44);
    expect(loadSlot(storage, 2, { knownHeroIds })?.seed).toBe(33);
    expect(loadAutosave(storage, { knownHeroIds })?.seed).toBe(44);
  });

  it('rejects legacy old-slice saves instead of loading them silently and keeps manual slots', async () => {
    const db = await content();
    const storage = memory();
    const legacyText = JSON.stringify({
      slots: [{ savedAt: '2025-01-01T00:00:00.000Z', label: 'Old slice', state: legacySnapshot(db, 7) }],
      autosave: null,
    });
    storage.setItem(LEGACY_SAVE_KEY, legacyText);

    const context = { knownHeroIds: PROTOTYPE_HERO_IDS };

    expect(() => readStore(storage, context)).toThrow(SaveError);
    expect(() => readStore(storage, context)).toThrow(SAVE_REJECTED_MESSAGE);
    expect(() => readStore(storage)).toThrow(SAVE_REJECTED_MESSAGE);
    expect(() => loadSlot(storage, 0, context)).toThrow(SAVE_REJECTED_MESSAGE);
    expect(() => loadAutosave(storage, context)).toThrow(SAVE_REJECTED_MESSAGE);

    // Nothing was rewritten or deleted: manual slots stay where they were.
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);
    for (const key of SAVE_KEYS) expect(storage.getItem(key)).toBeNull();
  });

  it('rejects corrupt v2 keys and incompatible v2 blobs with a clear message', async () => {
    const db = await content();
    const storage = memory();
    storage.setItem(SAVE_SLOT_KEYS[0], '{broken');
    expect(() => loadSlot(storage, 0)).toThrow(SaveError);
    expect(() => loadSlot(storage, 0)).toThrow(SAVE_REJECTED_MESSAGE);

    const second = memory();
    const oldState = createNewGame(db, 8);
    second.setItem(
      SAVE_SLOT_KEYS[1],
      JSON.stringify({ savedAt: '2025-01-01T00:00:00.000Z', label: 'Old', state: oldState }),
    );
    expect(() => loadSlot(second, 1, { knownHeroIds: PROTOTYPE_HERO_IDS })).toThrow(SAVE_REJECTED_MESSAGE);
  });

  it('normalizes an invalid activeGroupId when loading a v2 snapshot', async () => {
    const db = await content();
    const knownHeroIds = db.heroes.map((hero) => hero.id);
    const state = createNewGame(db, 12);
    const next = migrate({ ...state, activeGroupId: 'missing' }, { knownHeroIds });
    expect(next.groups.some((group) => group.id === next.activeGroupId)).toBe(true);
    expect(next.activeGroupId).toBe(next.groups[0]?.id);
  });
});
