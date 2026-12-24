import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent, type ContentDB } from '../../src/core/ContentLoader';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { GameStateSchema, type GameState } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { groupWipe, killHero } from '../../src/systems/PartySystem';
import {
  autosave,
  LEGACY_SAVE_KEY,
  loadAutosave,
  loadSlot,
  readStore,
  SAVE_AUTO_KEY,
  SAVE_REJECTED_MESSAGE,
  SAVE_SLOT_KEYS,
  SaveError,
  saveContextFor,
  saveErrorMessage,
  saveToSlot,
} from '../../src/systems/SaveSystem';

const publicRoot = path.resolve('public');

let cachedContent: Promise<ContentDB> | null = null;

function shippedContent(): Promise<ContentDB> {
  if (!cachedContent) {
    cachedContent = loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
  }
  return cachedContent;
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

function incompatibleLegacySnapshot(db: ContentDB, seed: number): Record<string, unknown> {
  const legacy = legacySnapshot(db, seed);
  const heroes = (legacy.heroes as Record<string, unknown>[]).map((hero, index) =>
    index === 0 ? { ...hero, id: 'legacy_hero' } : hero,
  );
  return { ...legacy, heroes };
}

function z1Checkpoint(db: ContentDB): GameState {
  const base = createNewGame(db, 41);
  return {
    ...base,
    playTimeSec: 125,
    flags: {
      ...base.flags,
      intro_porch_seen: true,
      intro_vestibule_seen: true,
      map_opened: true,
      read_note_01: true,
      box_spare_taken: true,
    },
    storyBag: ['key_parlor', 'thermal_lamp_spare'],
    floorItems: { z1_vestibule: [{ itemId: 'medkit', x: 4, y: 12 }] },
    counters: { truth_count: 1, encounter_cooldown: 7 },
    notesFound: ['note_01'],
    roomsVisited: ['z1_porch', 'z1_vestibule'],
  };
}

function z3Checkpoint(db: ContentDB): GameState {
  const wiped = groupWipe(createNewGame(db, 42), 'group_a');
  return {
    ...wiped,
    flags: {
      ...wiped.flags,
      lock_parlor_open: true,
      z3_parlor_seen: true,
      z3_chandelier_down: true,
      boss_butler_dead: true,
      lock_east_open: true,
      z3_service_window_used: true,
    },
    storyBag: ['thermal_lamp_spare', 'restorer_kit_spare', 'galoshes'],
    floorItems: { z3_dining: [{ itemId: 'galoshes', x: 19, y: 10 }] },
    groups: wiped.groups.map((group) => ({ ...group, roomId: 'z3_parlor', x: 1, y: 6 })),
    counters: { truth_count: 3, encounter_cooldown: 0 },
    roomsVisited: ['z1_porch', 'z1_vestibule', 'z3_parlor', 'z3_dining'],
  };
}

describe('adaptive save checkpoints and legacy migration', () => {
  it('round-trips z1, z3 and auto checkpoints preserving adaptive state', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);
    const storage = memory();
    const z1 = z1Checkpoint(db);
    const z3 = z3Checkpoint(db);
    const auto = killHero(createNewGame(db, 43), 'gleb');
    const savedAt = new Date('2026-12-16T10:00:00.000Z');

    saveToSlot(storage, 0, z1, 'Z1 vestibule', context, savedAt);
    saveToSlot(storage, 2, z3, 'Z3 parlor', context, savedAt);
    autosave(storage, auto, 'Auto death', context, savedAt);

    for (const key of [SAVE_SLOT_KEYS[0], SAVE_SLOT_KEYS[2], SAVE_AUTO_KEY]) {
      expect(storage.getItem(key)).not.toBeNull();
    }
    expect(storage.getItem(SAVE_SLOT_KEYS[1])).toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();

    const store = readStore(storage, context);
    expect(store.errors).toEqual([]);
    expect(store.slots[0]?.label).toBe('Z1 vestibule');
    expect(store.slots[1]).toBeNull();
    expect(store.slots[2]?.label).toBe('Z3 parlor');
    expect(store.autosave?.label).toBe('Auto death');
    expect(store.slots[0]?.savedAt).toBe(savedAt.toISOString());

    const loadedZ1 = loadSlot(storage, 0, context);
    const loadedZ3 = loadSlot(storage, 2, context);
    const loadedAuto = loadAutosave(storage, context);
    expect(loadedZ1).toEqual(z1);
    expect(loadedZ3).toEqual(z3);
    expect(loadedAuto).toEqual(auto);
    expect(loadedAuto?.flags.hero_gleb_dead).toBe(true);
    expect(loadedAuto?.floorItems.z1_porch).toEqual(
      expect.arrayContaining([expect.objectContaining({ itemId: 'thermal_lamp' })]),
    );
    for (const state of [loadedZ1, loadedZ3, loadedAuto]) {
      expect(GameStateSchema.safeParse(state).success).toBe(true);
    }
  });

  it('migrates a legacy poslednyaya-freska:v1 store once into v2 keys', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);
    expect(LEGACY_SAVE_KEY).toBe('poslednyaya-freska:v1');
    const storage = memory();
    const slot1 = { savedAt: '2025-01-01T00:00:00.000Z', label: 'Old A', state: legacySnapshot(db, 51) };
    const slot3 = { savedAt: '2025-01-02T00:00:00.000Z', label: 'Old C', state: legacySnapshot(db, 53) };
    const auto = { savedAt: '2025-01-03T00:00:00.000Z', label: 'Old auto', state: legacySnapshot(db, 54) };
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify({ slots: [slot1, null, slot3], autosave: auto }));

    const store = readStore(storage, context);
    expect(store.errors).toEqual([]);
    expect(store.slots[0]?.label).toBe('Old A');
    expect(store.slots[1]).toBeNull();
    expect(store.slots[2]?.label).toBe('Old C');
    expect(store.autosave?.label).toBe('Old auto');
    const migrated = store.slots[0]?.state;
    expect(migrated?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated?.seed).toBe(51);
    expect(migrated?.storyBag).toEqual([]);
    expect(migrated?.counters).toEqual({ truth_count: 0, encounter_cooldown: 0 });
    expect(migrated?.floorItems).toEqual({ z1_porch: [{ itemId: 'thermal_lamp', x: 3, y: 4 }] });
    expect(migrated?.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect('charges' in (migrated ?? {})).toBe(false);
    expect('stepsSinceEncounter' in (migrated ?? {})).toBe(false);

    expect(storage.getItem(SAVE_SLOT_KEYS[0])).not.toBeNull();
    expect(storage.getItem(SAVE_SLOT_KEYS[1])).toBeNull();
    expect(storage.getItem(SAVE_SLOT_KEYS[2])).not.toBeNull();
    expect(storage.getItem(SAVE_AUTO_KEY)).not.toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();
    expect(loadSlot(storage, 2, context)?.seed).toBe(53);
    expect(loadAutosave(storage, context)?.seed).toBe(54);
  });

  it('keeps valid checkpoint slots and reports legacy/corrupt v2 problems in SaveStore.errors', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);
    const storage = memory();
    const valid = z1Checkpoint(db);
    saveToSlot(storage, 1, valid, 'Valid Z1', context, new Date('2026-01-01T00:00:00.000Z'));
    storage.setItem(SAVE_SLOT_KEYS[0], '{broken');
    const legacyText = JSON.stringify({
      slots: [
        { savedAt: '2025-01-01T00:00:00.000Z', label: 'Broken slice', state: incompatibleLegacySnapshot(db, 7) },
      ],
      autosave: null,
    });
    storage.setItem(LEGACY_SAVE_KEY, legacyText);

    const store = readStore(storage, context);
    expect(store.slots[0]).toBeNull();
    expect(store.slots[1]?.label).toBe('Valid Z1');
    expect(store.slots[1]?.state.seed).toBe(41);
    expect(store.slots[2]).toBeNull();
    expect(store.autosave).toBeNull();
    expect(store.errors.length).toBeGreaterThanOrEqual(2);
    expect(store.errors.every((error) => error instanceof SaveError)).toBe(true);
    expect(store.errors.every((error) => error.message === SAVE_REJECTED_MESSAGE)).toBe(true);
    expect(store.errors.some((error) => error.code === 'save.corrupt')).toBe(true);
    expect(store.errors.some((error) => error.code.startsWith('save.heroes'))).toBe(true);

    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);
    expect(loadSlot(storage, 1, context)).toEqual(valid);
    expect(() => loadSlot(storage, 0, context)).toThrow(SaveError);
    expect(() => loadSlot(storage, 0, context)).toThrow(SAVE_REJECTED_MESSAGE);
    expect(loadAutosave(storage, context)).toBeNull();
    expect(saveErrorMessage(new SaveError('save.corrupt'))).toBe(SAVE_REJECTED_MESSAGE);
    expect(saveErrorMessage(new Error('quota'))).toBe(SAVE_REJECTED_MESSAGE);

    const auto = killHero(createNewGame(db, 44), 'mark');
    autosave(storage, auto, 'New auto', context, new Date('2026-02-01T00:00:00.000Z'));
    expect(loadAutosave(storage, context)).toEqual(auto);
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBe(legacyText);
    expect(loadSlot(storage, 1, context)?.seed).toBe(41);
  });
});
