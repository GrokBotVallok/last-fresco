import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { Rng } from '../../src/core/Rng';
import { GameStateSchema } from '../../src/core/schemas';
import { createNewGame, GROUP_IDS, START_COUNTERS } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('GameFactory', () => {
  it('builds a GameState v3 with two canonical groups at their spawns', async () => {
    const db = await content();
    const state = createNewGame(db, 7);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.schemaVersion).toBe(3);
    expect(GameStateSchema.parse(state)).toEqual(state);

    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.groups.map((group) => group.id)).toEqual([...GROUP_IDS]);
    expect(state.activeGroupId).toBe('group_a');

    const start = db.manifest.startRoom;
    expect(state.roomsVisited).toEqual([start]);
    db.manifest.groups.forEach((spec, index) => {
      const group = state.groups[index];
      expect(group?.members).toEqual(spec.members);
      expect(group?.roomId).toBe(start);
      const spawn = db.spawns[start]?.[spec.spawn];
      expect(group?.x).toBe(spawn?.x);
      expect(group?.y).toBe(spawn?.y);
      for (const member of spec.members) {
        expect(state.heroes.find((hero) => hero.id === member)?.groupId).toBe(group?.id);
      }
    });
  });

  it('initializes v3 collections, storyBag and counters', async () => {
    const db = await content();
    const state = createNewGame(db, 7);
    expect(state.storyBag).toEqual([]);
    expect(state.floorItems).toEqual({});
    expect(state.flags).toEqual({});
    expect(state.counters).toEqual({ truth_count: 0, encounter_cooldown: 0 });
    expect(state.counters).toEqual({ ...START_COUNTERS });
    expect(state.notesFound).toEqual([]);
    expect(state.timers).toEqual([]);
    expect(state.repaint).toEqual({});
    expect(state.finalChoice).toBeNull();
    expect(state.playTimeSec).toBe(0);
    expect(state.seed).toBe(7);
    expect(state.rngState).toBe(new Rng(7).getState());

    expect(createNewGame(db, -1).seed).toBe((-1) >>> 0);
    const first = createNewGame(db, 7);
    const second = createNewGame(db, 7);
    expect(first).toEqual(second);
    expect(first.heroes).not.toBe(second.heroes);
    expect(first.storyBag).not.toBe(second.storyBag);
    expect(first.counters).not.toBe(second.counters);
  });

  it('gives every hero full stats, the unique item and their start slots', async () => {
    const db = await content();
    const fixture: ContentDB = {
      ...db,
      heroes: db.heroes.map((hero) => {
        if (hero.id === 'gleb') return { ...hero, startSlots: ['medkit', 'key_parlor'] };
        if (hero.id === 'sonya') return { ...hero, startSlots: ['thermal_lamp'] };
        return hero;
      }),
    };
    const state = createNewGame(fixture, 11);
    for (const def of fixture.heroes) {
      const hero = state.heroes.find((entry) => entry.id === def.id);
      expect(hero).toBeDefined();
      if (!hero) continue;
      expect(hero.hp).toBe(def.maxHp);
      expect(hero.maxHp).toBe(def.maxHp);
      expect(hero.prayer).toBe(def.prayer);
      expect(hero.maxPrayer).toBe(def.prayer);
      expect(hero.atk).toBe(def.atk);
      expect(hero.def).toBe(def.def);
      expect(hero.spd).toBe(def.spd);
      expect(hero.alive).toBe(true);
      expect(hero.uniqueItem).toBe(def.uniqueItem);
    }
    expect(state.heroes.find((hero) => hero.id === 'gleb')?.slots).toEqual(['medkit', 'key_parlor']);
    expect(state.heroes.find((hero) => hero.id === 'sonya')?.slots).toEqual(['thermal_lamp', null]);
    expect(state.heroes.find((hero) => hero.id === 'lera')?.slots).toEqual([null, null]);
    expect(GameStateSchema.safeParse(state).success).toBe(true);
  });

  it('maps legacy manifest group ids by order to group_a / group_b', async () => {
    const db = await content();
    const fixture: ContentDB = {
      ...db,
      manifest: {
        ...db.manifest,
        groups: db.manifest.groups.map((spec, index) => ({ ...spec, id: `legacy_${index}` })),
      },
    };
    const state = createNewGame(fixture, 3);
    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.activeGroupId).toBe('group_a');
    for (const group of state.groups) {
      for (const member of group.members) {
        expect(state.heroes.find((hero) => hero.id === member)?.groupId).toBe(group.id);
      }
    }
    expect(GameStateSchema.safeParse(state).success).toBe(true);
  });

  it('supports a single starting group', async () => {
    const db = await content();
    const fixture: ContentDB = {
      ...db,
      manifest: { ...db.manifest, groups: db.manifest.groups.slice(0, 1) },
    };
    const state = createNewGame(fixture, 3);
    expect(state.groups.map((group) => group.id)).toEqual(['group_a']);
    expect(state.activeGroupId).toBe('group_a');
    expect(GameStateSchema.safeParse(state).success).toBe(true);
  });

  it('rejects broken manifests with clear errors', async () => {
    const db = await content();
    const start = db.manifest.startRoom;
    const first = db.manifest.groups[0];
    if (!first) throw new Error('manifest group');

    const missingSpawn: ContentDB = {
      ...db,
      manifest: { ...db.manifest, groups: [{ ...first, spawn: 'missing_spawn' }] },
    };
    expect(() => createNewGame(missingSpawn, 1)).toThrow(`spawn:${start}:missing_spawn`);

    const unknownHero: ContentDB = {
      ...db,
      manifest: { ...db.manifest, groups: [{ ...first, members: ['gleb', 'nobody'] }] },
    };
    expect(() => createNewGame(unknownHero, 1)).toThrow('hero:nobody');

    const duplicatedHero: ContentDB = {
      ...db,
      manifest: {
        ...db.manifest,
        groups: [first, { ...(db.manifest.groups[1] ?? first), members: ['gleb'] }],
      },
    };
    expect(() => createNewGame(duplicatedHero, 1)).toThrow('hero:gleb');

    const tooManyGroups: ContentDB = {
      ...db,
      manifest: { ...db.manifest, groups: [first, first, first] },
    };
    expect(() => createNewGame(tooManyGroups, 1)).toThrow('group:count:3');

    const noGroups: ContentDB = { ...db, manifest: { ...db.manifest, groups: [] } };
    expect(() => createNewGame(noGroups, 1)).toThrow('group:start');
  });
});
