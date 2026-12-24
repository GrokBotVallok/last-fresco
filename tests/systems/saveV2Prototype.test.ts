import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent, type ContentDB } from '../../src/core/ContentLoader';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { GameStateSchema, type GameState } from '../../src/core/schemas';
import {
  exportSaveText,
  importSaveText,
  loadAutosave,
  loadSlot,
  migrate,
  readStore,
  SAVE_AUTO_KEY,
  SAVE_REJECTED_MESSAGE,
  SAVE_SLOT_KEYS,
  SaveError,
  saveContextFor,
  saveToSlot,
} from '../../src/systems/SaveSystem';

const publicRoot = path.resolve('public');
const fixtureRoot = path.resolve('tests/fixtures/saves');

let cachedContent: Promise<ContentDB> | null = null;

function shippedContent(): Promise<ContentDB> {
  if (!cachedContent) {
    cachedContent = loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
  }
  return cachedContent;
}

function fixtureText(name: 'slot' | 'auto' | 'export'): string {
  return readFileSync(path.join(fixtureRoot, `prototype-v2-${name}.json`), 'utf8');
}

interface FixtureBlob {
  savedAt: string;
  label: string;
  state: Record<string, unknown>;
}

function fixtureBlob(name: 'slot' | 'auto' | 'export'): FixtureBlob {
  return JSON.parse(fixtureText(name)) as FixtureBlob;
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

function v3WithDefaults(state: GameState): void {
  expect(state.schemaVersion).toBe(SCHEMA_VERSION);
  expect(state.schemaVersion).toBe(3);
  expect(state.timers).toEqual([]);
  expect(state.repaint).toEqual({});
  expect(state.finalChoice).toBeNull();
  expect(GameStateSchema.safeParse(state).success).toBe(true);
}

describe('prototype v2 saves -> v3 (slot, autosave, export/import)', () => {
  it('loads the v2 manual slot fixture as v3 without losing progress and keeps v2 keys', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);
    const storage = memory();
    const fixture = fixtureBlob('slot');
    storage.setItem(SAVE_SLOT_KEYS[0], JSON.stringify(fixture));

    const store = readStore(storage, context);
    expect(store.errors).toEqual([]);
    expect(store.slots[0]?.label).toBe('Прототип v2 — слот 1');
    expect(store.slots[0]?.savedAt).toBe(fixture.savedAt);
    expect(store.slots[1]).toBeNull();
    expect(store.slots[2]).toBeNull();
    expect(store.autosave).toBeNull();

    const state = loadSlot(storage, 0, context);
    expect(state).not.toBeNull();
    if (!state) return;
    v3WithDefaults(state);
    expect(state.seed).toBe(12345);
    expect(state.rngState).toBe(67890);
    expect(state.playTimeSec).toBe(420);
    expect(state.activeGroupId).toBe('group_a');
    expect(state.flags.read_note_01).toBe(true);
    expect(state.flags.intro_vestibule_seen).toBe(true);
    expect(state.counters).toEqual({ truth_count: 2, encounter_cooldown: 3 });
    expect(state.storyBag).toEqual(['key_parlor', 'thermal_lamp_spare']);
    expect(state.notesFound).toEqual(['note_01', 'fresco_01']);
    expect(state.roomsVisited).toEqual(['z1_porch', 'z1_vestibule', 'z1_cloakroom']);
    expect(state.floorItems).toEqual({
      z1_vestibule: [{ itemId: 'medkit', x: 4, y: 12 }],
      z1_cloakroom: [{ itemId: 'galoshes', x: 7, y: 3 }],
    });
    expect(state.deaths).toEqual([]);

    const gleb = state.heroes.find((hero) => hero.id === 'gleb');
    expect(gleb).toMatchObject({ hp: 31, maxHp: 44, prayer: 2, slots: ['medkit', null] });
    const lera = state.heroes.find((hero) => hero.id === 'lera');
    expect(lera).toMatchObject({ hp: 20, slots: [null, null] });
    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.groups[0]).toMatchObject({ roomId: 'z1_vestibule', x: 12, y: 7, dir: 'e' });

    // Loading does not rename the storage keys.
    expect(storage.getItem(SAVE_SLOT_KEYS[0])).toBe(JSON.stringify(fixture));
    expect(storage.getItem('game.save.v3.slot1')).toBeNull();

    // The next save writes v3 into the same game.save.v2.* key.
    const savedAt = new Date('2026-03-01T00:00:00.000Z');
    saveToSlot(storage, 0, state, 'После миграции', context, savedAt);
    const rewritten = JSON.parse(storage.getItem(SAVE_SLOT_KEYS[0]) ?? '{}') as {
      state: Record<string, unknown>;
    };
    expect(rewritten.state.schemaVersion).toBe(3);
    expect(storage.getItem('game.save.v3.slot1')).toBeNull();
    expect(loadSlot(storage, 0, context)?.seed).toBe(12345);
  });

  it('loads the v2 autosave fixture as v3 keeping dead heroes, deaths and floor loot', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);
    const storage = memory();
    const fixture = fixtureBlob('auto');
    storage.setItem(SAVE_AUTO_KEY, JSON.stringify(fixture));

    const store = readStore(storage, context);
    expect(store.errors).toEqual([]);
    expect(store.slots).toEqual([null, null, null]);
    expect(store.autosave?.label).toBe('Прототип v2 — автосейв');
    expect(store.autosave?.savedAt).toBe(fixture.savedAt);

    const state = loadAutosave(storage, context);
    expect(state).not.toBeNull();
    if (!state) return;
    v3WithDefaults(state);
    expect(state.seed).toBe(23456);
    expect(state.playTimeSec).toBe(780);
    expect(state.counters).toEqual({ truth_count: 1, encounter_cooldown: 5 });
    expect(state.flags.hero_lera_dead).toBe(true);
    expect(state.flags.hero_mark_dead).toBe(true);
    expect(state.deaths).toEqual([
      { heroId: 'mark', roomId: 'z1_porch', x: 13, y: 9, dir: 's', decal: 0 },
    ]);
    expect(state.floorItems).toEqual({
      z1_porch: [
        { itemId: 'thermal_lamp', x: 15, y: 11 },
        { itemId: 'dictaphone', x: 12, y: 9 },
      ],
      z1_cloakroom: [{ itemId: 'flash_camera', x: 5, y: 6 }],
    });

    const lera = state.heroes.find((hero) => hero.id === 'lera');
    expect(lera).toMatchObject({ alive: false, hp: 0, groupId: '', uniqueItem: null });
    const mark = state.heroes.find((hero) => hero.id === 'mark');
    expect(mark).toMatchObject({ alive: false, hp: 0, groupId: '' });
    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.groups[0]?.members).toEqual(['gleb', 'sonya']);
    expect(state.groups[1]?.members).toEqual(['timur']);
    expect(state.activeGroupId).toBe('group_a');

    expect(storage.getItem(SAVE_AUTO_KEY)).toBe(JSON.stringify(fixture));
    expect(storage.getItem('game.save.v3.auto')).toBeNull();
  });

  it('exports a migrated v2 slot and imports both blob and raw v2 exports into v3', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);

    const storage = memory();
    const slotFixture = fixtureBlob('slot');
    storage.setItem(SAVE_SLOT_KEYS[0], JSON.stringify(slotFixture));

    const exported = exportSaveText(storage, 0);
    expect(exported).toBe(JSON.stringify(slotFixture));

    const imported = importSaveText(exported ?? '', 1, storage, context, new Date('2026-02-01T00:00:00.000Z'));
    expect(imported.label).toBe('Прототип v2 — слот 1');
    expect(imported.savedAt).toBe(slotFixture.savedAt);
    v3WithDefaults(imported.state);
    expect(imported.state.seed).toBe(12345);
    expect(imported.state.counters).toEqual({ truth_count: 2, encounter_cooldown: 3 });

    const loaded = loadSlot(storage, 1, context);
    expect(loaded?.schemaVersion).toBe(3);
    expect(loaded?.seed).toBe(12345);
    expect(storage.getItem(SAVE_SLOT_KEYS[1])).not.toBeNull();
    expect(storage.getItem('game.save.v3.slot2')).toBeNull();
    expect(storage.getItem(SAVE_SLOT_KEYS[2])).toBeNull();
    expect(storage.getItem(SAVE_AUTO_KEY)).toBeNull();

    // Export fixture blob imported into slot 3.
    const exportFixture = fixtureBlob('export');
    const exportBlob = importSaveText(fixtureText('export'), 2, storage, context);
    expect(exportBlob.label).toBe('Прототип v2 — экспорт');
    v3WithDefaults(exportBlob.state);
    expect(exportBlob.state.seed).toBe(34567);
    expect(exportBlob.state.activeGroupId).toBe('group_b');
    expect(exportBlob.state.notesFound).toEqual(['note_01', 'fresco_01', 'fresco_02']);
    expect(exportBlob.state.flags.z1_corridor_open).toBe(true);

    // A raw v2 GameState (no {savedAt,label,state} wrapper) is accepted too.
    const rawStorage = memory();
    const rawState = JSON.parse(JSON.stringify(exportFixture.state)) as Record<string, unknown>;
    expect('savedAt' in rawState).toBe(false);
    const rawImport = importSaveText(JSON.stringify(rawState), 0, rawStorage, context);
    expect(rawImport.state.schemaVersion).toBe(3);
    expect(rawImport.state.seed).toBe(34567);
    expect(loadSlot(rawStorage, 0, context)?.seed).toBe(34567);
    v3WithDefaults(loadSlot(rawStorage, 0, context) as GameState);

    // Re-exporting the imported v3 save (slot index 1) and importing it again is lossless.
    const v3Export = exportSaveText(storage, 1);
    expect(v3Export).not.toBeNull();
    const exportedBlob = JSON.parse(v3Export ?? '{}') as FixtureBlob;
    expect(exportedBlob.state.schemaVersion).toBe(3);
    expect(exportedBlob.label).toBe('Прототип v2 — слот 1');
    const roundTripStorage = memory();
    const roundTrip = importSaveText(v3Export ?? '', 2, roundTripStorage, context);
    v3WithDefaults(roundTrip.state);
    expect(roundTrip.state.seed).toBe(12345);
    expect(roundTrip.state.rngState).toBe(67890);
    expect(roundTrip.state.playTimeSec).toBe(420);
    expect(roundTrip.state.counters).toEqual({ truth_count: 2, encounter_cooldown: 3 });
    expect(roundTrip.state.storyBag).toEqual(['key_parlor', 'thermal_lamp_spare']);
    expect(roundTrip.state.notesFound).toEqual(['note_01', 'fresco_01']);
    expect(roundTrip.state.roomsVisited).toEqual(['z1_porch', 'z1_vestibule', 'z1_cloakroom']);
    expect(roundTrip.state.floorItems).toEqual({
      z1_vestibule: [{ itemId: 'medkit', x: 4, y: 12 }],
      z1_cloakroom: [{ itemId: 'galoshes', x: 7, y: 3 }],
    });
    expect(roundTrip.state.flags.read_note_01).toBe(true);
    expect(roundTrip.state).toEqual(imported.state);
    expect(loadSlot(roundTripStorage, 2, context)).toEqual(imported.state);
  });

  it('rejects future versions and incompatible prototype v2 saves with SaveError', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);

    const future = { ...fixtureBlob('slot'), state: { ...fixtureBlob('slot').state, schemaVersion: 4 } };
    const storage = memory();
    storage.setItem(SAVE_SLOT_KEYS[0], JSON.stringify(future));

    const store = readStore(storage, context);
    expect(store.slots[0]).toBeNull();
    expect(store.errors).toHaveLength(1);
    expect(store.errors[0]).toBeInstanceOf(SaveError);
    expect(store.errors[0]?.code).toBe('save.schema:4');
    expect(store.errors[0]?.message).toBe(SAVE_REJECTED_MESSAGE);
    expect(() => loadSlot(storage, 0, context)).toThrow(SaveError);
    expect(() => loadSlot(storage, 0, context)).toThrow(SAVE_REJECTED_MESSAGE);

    let importCode = '';
    try {
      importSaveText(JSON.stringify(future), 0, memory(), context);
    } catch (error) {
      importCode = error instanceof SaveError ? error.code : 'unknown';
    }
    expect(importCode).toBe('save.import.version');

    // A v3 save with an invalid typed timer is rejected by the strict v3 schema.
    const badV3 = {
      ...fixtureBlob('slot'),
      state: { ...fixtureBlob('slot').state, schemaVersion: 3, timers: [{ id: 't', kind: 'bad', remainingMs: 1 }] },
    };
    const badStorage = memory();
    badStorage.setItem(SAVE_SLOT_KEYS[1], JSON.stringify(badV3));
    const badStore = readStore(badStorage, context);
    expect(badStore.slots[1]).toBeNull();
    expect(badStore.errors[0]).toBeInstanceOf(SaveError);
    expect(badStore.errors[0]?.code).toBe('save.invalid');

    // A prototype v2 save with an unknown hero id is rejected by normalizeState.
    const incompatible = fixtureBlob('export');
    const heroes = (incompatible.state.heroes as Record<string, unknown>[]).map((hero, index) =>
      index === 0 ? { ...hero, id: 'legacy_hero' } : hero,
    );
    const incompatibleStorage = memory();
    incompatibleStorage.setItem(
      SAVE_AUTO_KEY,
      JSON.stringify({ ...incompatible, state: { ...incompatible.state, heroes } }),
    );
    const incompatibleStore = readStore(incompatibleStorage, context);
    expect(incompatibleStore.autosave).toBeNull();
    expect(incompatibleStore.errors[0]?.code).toBe('save.heroes:legacy_hero');
    expect(() => loadAutosave(incompatibleStorage, context)).toThrow(SaveError);
  });

  it('rejects an unsupported migration step directly through migrate', async () => {
    const db = await shippedContent();
    const context = saveContextFor(db);
    const future = { ...fixtureBlob('slot').state, schemaVersion: 4 };
    expect(() => migrate(future, context)).toThrow(SaveError);
    try {
      migrate(future, context);
    } catch (error) {
      expect((error as SaveError).code).toBe('save.schema:4');
    }
  });
});
