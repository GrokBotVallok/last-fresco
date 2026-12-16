import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { activeGroup, heroById } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import {
  formatPlayTime,
  groupActionState,
  groupHeroSelectable,
  groupModel,
  inventoryModel,
  itemWhereLabel,
  journalModel,
  mapModel,
  pauseMenuKeys,
  prototypeEndModel,
  type InventoryItemView,
  type MapPlan,
} from '../../src/ui/views';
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

  it('resolves item "where" templates without raw placeholders', () => {
    const i18n = {
      item: {
        where_unique: 'у {name} · уникальный',
        where_slot: 'слот {n}',
        where_bag: 'Сюжетный мешок',
        details: 'Где: {where}',
      },
    };
    const base: InventoryItemView = {
      itemId: 'thermal_lamp',
      name: 'Тепловизор',
      desc: 'desc',
      icon: 0,
      category: 'unique',
      source: 'unique',
      passive: false,
    };
    expect(itemWhereLabel(base, 'Глеб', i18n)).toBe('Где: у Глеб · уникальный');
    expect(itemWhereLabel({ ...base, itemId: 'medkit', source: 'slot', slotIndex: 1 }, 'Глеб', i18n)).toBe(
      'Где: слот 2',
    );
    const bag = itemWhereLabel({ ...base, itemId: 'key_parlor', source: 'bag' }, '', i18n);
    expect(bag).toBe('Где: Сюжетный мешок');
    for (const text of [itemWhereLabel(base, 'Глеб', i18n), bag]) {
      expect(text).not.toMatch(/[{}]/);
    }
  });

  it('limits battle pause to resume/settings/controls/title', () => {
    expect(pauseMenuKeys(true)).toEqual(['resume', 'settings', 'controls', 'to_title']);
    expect(pauseMenuKeys(true)).not.toContain('inventory');
    expect(pauseMenuKeys(true)).not.toContain('journal');
    expect(pauseMenuKeys(true)).not.toContain('map');
    expect(pauseMenuKeys(false)).toEqual(
      expect.arrayContaining(['resume', 'inventory', 'journal', 'map', 'settings', 'controls', 'to_title']),
    );
  });

  it('explains disabled group operations and locks inactive groups in another room', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const splitRoom = {
      ...base,
      groups: base.groups.map((group) =>
        group.id === 'group_b' ? { ...group, roomId: 'z1_vestibule', x: 2, y: 1 } : group,
      ),
      roomsVisited: [...base.roomsVisited, 'z1_vestibule'],
    };
    const apart = groupModel(splitRoom, db, db.i18n);
    expect(apart.sameRoom).toBe(false);
    expect(groupHeroSelectable(apart, 'group_a')).toBe(true);
    expect(groupHeroSelectable(apart, 'group_b')).toBe(false);
    const apartActions = groupActionState(apart, []);
    expect(apartActions.make_active.enabled).toBe(true);
    expect(apartActions.transfer).toEqual({ enabled: false, reasonKey: 'party.none' });
    expect(apartActions.merge).toEqual({ enabled: false, reasonKey: 'ui.different_rooms' });

    const sameRoom = groupModel(base, db, db.i18n);
    expect(sameRoom.sameRoom).toBe(true);
    expect(groupHeroSelectable(sameRoom, 'group_b')).toBe(true);
    const sameActions = groupActionState(sameRoom, []);
    expect(sameActions.transfer).toEqual({ enabled: false, reasonKey: 'party.none' });
    expect(sameActions.merge).toEqual({ enabled: false, reasonKey: 'ui.group_max' });
    expect(groupActionState(sameRoom, ['gleb']).transfer.enabled).toBe(true);
    expect(groupActionState(sameRoom, ['timur']).transfer).toEqual({ enabled: false, reasonKey: 'ui.group_full' });
    expect(groupActionState(sameRoom, ['gleb']).merge.reasonKey).toBe('ui.group_max');
  });

  it('builds map rooms from content.plan with visited markers, current highlight and fog', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const state = { ...base, roomsVisited: [db.manifest.startRoom, 'z1_vestibule'] };
    const plan: MapPlan = {
      width: 200,
      height: 100,
      rooms: [
        { id: 'z1_porch', labelKey: 'room.z1_porch', x: 10, y: 10, w: 50, h: 25, links: ['z1_vestibule'] },
        { id: 'z1_vestibule', labelKey: 'room.z1_vestibule', x: 80, y: 10, w: 50, h: 25, links: ['z1_porch', 'z3_dining'] },
        { id: 'z3_dining', labelKey: 'room.z3_dining', x: 140, y: 10, w: 40, h: 25, links: ['z1_vestibule'] },
      ],
      fog: [{ id: 'east_wing', labelKey: 'map.east_wing', x: 140, y: 50, w: 40, h: 30 }],
    };
    const model = mapModel(state, { ...db, plan }, db.i18n);
    expect(model.rooms.map((room) => room.id)).toEqual(['z1_porch', 'z1_vestibule', 'z3_dining']);
    expect(model.fog).toHaveLength(1);
    expect(model.fog[0]?.id).toBe('east_wing');
    const porch = model.rooms.find((room) => room.id === 'z1_porch');
    const vestibule = model.rooms.find((room) => room.id === 'z1_vestibule');
    const hidden = model.rooms.find((room) => room.id === 'z3_dining');
    expect(porch?.current).toBe(true);
    expect(porch?.markers.length).toBeGreaterThan(0);
    expect(vestibule?.visited).toBe(true);
    expect(hidden?.visited).toBe(false);
  });

  it('falls back to a generic content-derived stub when content.plan is absent (#35)', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const model = mapModel(base, db, db.i18n);
    expect(model.rooms.map((room) => room.id).sort()).toEqual(db.rooms.map((room) => room.id).sort());
    expect(model.width).toBeGreaterThan(0);
    expect(model.height).toBeGreaterThan(0);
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
