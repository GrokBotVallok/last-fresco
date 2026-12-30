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
import { TRUTH_COUNT_COUNTER, TRUTH_COUNT_THRESHOLD } from '../../src/core/finalConfig';
import {
  CANONICAL_ENDING_RULES,
  ENDING_1_ID,
  ENDING_2_ID,
  ENDING_3_ID,
  ENDING_3_VARIANT_FINISHED,
  ENDING_3_VARIANT_LEFT_WITH_TRUTH,
  ENDING_3_VARIANT_UNFINISHED,
  ENDING_4_ID,
  ENDING_5_ID,
  GAME_OVER_ENDING,
  LEGACY_ENDING_IDS,
  materializeTestSave,
  resolveEnding,
  resolveEndingText,
} from '../../src/systems/EndingSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { killHero } from '../../src/systems/PartySystem';
import { epilogueCards } from '../../src/ui/endingView';
import { t } from '../../src/core/i18n';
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
      if (spec.endingId === 'ending_0') {
        expect(survivors(state)).toBe(0);
        expect(state.groups).toEqual([]);
        expect(state.activeGroupId).toBe('');
      } else {
        expect(survivors(state)).toBe(spec.alive.length);
      }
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
    expect(roomId).not.toBe('atelier');
  });

  it('spawns test saves in a real content room and never the legacy atelier id (#85)', async () => {
    const db = await content();
    const source = await import('node:fs').then((fs) =>
      fs.readFileSync(new URL('../../src/systems/EndingSystem.ts', import.meta.url), 'utf8'),
    );
    expect(source).not.toContain("'atelier'");
    const aliveIds = db.heroes.slice(0, 1).map((hero) => hero.id);
    const state = materializeTestSave(db, {
      id: 'atelier_probe',
      endingId: 'ending_0',
      alive: aliveIds,
      flags: [],
    });
    const roomId = state.groups[0]?.roomId;
    expect(roomId).toBeTruthy();
    expect(roomId).not.toBe('atelier');
    expect(db.rooms.some((room) => room.id === roomId)).toBe(true);
    expect(db.spawns[roomId!]).toBeTruthy();
  });

  it('materializes truthCount and finalChoice from the test-save schema', async () => {
    const db = await content();
    const aliveIds = db.heroes.map((hero) => hero.id);
    const state = materializeTestSave(db, {
      id: 'ending_5_probe',
      endingId: ENDING_5_ID,
      alive: aliveIds,
      flags: [],
      truthCount: TRUTH_COUNT_THRESHOLD,
      finalChoice: 'finish',
    });
    expect(state.counters[TRUTH_COUNT_COUNTER]).toBe(TRUTH_COUNT_THRESHOLD);
    expect(state.finalChoice).toBe('finish');
    expect(survivors(state)).toBe(aliveIds.length);
  });
});

function canonicalEndings(): EndingDef[] {
  return CANONICAL_ENDING_RULES.map((rule) => ({
    id: rule.id,
    titleKey: `ending.${rule.id}.title`,
    bodyKeys: [`ending.${rule.id}.p1`],
    when: { ...rule.when },
  }));
}

async function withAlive(count: number, extras: Partial<GameState> = {}): Promise<GameState> {
  const db = await content();
  let state = createNewGame(db, 11);
  const living = state.heroes.filter((hero) => hero.alive);
  for (const hero of living.slice(count)) state = killHero(state, hero.id);
  return { ...state, ...extras, counters: { ...state.counters, ...extras.counters } };
}

describe('full-version ending matrix', () => {
  it('resolves ending_5 and ending_4 only with truth and finish', async () => {
    const endings = canonicalEndings();
    const fiveFinish = await withAlive(5, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish',
    });
    expect(resolveEnding(endings, fiveFinish).id).toBe(ENDING_5_ID);

    const fourFinish = await withAlive(4, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish',
    });
    expect(resolveEnding(endings, fourFinish).id).toBe(ENDING_4_ID);
  });

  it('resolves ending_3 for three survivors and for unfinished four or five', async () => {
    const endings = canonicalEndings();
    const three = await withAlive(3, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish',
    });
    expect(resolveEnding(endings, three).id).toBe(ENDING_3_ID);

    const fiveLeave = await withAlive(5, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'leave',
    });
    expect(resolveEnding(endings, fiveLeave).id).toBe(ENDING_3_ID);

    const fourLowTruth = await withAlive(4, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD - 1 },
      finalChoice: null,
    });
    expect(resolveEnding(endings, fourLowTruth).id).toBe(ENDING_3_ID);
  });

  it('resolves ending_2 and ending_1 from the survivor matrix', async () => {
    const endings = canonicalEndings();
    expect(resolveEnding(endings, await withAlive(2)).id).toBe(ENDING_2_ID);
    expect(resolveEnding(endings, await withAlive(1)).id).toBe(ENDING_1_ID);
  });

  it('keeps ending_0 ahead of the matrix even with truth and finish', async () => {
    const endings = canonicalEndings();
    const db = await content();
    let dead = createNewGame(db, 12);
    for (const hero of dead.heroes) dead = killHero(dead, hero.id);
    dead = {
      ...dead,
      counters: { ...dead.counters, [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish',
    };
    expect(resolveEnding(endings, dead).id).toBe('ending_0');
  });

  it('uses first matching rule in file order, not exact-then-range', async () => {
    const endings: EndingDef[] = [
      { id: 'ending_0', titleKey: 't0', bodyKeys: ['b0'], when: { survivors: 0 } },
      { id: ENDING_3_ID, titleKey: 't3', bodyKeys: ['b3'], when: { min: 3, max: 5 } },
      { id: ENDING_5_ID, titleKey: 't5', bodyKeys: ['b5'], when: { survivors: 5, truthMin: 5, finalChoice: 'finish' } },
    ];
    const fiveFinish = await withAlive(5, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish',
    });
    expect(resolveEnding(endings, fiveFinish).id).toBe(ENDING_3_ID);
  });

  it('selects the three ending_3 text variants and ending_1/ending_2 finish phrases', async () => {
    const finishedThree = await withAlive(3, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish',
    });
    expect(resolveEndingText(finishedThree)).toEqual({
      endingId: ENDING_3_ID,
      variant: ENDING_3_VARIANT_FINISHED,
      mentionFallen: false,
      finishFaceDetail: false,
    });

    const leftFour = await withAlive(4, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'leave',
    });
    expect(resolveEndingText(leftFour)).toEqual({
      endingId: ENDING_3_ID,
      variant: ENDING_3_VARIANT_LEFT_WITH_TRUTH,
      mentionFallen: true,
      finishFaceDetail: false,
    });

    const unfinishedFive = await withAlive(5, {
      counters: { [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD - 1 },
      finalChoice: null,
    });
    expect(resolveEndingText(unfinishedFive).variant).toBe(ENDING_3_VARIANT_UNFINISHED);

    const oneFinish = await withAlive(1, { finalChoice: 'finish' });
    expect(resolveEndingText(oneFinish)).toMatchObject({
      endingId: ENDING_1_ID,
      finishFaceDetail: true,
    });
    const twoNoFinish = await withAlive(2, { finalChoice: 'leave' });
    expect(resolveEndingText(twoNoFinish)).toMatchObject({
      endingId: ENDING_2_ID,
      finishFaceDetail: false,
    });
  });
});

describe('epilogue wall of the five (T4 #130)', () => {
  const EPILOGUE_HEROES = ['gleb', 'lera', 'timur', 'sonya', 'mark'];
  const EPILOGUE_STATES = ['alive', 'dead'];
  const EPILOGUE_PARAGRAPHS = ['p1', 'p2'];
  /** §4.3 budget: one 496 px line at 32 px holds ~29–31 characters. */
  const EPILOGUE_PARAGRAPH_BUDGET = 32;

  function shippedI18n() {
    const root = path.resolve('public');
    const manifest = ManifestSchema.parse(readJson(root, 'content/manifest.json'));
    return I18nSchema.parse(readJson(root, manifest.files.i18n));
  }

  it('ships all 28 epilogue keys inside the card text budget', () => {
    const i18n = shippedI18n();
    const keys = [
      ...EPILOGUE_HEROES.flatMap((heroId) =>
        EPILOGUE_STATES.flatMap((state) =>
          EPILOGUE_PARAGRAPHS.map((paragraph) => `ending.epilogue.${heroId}.${state}.${paragraph}`),
        ),
      ),
      ...['zero', 'e1', 'e2', 'e3', 'e4', 'e5'].map((segment) => `ending.epilogue.lead.${segment}`),
      'ending.epilogue.enter',
      'ending.epilogue.open',
    ];
    expect(keys.length).toBe(28);
    for (const key of keys) {
      const value = t(i18n, key);
      expect(value, key).not.toBe(key);
      expect(value.trim().length, key).toBeGreaterThan(0);
    }
    for (const heroId of EPILOGUE_HEROES) {
      for (const state of EPILOGUE_STATES) {
        for (const paragraph of EPILOGUE_PARAGRAPHS) {
          const key = `ending.epilogue.${heroId}.${state}.${paragraph}`;
          expect(t(i18n, key).length, key).toBeLessThanOrEqual(EPILOGUE_PARAGRAPH_BUDGET);
        }
      }
    }
  });

  it('keeps the fate keys independent of the resolved ending', async () => {
    const db = await content();
    const state = createNewGame(db, 21);
    const plain = epilogueCards(state, db.heroes).map((card) => card.textKeys);
    const finished = {
      ...state,
      counters: { ...state.counters, [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish' as const,
    };
    expect(epilogueCards(state, db.heroes).every((card) => card.alive)).toBe(true);
    expect(epilogueCards(finished, db.heroes).map((card) => card.textKeys)).toEqual(plain);
    const fallen = killHero(state, db.heroes[0].id);
    expect(epilogueCards(fallen, db.heroes)[0]?.alive).toBe(false);
    expect(epilogueCards(fallen, db.heroes)[0]?.textKeys).toEqual([
      `ending.epilogue.${db.heroes[0]?.id}.dead.p1`,
      `ending.epilogue.${db.heroes[0]?.id}.dead.p2`,
    ]);
    // The wall is always built from the five content heroes, even for ending_0.
    expect(epilogueCards({ ...fallen, finalChoice: 'leave' }, db.heroes).length).toBe(5);
  });
});
