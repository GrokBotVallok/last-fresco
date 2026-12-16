import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import {
  EncounterSchema,
  EndingSchema,
  EventSchema,
  HeroDefSchema,
  I18nSchema,
  ItemSchema,
  ManifestSchema,
  MonsterSchema,
  NoteSchema,
  RoomSchema,
  TestSaveSchema,
  type EndingDef,
  type GameState,
} from '../../src/core/schemas';
import { survivors } from '../../src/core/state';
import {
  GAME_OVER_ENDING,
  LEGACY_ENDING_IDS,
  materializeTestSave,
  resolveEnding,
} from '../../src/systems/EndingSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { killHero } from '../../src/systems/PartySystem';
import { content } from '../helpers';

function readJson<T>(root: string, file: string): T {
  return JSON.parse(readFileSync(path.join(root, file), 'utf8')) as T;
}

/** Real shipped content JSON/i18n; canonical start spawns per PLAN §3.2 until maps arrive in #22. */
function shippedContentForTest(): ContentDB {
  const root = path.resolve('public');
  const manifest = ManifestSchema.parse(readJson(root, 'content/manifest.json'));
  return {
    manifest,
    heroes: HeroDefSchema.array().parse(readJson(root, manifest.files.heroes)),
    items: ItemSchema.array().parse(readJson(root, manifest.files.items)),
    rooms: RoomSchema.array().parse(readJson(root, manifest.files.rooms)),
    events: EventSchema.array().parse(readJson(root, manifest.files.events)),
    monsters: MonsterSchema.array().parse(readJson(root, manifest.files.monsters)),
    encounters: EncounterSchema.array().parse(readJson(root, manifest.files.encounters)),
    notes: NoteSchema.array().parse(readJson(root, manifest.files.notes)),
    endings: EndingSchema.array().parse(readJson(root, manifest.files.endings)),
    i18n: I18nSchema.parse(readJson(root, manifest.files.i18n)),
    testSaves: TestSaveSchema.array().parse(readJson(root, manifest.files.testSaves)),
    runtime: [],
    spawns: { z1_porch: { party_a: { x: 14, y: 12 }, party_b: { x: 15, y: 12 } } },
  };
}

function killAll(state: GameState): GameState {
  let next = state;
  for (const hero of state.heroes) next = killHero(next, hero.id);
  return next;
}

describe('endings', () => {
  it('ships only ending_0 and resolves its test save', async () => {
    const db = await content();
    expect(db.endings.map((ending) => ending.id)).toEqual(['ending_0']);
    for (const ending of db.endings) {
      expect(LEGACY_ENDING_IDS).not.toContain(ending.id);
    }
    expect(db.testSaves.map((spec) => spec.endingId)).toEqual(['ending_0']);

    for (const spec of db.testSaves) {
      const state = materializeTestSave(db, spec);
      expect(survivors(state)).toBe(0);
      expect(state.heroes.every((hero) => !hero.alive)).toBe(true);
      expect(state.groups).toEqual([]);
      expect(state.activeGroupId).toBe('');
      expect(resolveEnding(db.endings, state).id).toBe('ending_0');
    }
  });

  it('materializes shipped test saves into their declared ending', () => {
    const db = shippedContentForTest();
    for (const spec of db.testSaves) {
      const state = materializeTestSave(db, spec);
      expect(resolveEnding(db.endings, state).id).toBe(spec.endingId);
      expect(survivors(state)).toBe(0);
      expect(state.groups).toEqual([]);
      expect(state.activeGroupId).toBe('');
    }
  });

  it('returns ending_0 whenever no hero is alive, before the ending matrix', async () => {
    const db = await content();
    const dead = killAll(createNewGame(db, 1));
    expect(survivors(dead)).toBe(0);

    const matrix: EndingDef[] = [
      { id: 'ending_other', titleKey: 't', bodyKeys: ['b'], when: { survivors: 0 } },
      { id: 'ending_0', titleKey: 't0', bodyKeys: ['b0'], when: { survivors: 0 } },
      { id: 'ending_five', titleKey: 't5', bodyKeys: ['b5'], when: { survivors: 5 } },
    ];
    expect(resolveEnding(matrix, dead).id).toBe('ending_0');
  });

  it('ignores truth_count and finalChoice when selecting ending_0', async () => {
    const db = await content();
    const dead = {
      ...killAll(createNewGame(db, 2)),
      counters: { truth_count: 3, encounter_cooldown: 0 },
      finalChoice: 'stay',
    } as unknown as GameState;
    expect(resolveEnding(db.endings, dead).id).toBe('ending_0');
  });

  it('synthesizes ending_0 when content has no ending_0 entry', async () => {
    const db = await content();
    const dead = killAll(createNewGame(db, 3));
    expect(resolveEnding([], dead)).toEqual(GAME_OVER_ENDING);
    expect(resolveEnding([], dead).id).toBe('ending_0');

    const legacy: EndingDef[] = [
      { id: 'ending_none', titleKey: 't', bodyKeys: ['b'], when: { survivors: 0 } },
    ];
    expect(resolveEnding(legacy, dead).id).toBe('ending_0');
  });

  it('never selects the legacy slice endings', async () => {
    const db = await content();
    const legacy: EndingDef[] = [
      { id: 'ending_five', titleKey: 't', bodyKeys: ['b'], when: { survivors: 5 } },
      { id: 'ending_some', titleKey: 't', bodyKeys: ['b'], when: { min: 2, max: 4 } },
      { id: 'ending_one', titleKey: 't', bodyKeys: ['b'], when: { survivors: 1 } },
      { id: 'ending_none', titleKey: 't', bodyKeys: ['b'], when: { survivors: 0 } },
    ];
    const full = createNewGame(db, 4);
    expect(resolveEnding(legacy, full).id).toBe('ending_0');
    const one = full.heroes
      .slice(1)
      .reduce((state, hero) => killHero(state, hero.id), full);
    expect(survivors(one)).toBe(1);
    expect(resolveEnding(legacy, one).id).toBe('ending_0');
    expect(resolveEnding(legacy, killAll(full)).id).toBe('ending_0');
  });

  it('falls back to ending_0 (or the first non-legacy ending) when nothing matches', async () => {
    const db = await content();
    const full = createNewGame(db, 5);
    expect(survivors(full)).toBe(5);

    const ranged: EndingDef[] = [
      { id: 'ending_0', titleKey: 't0', bodyKeys: ['b0'], when: { survivors: 0 } },
      { id: 'ending_mid', titleKey: 'tm', bodyKeys: ['bm'], when: { min: 2, max: 3 } },
    ];
    expect(resolveEnding(ranged, full).id).toBe('ending_0');

    const noGameOver: EndingDef[] = [
      { id: 'ending_mid', titleKey: 'tm', bodyKeys: ['bm'], when: { min: 2, max: 3 } },
    ];
    expect(resolveEnding(noGameOver, full).id).toBe('ending_mid');
    expect(resolveEnding([], full)).toEqual(GAME_OVER_ENDING);
  });

  it('matches non-legacy endings by exact survivors and by range', async () => {
    const db = await content();
    let state = createNewGame(db, 6);
    const endings: EndingDef[] = [
      { id: 'ending_0', titleKey: 't0', bodyKeys: ['b0'], when: { survivors: 0 } },
      { id: 'ending_all', titleKey: 'ta', bodyKeys: ['ba'], when: { survivors: 5 } },
      { id: 'ending_mid', titleKey: 'tm', bodyKeys: ['bm'], when: { min: 1, max: 4 } },
    ];
    expect(resolveEnding(endings, state).id).toBe('ending_all');

    state = killHero(state, state.heroes[0].id);
    expect(survivors(state)).toBe(4);
    expect(resolveEnding(endings, state).id).toBe('ending_mid');
  });

  it('materializes a partial test save at an available spawn', async () => {
    const db = await content();
    const aliveIds = db.heroes.slice(0, 2).map((hero) => hero.id);
    const state = materializeTestSave(db, {
      id: 'partial',
      endingId: 'ending_0',
      alive: aliveIds,
      flags: ['test_flag'],
    });
    expect(survivors(state)).toBe(2);
    expect(state.flags.test_flag).toBe(true);
    expect(state.groups.length).toBeGreaterThan(0);
    const roomId = state.groups[0].roomId;
    expect(db.rooms.some((room) => room.id === roomId)).toBe(true);
  });
});
