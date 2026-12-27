import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadContent, type ContentDB } from '../../src/core/ContentLoader';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { Session, type GameLike } from '../../src/core/Session';
import { GameStateSchema, type GameState } from '../../src/core/schemas';
import { activeGroup } from '../../src/core/state';
import { findInteract, planMove } from '../../src/systems/MovementSystem';
import { Rng } from '../../src/core/Rng';
import {
  autosave,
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
import type { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';

const publicRoot = path.resolve('public');
const fixtureRoot = path.resolve('tests/fixtures/saves');
const Z4_CORRIDOR_ID = 'z4_corridor';
const Z4_CORRIDOR_SPAWN = 'from_east_hall';

async function loadFullContent(): Promise<ContentDB> {
  return loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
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

function fakeGame(): GameLike {
  const active = new Set<string>();
  return {
    scene: {
      isActive: (key: string) => active.has(key),
      isPaused: () => false,
      start: (key: string) => {
        active.add(key);
      },
      stop: (key: string) => {
        active.delete(key);
      },
      pause: () => undefined,
      resume: () => undefined,
      bringToTop: () => undefined,
    },
    registry: { set: () => undefined },
  };
}

function fakeAudio(): AudioBus {
  return {
    muted: false,
    unlock: vi.fn(),
    loopPlay: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
  } as unknown as AudioBus;
}

function expectV3(state: GameState): void {
  expect(state.schemaVersion).toBe(SCHEMA_VERSION);
  expect(state.schemaVersion).toBe(3);
  expect(state.timers).toEqual([]);
  expect(state.repaint).toEqual({});
  expect(state.finalChoice).toBeNull();
  expect(GameStateSchema.safeParse(state).success).toBe(true);
}

function corridorSave(content: ContentDB): FixtureBlob {
  const blob = fixtureBlob('export');
  const spawn = content.spawns[Z4_CORRIDOR_ID]?.[Z4_CORRIDOR_SPAWN] ?? content.spawns[Z4_CORRIDOR_ID]?.from_window;
  if (!spawn) throw new Error('z4_corridor spawn missing');
  const groups = (blob.state.groups as Array<Record<string, unknown>>).map((group) => ({
    ...group,
    roomId: Z4_CORRIDOR_ID,
    x: spawn.x,
    y: spawn.y,
  }));
  return {
    ...blob,
    label: 'Прототип v2 — z4_corridor',
    state: {
      ...blob.state,
      groups,
      roomsVisited: ['z1_porch', 'z1_vestibule', 'z3_east_hall', Z4_CORRIDOR_ID],
      flags: {
        ...(blob.state.flags as Record<string, boolean>),
        lock_east_open: true,
        proto_end_seen: true,
      },
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('prototype v2 saves load in the full build', () => {
  it('migrates the v2 slot, autosave and export through SaveSystem and Session without losing progress', async () => {
    const content = await loadFullContent();
    expect(content.manifest.mode).toBe('full');
    expect(content.rooms.some((room) => room.id === Z4_CORRIDOR_ID)).toBe(true);
    const context = saveContextFor(content);

    const storage = memory();
    const slotFixture = fixtureBlob('slot');
    storage.setItem(SAVE_SLOT_KEYS[0], JSON.stringify(slotFixture));
    const store = readStore(storage, context);
    expect(store.errors).toEqual([]);
    const slotState = loadSlot(storage, 0, context);
    expect(slotState).not.toBeNull();
    if (!slotState) return;
    expectV3(slotState);
    expect(slotState.flags.read_note_01).toBe(true);
    expect(slotState.storyBag).toEqual(['key_parlor', 'thermal_lamp_spare']);
    expect(slotState.notesFound).toEqual(['note_01', 'fresco_01']);
    expect(slotState.roomsVisited).toEqual(['z1_porch', 'z1_vestibule', 'z1_cloakroom']);
    expect(slotState.counters).toEqual({ truth_count: 2, encounter_cooldown: 3 });
    expect(activeGroup(slotState)?.roomId).toBe('z1_vestibule');

    const autoStorage = memory();
    autoStorage.setItem(SAVE_AUTO_KEY, fixtureText('auto'));
    const autoState = loadAutosave(autoStorage, context);
    expect(autoState).not.toBeNull();
    if (!autoState) return;
    expectV3(autoState);
    expect(autoState.flags.hero_lera_dead).toBe(true);
    expect(autoState.deaths).toEqual([
      { heroId: 'mark', roomId: 'z1_porch', x: 13, y: 9, dir: 's', decal: 0 },
    ]);

    const imported = importSaveText(fixtureText('export'), 1, storage, context);
    expectV3(imported.state);
    expect(imported.state.seed).toBe(34567);
    expect(imported.state.flags.z1_corridor_open).toBe(true);

    saveToSlot(storage, 0, slotState, 'После миграции', context, new Date('2026-03-01T00:00:00.000Z'));
    const rewritten = JSON.parse(storage.getItem(SAVE_SLOT_KEYS[0]) ?? '{}') as FixtureBlob;
    expect(rewritten.state.schemaVersion).toBe(3);
    const exported = exportSaveText(storage, 0);
    expect(exported).not.toBeNull();
    const exportedBlob = JSON.parse(exported ?? '{}') as FixtureBlob;
    expect(exportedBlob.state.schemaVersion).toBe(3);
    const roundTrip = importSaveText(exported ?? '', 2, memory(), context);
    expectV3(roundTrip.state);
    expect(roundTrip.state.seed).toBe(slotState.seed);
    expect(roundTrip.state.storyBag).toEqual(slotState.storyBag);

    vi.stubGlobal('localStorage', storage);
    const session = new Session(fakeGame(), content, content.i18n, fakeAudio(), new InputAdapter());
    expect(session.loadInto(0)).toBe(true);
    expectV3(session.state);
    expect(session.state.seed).toBe(slotState.seed);
    expect(session.state.flags.read_note_01).toBe(true);
    expect(session.content.manifest.mode).toBe('full');
    session.destroy();
  });

  it('loads a prototype v2 save standing in z4_corridor on the full map without throwing', async () => {
    const content = await loadFullContent();
    const context = saveContextFor(content);
    const blob = corridorSave(content);
    expect(blob.state.schemaVersion).toBe(2);

    const migrated = migrate(blob.state, context);
    expectV3(migrated);
    expect(activeGroup(migrated)?.roomId).toBe(Z4_CORRIDOR_ID);
    expect(migrated.flags.proto_end_seen).toBe(true);
    expect(migrated.roomsVisited).toContain(Z4_CORRIDOR_ID);
    expect(content.rooms.find((room) => room.id === Z4_CORRIDOR_ID)?.onEnter).toBe('ev_z4_corridor_first');
    expect(content.events.some((event) => event.id === 'ev_proto_end')).toBe(false);

    const group = activeGroup(migrated);
    if (!group) throw new Error('group');
    const moved = planMove(migrated, content, group.dir, Rng.fromState(migrated.rngState), { encounters: false });
    expect(moved.state.schemaVersion).toBe(3);
    expect(() => findInteract(migrated, content)).not.toThrow();

    const storage = memory();
    storage.setItem(SAVE_SLOT_KEYS[2], JSON.stringify(blob));
    const loaded = loadSlot(storage, 2, context);
    expect(loaded).not.toBeNull();
    if (!loaded) return;
    expectV3(loaded);
    expect(activeGroup(loaded)?.roomId).toBe(Z4_CORRIDOR_ID);

    vi.stubGlobal('localStorage', storage);
    const session = new Session(fakeGame(), content, content.i18n, fakeAudio(), new InputAdapter());
    expect(session.loadInto(2)).toBe(true);
    expect(activeGroup(session.state)?.roomId).toBe(Z4_CORRIDOR_ID);
    expect(session.state.schemaVersion).toBe(3);
    session.destroy();

    autosave(storage, loaded, 'Авто после коридора', context);
    const rewrittenAuto = loadAutosave(storage, context);
    expect(rewrittenAuto?.schemaVersion).toBe(3);
    expect(activeGroup(rewrittenAuto as GameState)?.roomId).toBe(Z4_CORRIDOR_ID);
    const exported = exportSaveText(storage, 'auto');
    expect(JSON.parse(exported ?? '{}').state.schemaVersion).toBe(3);
  });

  it('re-exports migrated prototype saves as v3 and rejects future versions with SaveError', async () => {
    const content = await loadFullContent();
    const context = saveContextFor(content);
    const future = { ...fixtureBlob('slot').state, schemaVersion: 4 };
    expect(() => migrate(future, context)).toThrow(SaveError);

    const storage = memory();
    const v3 = migrate(fixtureBlob('slot').state, context);
    saveToSlot(storage, 0, v3, 'v3', context);
    const exported = JSON.parse(exportSaveText(storage, 0) ?? '{}') as FixtureBlob;
    expect(exported.state.schemaVersion).toBe(3);
    expectV3(importSaveText(JSON.stringify(exported), 1, memory(), context).state);

    const futureStorage = memory();
    futureStorage.setItem(
      SAVE_SLOT_KEYS[1],
      JSON.stringify({ ...exported, state: { ...exported.state, schemaVersion: 4 } }),
    );
    const store = readStore(futureStorage, context);
    expect(store.slots[1]).toBeNull();
    expect(store.errors[0]).toBeInstanceOf(SaveError);
    expect(store.errors[0]?.message).toBe(SAVE_REJECTED_MESSAGE);
    expect(() =>
      importSaveText(
        JSON.stringify({ ...exported, state: { ...exported.state, schemaVersion: 4 } }),
        0,
        memory(),
        context,
      ),
    ).toThrow(SaveError);
  });
});
