import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { activeGroup, heroById } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import { formatPlayTime, groupModel, inventoryModel, journalModel, mapModel, prototypeEndModel } from '../../src/ui/views';
import { content } from '../helpers';

function withNoteContent(db: ContentDB): ContentDB {
  return {
    ...db,
    notes: [
      { id: 'note_01', kind: 'note', titleKey: 'note.note_01.title', bodyKey: 'note.note_01.body', truth: 0 },
      { id: 'note_02', kind: 'note', titleKey: 'note.note_02.title', bodyKey: 'note.note_02.body', truth: 1 },
      { id: 'note_03', kind: 'note', titleKey: 'note.note_03.title', bodyKey: 'note.note_03.body', truth: 0 },
      { id: 'fresco_01', kind: 'fresco', titleKey: 'note.fresco_01.title', bodyKey: 'note.fresco_01.body', truth: 1 },
      {
        id: 'fresco_02',
        kind: 'fresco',
        titleKey: 'note.fresco_02.title',
        bodyKey: 'note.fresco_02.body_unrevealed',
        revealedKey: 'note.fresco_02.revealed',
        truth: 1,
      },
    ],
  };
}

describe('ui view models', () => {
  it('formats play time as mm:ss and h:mm:ss past an hour', () => {
    expect(formatPlayTime(0)).toBe('00:00');
    expect(formatPlayTime(65)).toBe('01:05');
    expect(formatPlayTime(3599)).toBe('59:59');
    expect(formatPlayTime(3661)).toBe('1:01:01');
  });

  it('builds journal tabs from found notes only and keeps the truth counter', async () => {
    const db = withNoteContent(await content());
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      counters: { ...base.counters, truth_count: 2 },
      notesFound: ['fresco_01', 'note_02'],
      flags: { read_fresco_02: true },
    };
    const model = journalModel(state, db, db.i18n);
    expect(model.notes.map((entry) => entry.id)).toEqual(['note_02']);
    expect(model.frescoes.map((entry) => entry.id)).toEqual(['fresco_01']);
    expect(model.notes[0]?.truth).toBe(true);
    expect(model.totalFound).toBe(2);
    expect(model.truth).toBe(2);
    expect(model.cassettes).toEqual([]);
  });

  it('builds inventory cards for the active group and the story bag', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      storyBag: ['key_parlor'],
      heroes: base.heroes.map((hero) =>
        hero.id === 'gleb' ? { ...hero, slots: ['medkit', null] as [string | null, string | null] } : hero,
      ),
    };
    const model = inventoryModel(state, db, db.i18n);
    expect(model.heroes.map((hero) => hero.id)).toEqual(['gleb', 'lera', 'sonya']);
    expect(model.heroes[0]?.unique?.itemId).toBe('thermal_lamp');
    expect(model.heroes[0]?.slots[0]?.itemId).toBe('medkit');
    expect(model.bag.map((item) => item.itemId)).toEqual(['key_parlor']);
    expect(model.targets.map((target) => target.id)).toEqual(['gleb', 'lera', 'sonya']);
  });

  it('builds group cards with losses, split and merge availability', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const model = groupModel(base, db, db.i18n);
    expect(model.cards.map((card) => card.id)).toEqual(['group_a', 'group_b']);
    expect(model.cards[0]?.active).toBe(true);
    expect(model.losses).toEqual([]);
    expect(model.canSplit).toBe(false);
    expect(model.canMerge).toBe(false);

    const deadMark = base.heroes.map((hero) => (hero.id === 'mark' ? { ...hero, alive: false } : hero));
    const single = {
      ...base,
      groups: base.groups
        .filter((group) => group.id === 'group_a')
        .map((group) => ({ ...group, members: ['gleb', 'lera'] })),
      heroes: deadMark,
      activeGroupId: 'group_a',
    };
    const only = groupModel(single, db, db.i18n);
    expect(only.canSplit).toBe(true);
    expect(only.cards).toHaveLength(1);
    expect(only.losses.length).toBeGreaterThan(0);
  });

  it('builds map rooms with visited markers, current highlight and fog', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const state = { ...base, roomsVisited: [db.manifest.startRoom, 'z1_vestibule'] };
    const model = mapModel(state, db, db.i18n);
    expect(model.rooms).toHaveLength(9);
    expect(model.fog.length).toBeGreaterThan(0);
    const porch = model.rooms.find((room) => room.id === 'z1_porch');
    const vestibule = model.rooms.find((room) => room.id === 'z1_vestibule');
    const hidden = model.rooms.find((room) => room.id === 'z3_dining');
    expect(porch?.current).toBe(true);
    expect(porch?.markers.length).toBeGreaterThan(0);
    expect(vestibule?.visited).toBe(true);
    expect(hidden?.visited).toBe(false);
  });

  it('summarises prototype end statistics in canonical hero order', async () => {
    const db = withNoteContent(await content());
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      playTimeSec: 125,
      counters: { ...base.counters, truth_count: 3 },
      flags: { boss_butler_dead: true },
      notesFound: ['note_01', 'fresco_01', 'note_02'],
      heroes: base.heroes.map((hero) =>
        hero.id === 'timur' || hero.id === 'mark' ? { ...hero, alive: false } : hero,
      ),
    };
    const model = prototypeEndModel(state, db, db.i18n);
    expect(model.timeText).toBe('02:05');
    expect(model.truth).toBe(3);
    expect(model.foundNotes).toBe(3);
    expect(model.totalNotes).toBe(5);
    expect(model.foundTitles).toHaveLength(3);
    expect(model.survived).toHaveLength(3);
    expect(model.died).toHaveLength(2);
    expect(model.bossDefeated).toBe(true);
  });

  it('reads group/hero data without mutating the state', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    const snapshot = JSON.stringify(state);
    groupModel(state, db, db.i18n);
    inventoryModel(state, db, db.i18n);
    prototypeEndModel(state, db, db.i18n);
    mapModel(state, db, db.i18n);
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(activeGroup(state)?.id).toBe('group_a');
    expect(heroById(state, 'gleb').alive).toBe(true);
  });
});
