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
  saveContextFor,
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

const PROTOTYPE_HERO_IDS = ['gleb', 'lera', 'timur', 'sonya', 'mark'];

/** Rebuilds the shape the old vertical-slice v1 SaveSystem wrote. */
function legacySnapshot(db: ContentDB, seed: number): Record<string, unknown> {
  const current = createNewGame(db, seed);
  const legacy: Record<string, unknown> = {
    ...current,
    schemaVersion: 1,
    charges: { medkit: 2 },
    stepsSinceEncounter: 5,
    floorItems: [{ itemId: 'thermal_lamp', roomId: 'z1_porch', x: 3, y: 4 }],
  };
  delete legacy.storyBag;
  delete legacy.counters;
  delete legacy.timers;
  delete legacy.repaint;
  delete legacy.finalChoice;
  return legacy;
}

/** Legacy snapshot rejected by current content even with the real save context. */
function incompatibleLegacySnapshot(db: ContentDB, seed: number): Record<string, unknown> {
  const legacy = legacySnapshot(db, seed);
  const heroes = (legacy.heroes as Record<string, unknown>[]).map((hero, index) =>
    index === 0 ? { ...hero, id: 'legacy_hero' } : hero,
  );
  return { ...legacy, heroes };
}

/** Mirrors the entry-tile priority used by saveContextFor. */
function entryTilePriority(spawns: Record<string, { x: number; y: number }>): { x: number; y: number } {
  for (const name of ['entry', 'entry_b', 'party', 'party_a']) {
    const tile = spawns[name];
    if (tile) return tile;
  }
  for (const [name, tile] of Object.entries(spawns)) {
    if (name.startsWith('from_')) return tile;
  }
  return Object.values(spawns)[0];
}

describe('SaveSystem', () => {
  it('migrates a version 1 snapshot to the current schema version and canonicalizes group ids', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const legacy = {
      ...legacySnapshot(db, 9),
      activeGroupId: 'group_b',
    };

    const next = migrate(legacy, context);

    expect(next.schemaVersion).toBe(SCHEMA_VERSION);
    expect(next.schemaVersion).toBe(3);
    expect(next.floorItems).toEqual({ z1_porch: [{ itemId: 'thermal_lamp', x: 3, y: 4 }] });
    expect(next.deaths).toEqual([]);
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

  it('fills current-schema defaults when migrating a version 0 snapshot', async () => {
    const db = await content();
    const context = saveContextFor(db);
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

    const next = migrate(legacy, context);

    expect(next.schemaVersion).toBe(SCHEMA_VERSION);
    expect(next.storyBag).toEqual([]);
    expect(next.floorItems).toEqual({});
    expect(next.deaths).toEqual([]);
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

  it('migrates a v2 snapshot through 2 -> 3 keeping data and filling typed v3 defaults', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const current = createNewGame(db, 21);
    const v2: Record<string, unknown> = {
      ...current,
      schemaVersion: 2,
      flags: { intro_porch_seen: true },
      counters: { truth_count: 3, encounter_cooldown: 4 },
      storyBag: ['key_parlor'],
      notesFound: ['note_01'],
      roomsVisited: ['z1_porch', 'z1_vestibule'],
    };
    delete v2.timers;
    delete v2.repaint;
    delete v2.finalChoice;

    const next = migrate(v2, context);

    expect(next.schemaVersion).toBe(SCHEMA_VERSION);
    expect(next.schemaVersion).toBe(3);
    expect(next.seed).toBe(21);
    expect(next.flags.intro_porch_seen).toBe(true);
    expect(next.counters).toEqual({ truth_count: 3, encounter_cooldown: 4 });
    expect(next.storyBag).toEqual(['key_parlor']);
    expect(next.notesFound).toEqual(['note_01']);
    expect(next.roomsVisited).toEqual(['z1_porch', 'z1_vestibule']);
    expect(next.timers).toEqual([]);
    expect(next.repaint).toEqual({});
    expect(next.finalChoice).toBeNull();
  });

  it('defaults deaths to [] for older v2 saves and round-trips death records (#32)', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const state = createNewGame(db, 8);
    const deaths = [
      { heroId: 'gleb', roomId: 'z1_porch', x: 2, y: 3, dir: 'e' as const, decal: 1 },
      { heroId: 'lera', roomId: 'z1_vestibule', x: 4, y: 5, dir: 'n' as const, decal: 2 },
    ];
    const saved = { ...state, deaths };
    const storage = memory();
    const savedAt = new Date('2026-01-02T03:04:05.000Z');
    saveToSlot(storage, 0, saved, 'Deaths', context, savedAt);
    expect(loadSlot(storage, 0, context)?.deaths).toEqual(deaths);

    const legacyV2 = { ...state } as Record<string, unknown>;
    delete legacyV2.deaths;
    expect(migrate(legacyV2, context).deaths).toEqual([]);
    const legacyStorage = memory();
    legacyStorage.setItem(
      SAVE_SLOT_KEYS[1],
      JSON.stringify({ savedAt: savedAt.toISOString(), label: 'Old v2', state: legacyV2 }),
    );
    expect(loadSlot(legacyStorage, 1, context)?.deaths).toEqual([]);

    // Corrupt decal values are rejected instead of being silently loaded.
    const bad = { ...state, deaths: [{ ...deaths[0], decal: 3 }] };
    expect(() => migrate(bad, context)).toThrow(SaveError);
  });

  it('converts legacy string floor items to the room entry tile', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const legacy = {
      ...legacySnapshot(db, 3),
      floorItems: { z1_porch: ['medkit', { itemId: 'thermal_lamp', x: 1, y: 2 }] },
    };

    const next = migrate(legacy, context);

    const tile = context.roomEntry?.z1_porch ?? entryTilePriority(db.spawns.z1_porch);
    expect(context.roomEntry?.z1_porch).toEqual(tile);
    expect(next.floorItems).toEqual({
      z1_porch: [
        { itemId: 'medkit', x: tile.x, y: tile.y },
        { itemId: 'thermal_lamp', x: 1, y: 2 },
      ],
    });
  });

  it('repairs group invariants and falls back to a valid active group', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const base = createNewGame(db, 6);
    const broken = {
      ...legacySnapshot(db, 6),
      activeGroupId: 'missing',
      heroes: base.heroes.map((hero) => {
        if (hero.id === 'gleb') return { ...hero, alive: false, hp: 0 };
        if (hero.id === 'mark') return { ...hero, groupId: '' };
        return hero;
      }),
      groups: base.groups.map((group) =>
        group.id === 'group_b' ? { ...group, members: group.members.filter((id) => id !== 'mark') } : group,
      ),
    };

    const next = migrate(broken, context);

    expect(next.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(next.activeGroupId).toBe('group_a');
    const fallen = next.heroes.find((hero) => hero.id === 'gleb');
    expect(fallen?.groupId).toBe('');
    for (const group of next.groups) {
      expect(group.members.length).toBeGreaterThan(0);
      expect(group.members.length).toBeLessThanOrEqual(3);
      expect(group.members).not.toContain('gleb');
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
    const context = saveContextFor(db);
    const base = createNewGame(db, 6);
    const threeGroups = {
      ...base,
      groups: [
        { ...base.groups[0]!, id: 'g1', members: ['gleb'] },
        { ...base.groups[0]!, id: 'g2', members: ['lera', 'sonya'] },
        { ...base.groups[0]!, id: 'g3', members: ['timur', 'mark'] },
      ],
    };

    expect(() => migrate(threeGroups, context)).toThrow(SaveError);
    expect(() => migrate(threeGroups, context)).toThrow(SAVE_REJECTED_MESSAGE);
  });

  it('rejects saves whose heroes are not in current content', async () => {
    const db = await content();
    const baseState = createNewGame(db, 5);
    const foreign = {
      ...baseState,
      heroes: baseState.heroes.map((hero, index) => (index === 0 ? { ...hero, id: 'legacy_hero' } : hero)),
    };

    let caught: unknown;
    let failed = false;
    try {
      migrate(foreign, { knownHeroIds: PROTOTYPE_HERO_IDS });
    } catch (error) {
      caught = error;
      failed = true;
    }
    expect(failed).toBe(true);
    expect(caught).toBeInstanceOf(SaveError);
    expect((caught as SaveError).message).toBe(SAVE_REJECTED_MESSAGE);
    expect((caught as SaveError).code).toMatch(/^save\.heroes/);
  });

  it('requires a save context with knownHeroIds', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    let failed = false;
    try {
      migrate(state, {} as unknown as SaveContext);
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });

  it('writes separate v3 JSON blobs under the four v2 storage keys', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const first = createNewGame(db, 1);
    const second = createNewGame(db, 2);
    const third = createNewGame(db, 3);
    const savedAt = new Date('2026-01-02T03:04:05.000Z');

    saveToSlot(storage, 0, first, 'A', context, savedAt);
    saveToSlot(storage, 1, second, 'B', context, savedAt);
    saveToSlot(storage, 2, third, 'C', context, savedAt);
    autosave(storage, { ...first, playTimeSec: 40 }, 'auto', context, savedAt);

    for (const key of SAVE_KEYS) expect(storage.getItem(key)).not.toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();

    const raw = JSON.parse(storage.getItem(SAVE_SLOT_KEYS[0]) ?? '{}') as Record<string, unknown>;
    expect(Object.keys(raw).sort()).toEqual(['label', 'savedAt', 'state']);
    expect(raw.label).toBe('A');
    expect(raw.savedAt).toBe(savedAt.toISOString());

    expect(loadSlot(storage, 0, context)?.seed).toBe(1);
    expect(loadSlot(storage, 1, context)?.seed).toBe(2);
    expect(loadSlot(storage, 2, context)?.seed).toBe(3);
    expect(loadAutosave(storage, context)?.playTimeSec).toBe(40);
    expect(loadSlot(storage, 0, context)?.playTimeSec).toBe(0);

    // Overwriting one slot leaves the others alone.
    saveToSlot(storage, 1, createNewGame(db, 22), 'B2', context, savedAt);
    expect(loadSlot(storage, 0, context)?.seed).toBe(1);
    expect(loadSlot(storage, 1, context)?.seed).toBe(22);
    expect(loadSlot(storage, 2, context)?.seed).toBe(3);
    expect(loadAutosave(storage, context)?.playTimeSec).toBe(40);
  });

  it('reads legacy storage once and migrates its shape into v2 keys', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const slot1 = { savedAt: '2025-01-01T00:00:00.000Z', label: 'Old A', state: legacySnapshot(db, 11) };
    const slot3 = { savedAt: '2025-01-02T00:00:00.000Z', label: 'Old C', state: legacySnapshot(db, 33) };
    const auto = { savedAt: '2025-01-03T00:00:00.000Z', label: 'Old auto', state: legacySnapshot(db, 44) };
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify({ slots: [slot1, null, slot3], autosave: auto }));

    const store = readStore(storage, context);

    expect(store.slots[0]?.label).toBe('Old A');
    expect(store.slots[0]?.savedAt).toBe(slot1.savedAt);
    expect(store.slots[0]?.state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(store.slots[0]?.state.seed).toBe(11);
    expect(store.slots[0]?.state.floorItems).toEqual({ z1_porch: [{ itemId: 'thermal_lamp', x: 3, y: 4 }] });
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
    const again = readStore(storage, context);
    expect(again.slots[0]?.state.seed).toBe(11);
    expect(again.autosave?.state.seed).toBe(44);
    expect(loadSlot(storage, 2, context)?.seed).toBe(33);
    expect(loadAutosave(storage, context)?.seed).toBe(44);
  });

  it('keeps an existing v2 key when the legacy store still has entries for it', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const slot1 = { savedAt: '2025-01-01T00:00:00.000Z', label: 'Old A', state: legacySnapshot(db, 11) };
    const slot3 = { savedAt: '2025-01-02T00:00:00.000Z', label: 'Old C', state: legacySnapshot(db, 33) };
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify({ slots: [slot1, null, slot3], autosave: null }));
    const existing = createNewGame(db, 22);
    saveToSlot(storage, 1, existing, 'V2 B', context, new Date('2026-01-01T00:00:00.000Z'));

    const store = readStore(storage, context);
    expect(store.slots[0]?.state.seed).toBe(11);
    expect(store.slots[0]?.label).toBe('Old A');
    expect(store.slots[1]?.state.seed).toBe(22);
    expect(store.slots[1]?.label).toBe('V2 B');
    expect(store.slots[2]?.state.seed).toBe(33);
    expect(store.slots[2]?.label).toBe('Old C');
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();
  });

  it('rolls back partially written v2 keys when a legacy migration write fails', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const data = new Map<string, string>();
    const storage: Storage = {
      get length() {
        return data.size;
      },
      clear: () => data.clear(),
      getItem: (key) => data.get(key) ?? null,
      key: (index) => [...data.keys()][index] ?? null,
      removeItem: (key) => data.delete(key),
      setItem: (key, value) => {
        if (key === SAVE_SLOT_KEYS[1]) throw new Error('quota');
        data.set(key, value);
      },
    };
    const slot1 = { savedAt: '2025-01-01T00:00:00.000Z', label: 'Old A', state: legacySnapshot(db, 11) };
    const slot2 = { savedAt: '2025-01-01T00:00:00.000Z', label: 'Old B', state: legacySnapshot(db, 12) };
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify({ slots: [slot1, slot2, null], autosave: null }));

    expect(() => readStore(storage, context)).toThrow('quota');
    expect(storage.getItem(LEGACY_SAVE_KEY)).not.toBeNull();
    for (const key of SAVE_KEYS) expect(storage.getItem(key)).toBeNull();
  });

  it('throws save.floor:<roomId> for string floor items without a room entry tile', async () => {
    const db = await content();
    const context: SaveContext = { knownHeroIds: db.heroes.map((hero) => hero.id) };
    const legacy = { ...legacySnapshot(db, 3), floorItems: { unknown_room: 'medkit' } };
    let caught: unknown;
    let failed = false;
    try {
      migrate(legacy, context);
    } catch (error) {
      caught = error;
      failed = true;
    }
    expect(failed).toBe(true);
    expect(caught).toBeInstanceOf(SaveError);
    expect((caught as SaveError).code).toBe('save.floor:unknown_room');
  });

  it('derives room entry tiles from spawn priority via saveContextFor', async () => {
    const db = await content();
    const context = saveContextFor(db);
    expect(Object.keys(context.roomEntry ?? {})).toEqual(Object.keys(db.spawns));
    for (const [roomId, spawns] of Object.entries(db.spawns)) {
      expect(context.roomEntry?.[roomId]).toEqual(entryTilePriority(spawns));
    }
  });

  it('rejects legacy old-slice saves instead of loading them silently and keeps manual slots', async () => {
    const db = await content();
    const storage = memory();
    const legacyText = JSON.stringify({
      slots: [{ savedAt: '2025-01-01T00:00:00.000Z', label: 'Old slice', state: incompatibleLegacySnapshot(db, 7) }],
      autosave: null,
    });
    storage.setItem(LEGACY_SAVE_KEY, legacyText);

    const context = { knownHeroIds: PROTOTYPE_HERO_IDS };

    const store = readStore(storage, context);
    expect(store.slots).toEqual([null, null, null]);
    expect(store.autosave).toBeNull();
    expect(store.errors.some((error) => error instanceof SaveError && error.message === SAVE_REJECTED_MESSAGE)).toBe(
      true,
    );
    expect(loadSlot(storage, 0, context)).toBeNull();
    expect(loadAutosave(storage, context)).toBeNull();

    // Nothing was rewritten or deleted: manual slots stay where they were.
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);
    for (const key of SAVE_KEYS) expect(storage.getItem(key)).toBeNull();
  });

  it('does not let an incompatible legacy slice block v2 writes', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const legacyText = JSON.stringify({
      slots: [{ savedAt: '2025-01-01T00:00:00.000Z', label: 'Broken legacy', state: incompatibleLegacySnapshot(db, 7) }],
      autosave: null,
    });
    storage.setItem(LEGACY_SAVE_KEY, legacyText);

    saveToSlot(storage, 0, createNewGame(db, 41), 'New A', context, new Date('2026-02-01T00:00:00.000Z'));
    expect(loadSlot(storage, 0, context)?.seed).toBe(41);
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);

    autosave(storage, createNewGame(db, 42), 'Auto', context, new Date('2026-02-01T00:00:00.000Z'));
    expect(loadAutosave(storage, context)?.seed).toBe(42);
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);
  });

  it('surfaces valid v2 slots when the legacy key is broken or incompatible', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    saveToSlot(storage, 0, createNewGame(db, 21), 'V2 A', context);
    autosave(storage, createNewGame(db, 22), 'V2 auto', context);
    const oldText = JSON.stringify({
      slots: [{ savedAt: '2025-01-01T00:00:00.000Z', label: 'Old', state: incompatibleLegacySnapshot(db, 7) }],
      autosave: null,
    });
    storage.setItem(LEGACY_SAVE_KEY, oldText);

    const store = readStore(storage, context);
    expect(store.slots[0]?.label).toBe('V2 A');
    expect(store.slots[0]?.state.seed).toBe(21);
    expect(store.autosave?.state.seed).toBe(22);
    expect(store.errors.some((error) => error.message === SAVE_REJECTED_MESSAGE)).toBe(true);
    expect(loadSlot(storage, 0, context)?.seed).toBe(21);
    expect(loadAutosave(storage, context)?.seed).toBe(22);
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(oldText);

    const broken = memory();
    saveToSlot(broken, 1, createNewGame(db, 31), 'V2 B', context);
    broken.setItem(LEGACY_SAVE_KEY, '{broken');
    const brokenStore = readStore(broken, context);
    expect(brokenStore.slots[1]?.state.seed).toBe(31);
    expect(brokenStore.errors.length).toBeGreaterThan(0);
    expect(loadSlot(broken, 1, context)?.seed).toBe(31);
    expect(broken.getItem(LEGACY_SAVE_KEY)).toBe('{broken');
  });

  it('keeps a valid legacy backup when the matching v2 key is corrupt', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    const legacyText = JSON.stringify({
      slots: [{ savedAt: '2025-01-01T00:00:00.000Z', label: 'Legacy A', state: legacySnapshot(db, 11) }],
      autosave: null,
    });
    storage.setItem(LEGACY_SAVE_KEY, legacyText);
    storage.setItem(SAVE_SLOT_KEYS[0], '{broken');

    const store = readStore(storage, context);
    expect(store.slots[0]).toBeNull();
    expect(store.errors.length).toBeGreaterThan(0);
    expect(storage.getItem(SAVE_SLOT_KEYS[0])).toBe('{broken');
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);
    expect(() => loadSlot(storage, 0, context)).toThrow(SaveError);
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);
  });

  it('keeps valid v2 slots when another v2 key is corrupt', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    saveToSlot(storage, 1, createNewGame(db, 51), 'Good B', context);
    storage.setItem(SAVE_SLOT_KEYS[0], '{broken');

    const store = readStore(storage, context);
    expect(store.slots[0]).toBeNull();
    expect(store.slots[1]?.state.seed).toBe(51);
    expect(store.slots[1]?.label).toBe('Good B');
    expect(store.errors.length).toBeGreaterThan(0);
    expect(loadSlot(storage, 1, context)?.seed).toBe(51);
  });

  it('uses room entry tiles for legacy floor objects without coordinates or roomId', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const state = createNewGame(db, 3);
    const active = state.groups.find((group) => group.id === state.activeGroupId);
    const roomId = active?.roomId ?? '';
    const tile = context.roomEntry?.[roomId];
    expect(tile).toBeDefined();

    const byRoom = migrate(
      { ...legacySnapshot(db, 3), floorItems: { [roomId]: [{ itemId: 'thermal_lamp' }] } },
      context,
    );
    expect(byRoom.floorItems[roomId]).toEqual([{ itemId: 'thermal_lamp', x: tile?.x, y: tile?.y }]);

    const flat = migrate(
      { ...legacySnapshot(db, 3), floorItems: [{ itemId: 'thermal_lamp' }] },
      context,
    );
    expect(flat.floorItems[roomId]).toEqual([{ itemId: 'thermal_lamp', x: tile?.x, y: tile?.y }]);
  });

  it('rejects flat legacy floor objects without a roomId when there is no active room', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const legacy = { ...legacySnapshot(db, 3), groups: [], floorItems: [{ itemId: 'thermal_lamp', x: 1, y: 2 }] };
    let caught: unknown;
    let failed = false;
    try {
      migrate(legacy, context);
    } catch (error) {
      caught = error;
      failed = true;
    }
    expect(failed).toBe(true);
    expect(caught).toBeInstanceOf(SaveError);
    expect((caught as SaveError).code).toBe('save.floor:unknown');
  });

  it('rejects corrupt v2 keys and incompatible v2 blobs with a clear message', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const storage = memory();
    storage.setItem(SAVE_SLOT_KEYS[0], '{broken');
    expect(() => loadSlot(storage, 0, context)).toThrow(SaveError);
    expect(() => loadSlot(storage, 0, context)).toThrow(SAVE_REJECTED_MESSAGE);

    const second = memory();
    const baseState = createNewGame(db, 8);
    const oldState = {
      ...baseState,
      heroes: baseState.heroes.map((hero, index) => (index === 0 ? { ...hero, id: 'legacy_hero' } : hero)),
    };
    second.setItem(
      SAVE_SLOT_KEYS[1],
      JSON.stringify({ savedAt: '2025-01-01T00:00:00.000Z', label: 'Old', state: oldState }),
    );
    expect(() => loadSlot(second, 1, { knownHeroIds: PROTOTYPE_HERO_IDS })).toThrow(SAVE_REJECTED_MESSAGE);
  });

  it('normalizes an invalid activeGroupId when loading a v2 snapshot', async () => {
    const db = await content();
    const context = saveContextFor(db);
    const state = createNewGame(db, 12);
    const next = migrate({ ...state, activeGroupId: 'missing' }, context);
    expect(next.groups.some((group) => group.id === next.activeGroupId)).toBe(true);
    expect(next.activeGroupId).toBe(next.groups[0]?.id);
  });
});
