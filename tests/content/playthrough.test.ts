import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { validateAt } from '../../tools/validate-content';
import type { ContentDB } from '../../src/core/ContentLoader';
import { buildRuntime, spawnIndex } from '../../src/core/roomRuntime';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { Session, type GameLike } from '../../src/core/Session';
import {
  EncounterSchema,
  EndingSchema,
  EventSchema,
  GameStateSchema,
  HeroDefSchema,
  I18nSchema,
  ItemSchema,
  ManifestSchema,
  MonsterSchema,
  NoteSchema,
  RoomSchema,
  TestSaveSchema,
  TmjSchema,
} from '../../src/core/schemas';
import { activeGroup } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import { InputAdapter } from '../../src/ui/InputAdapter';
import type { AudioBus } from '../../src/ui/audio';

const publicRoot = path.resolve('public');

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(publicRoot, file), 'utf8')) as T;
}

function realContentFromDisk(): ContentDB {
  const manifest = ManifestSchema.parse(readJson('content/manifest.json'));
  const startTmj = TmjSchema.parse(readJson('maps/z1_porch.tmj'));
  const startRuntime = buildRuntime('z1_porch', startTmj);
  return {
    manifest,
    heroes: HeroDefSchema.array().parse(readJson(manifest.files.heroes)),
    items: ItemSchema.array().parse(readJson(manifest.files.items)),
    rooms: RoomSchema.array().parse(readJson(manifest.files.rooms)),
    events: EventSchema.array().parse(readJson(manifest.files.events)),
    monsters: MonsterSchema.array().parse(readJson(manifest.files.monsters)),
    encounters: EncounterSchema.array().parse(readJson(manifest.files.encounters)),
    notes: NoteSchema.array().parse(readJson(manifest.files.notes)),
    endings: EndingSchema.array().parse(readJson(manifest.files.endings)),
    i18n: I18nSchema.parse(readJson(manifest.files.i18n)),
    testSaves: TestSaveSchema.array().parse(readJson(manifest.files.testSaves)),
    runtime: [startRuntime],
    spawns: spawnIndex([startRuntime]),
  };
}

function fakeGame(): GameLike {
  return {
    scene: {
      isActive: () => false,
      isPaused: () => false,
      start: () => undefined,
      stop: () => undefined,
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

describe('shipped prototype content smoke', () => {
  it('validates the real public tree and explicitly reports missing maps/assets until #22/#23', async () => {
    const db = realContentFromDisk();
    const missingMaps = db.rooms
      .map((room) => room.map)
      .filter((map) => !existsSync(path.resolve(publicRoot, map)));
    if (missingMaps.length > 0) {
      expect(missingMaps).toContain('maps/z1_vestibule.tmj');
      await expect(validateAt('public')).rejects.toThrow(/ENOENT|no such file/i);
      return;
    }
    const missingAssets = db.notes
      .flatMap((note) => [note.image, note.revealedImage])
      .filter((asset): asset is string => typeof asset === 'string')
      .filter((asset) => !existsSync(path.resolve(publicRoot, asset)));
    if (missingAssets.length > 0) {
      const { errors } = await validateAt('public');
      for (const asset of missingAssets) expect(errors).toContain(`missing ${asset}`);
      return;
    }
    const { errors } = await validateAt('public');
    expect(errors).toEqual([]);
  });

  it('starts a new game from real shipped content and boots ev_intro_porch once the start map is generated', async () => {
    const db = realContentFromDisk();
    expect(db.rooms).toHaveLength(10);
    expect(db.events.length).toBeGreaterThanOrEqual(41);
    if (!db.spawns.z1_porch?.party_a || !db.spawns.z1_porch?.party_b) {
      // Old placeholder z1_porch.tmj is replaced by issue #22.
      expect(db.spawns.z1_porch?.party_a).toBeUndefined();
      return;
    }

    const state = createNewGame(db, 11);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(GameStateSchema.safeParse(state).success).toBe(true);
    expect(state.heroes.map((hero) => hero.id)).toEqual(['gleb', 'lera', 'timur', 'sonya', 'mark']);
    expect(activeGroup(state)?.roomId).toBe(db.manifest.startRoom);
    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.storyBag).toEqual([]);
    expect(state.counters.truth_count).toBe(0);

    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), new InputAdapter());
    try {
      session.newGame(11);
      session.autoplay = true;
      await session.bootRoom();
      expect(session.state.flags.intro_porch_seen).toBe(true);
    } finally {
      session.destroy();
    }
  });
});
