import { describe, expect, it } from 'vitest';
import { signatureOf, type ContentDB } from '../../src/core/ContentLoader';
import { DIRS, DIR_VEC } from '../../src/core/dir';
import { Rng } from '../../src/core/Rng';
import type { ItemDef } from '../../src/core/schemas';
import { activeGroup, heroById } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import {
  bagAdd,
  bagHasItem,
  bagRemove,
  deathDropItems,
  dropItem,
  grantItem,
  groupHasFreeSlot,
  hasItem,
  pickupFloor,
  pickupFloorAction,
  transferItem,
  useFieldItem,
} from '../../src/systems/InventorySystem';
import { planMove } from '../../src/systems/MovementSystem';
import { content } from '../helpers';

async function extendedContent(): Promise<ContentDB> {
  const db = await content();
  const template = db.items[0];
  if (!template) throw new Error('items');
  const custom = (id: string, category: ItemDef['category']): ItemDef => ({
    ...template,
    id,
    nameKey: `item.${id}.name`,
    descKey: `item.${id}.desc`,
    category,
  });
  return {
    ...db,
    items: [...db.items, custom('spare_tool', 'spare'), custom('story_key', 'story')],
  };
}

describe('InventorySystem', () => {
  it('keeps the story bag ordered, unique and idempotent', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    state = bagAdd(state, 'lighter');
    state = bagAdd(state, 'key_parlor');
    expect(state.storyBag).toEqual(['lighter', 'key_parlor']);
    expect(bagAdd(state, 'lighter')).toBe(state);
    expect(bagHasItem(state, 'lighter')).toBe(true);
    expect(bagHasItem(state, 'medkit')).toBe(false);

    const removed = bagRemove(state, 'lighter');
    expect(removed.storyBag).toEqual(['key_parlor']);
    expect(bagRemove(removed, 'missing')).toBe(removed);
  });

  it('checks hasItem for bag/group/any scopes without floor loot or dead heroes', async () => {
    const db = await content();
    const state = createNewGame(db, 1);

    expect(hasItem(state, 'lighter', 'bag')).toBe(false);
    expect(hasItem(state, 'lighter', 'group')).toBe(true);
    // camera belongs to gleb (group_b): not available to the active group_a.
    expect(hasItem(state, 'camera', 'group')).toBe(false);
    expect(hasItem(state, 'camera', 'group', 'group_b')).toBe(true);
    expect(hasItem(state, 'camera', 'any')).toBe(true);

    const dropped = dropItem(state, 'lev', 'lighter');
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    expect(heroById(dropped.state, 'lev').uniqueItem).toBeNull();
    // Floor loot never satisfies group/any/bag checks.
    expect(hasItem(dropped.state, 'lighter', 'group')).toBe(false);
    expect(hasItem(dropped.state, 'lighter', 'any')).toBe(false);
    expect(hasItem(dropped.state, 'lighter', 'bag')).toBe(false);

    const dead = {
      ...state,
      heroes: state.heroes.map((hero) =>
        hero.id === 'lev' ? { ...hero, alive: false, uniqueItem: 'lighter' } : hero,
      ),
    };
    expect(hasItem(dead, 'lighter', 'group')).toBe(false);
    expect(hasItem(dead, 'lighter', 'any')).toBe(false);

    const fromBag = { ...state, storyBag: ['thermal_lamp'] };
    expect(hasItem(fromBag, 'thermal_lamp', 'bag')).toBe(true);
    expect(hasItem(fromBag, 'thermal_lamp', 'group')).toBe(true);
    expect(hasItem(fromBag, 'thermal_lamp', 'any')).toBe(true);
  });

  it('reports groupHasFreeSlot only for living members with an empty slot', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    expect(groupHasFreeSlot(base, 'group_a')).toBe(true);
    expect(groupHasFreeSlot(base, 'missing')).toBe(false);

    const filled = {
      ...base,
      heroes: base.heroes.map((hero) =>
        hero.groupId === 'group_b' ? { ...hero, slots: ['lighter', 'vacuum'] as [string, string] } : hero,
      ),
    };
    expect(groupHasFreeSlot(filled, 'group_b')).toBe(false);
    expect(groupHasFreeSlot(filled, 'group_a')).toBe(true);

    const dead = {
      ...filled,
      heroes: filled.heroes.map((hero) =>
        hero.id === 'lev' ? { ...hero, alive: false, slots: [null, null] as [null, null] } : hero,
      ),
    };
    // lev is dead, asya/nina still have free slots; fill them and check again.
    const allGroupADeadOrFull = {
      ...dead,
      heroes: dead.heroes.map((hero) =>
        hero.groupId === 'group_a' && hero.alive
          ? { ...hero, slots: ['lighter', 'vacuum'] as [string, string] }
          : hero,
      ),
    };
    expect(groupHasFreeSlot(allGroupADeadOrFull, 'group_a')).toBe(false);
  });

  it('routes unique/spare/story floor items into the story bag and normal items into a free slot', async () => {
    const db = await extendedContent();
    const base = createNewGame(db, 1);
    const group = activeGroup(base);
    if (!group) throw new Error('group');
    const state = {
      ...base,
      floorItems: {
        [group.roomId]: [
          { itemId: 'camera', x: group.x, y: group.y },
          { itemId: 'spare_tool', x: group.x, y: group.y },
          { itemId: 'story_key', x: group.x, y: group.y },
          { itemId: 'medkit', x: group.x, y: group.y },
        ],
      },
    };

    const result = pickupFloor(state, db, group.id, group.x, group.y);
    expect(result.picked.sort()).toEqual(['camera', 'medkit', 'spare_tool', 'story_key']);
    expect(result.left).toEqual([]);
    expect(result.state.storyBag).toEqual(['camera', 'spare_tool', 'story_key']);
    expect(result.state.storyBag).not.toContain('medkit');
    expect(heroById(result.state, 'lev').slots).toEqual(['medkit', null]);
    expect(result.state.floorItems[group.roomId]).toBeUndefined();

    // Picking up a story item already in the bag does not duplicate it.
    const already = {
      ...base,
      storyBag: ['camera'],
      floorItems: { [group.roomId]: [{ itemId: 'camera', x: group.x, y: group.y }] },
    };
    const again = pickupFloorAction(already, db, group.id, group.x, group.y);
    expect(again.picked).toEqual(['camera']);
    expect(again.state.storyBag).toEqual(['camera']);
    expect(again.state.floorItems[group.roomId]).toBeUndefined();
  });

  it('respects tile and item filters and keeps the rest of the floor loot', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const group = activeGroup(base);
    if (!group) throw new Error('group');
    const other = { x: group.x + 1, y: group.y };
    const state = {
      ...base,
      floorItems: {
        [group.roomId]: [
          { itemId: 'lighter', x: group.x, y: group.y },
          { itemId: 'medkit', x: group.x, y: group.y },
          { itemId: 'bandage', x: other.x, y: other.y },
        ],
      },
    };

    const filtered = pickupFloor(state, db, group.id, group.x, group.y, 'medkit');
    expect(filtered.picked).toEqual(['medkit']);
    expect(filtered.left).toEqual([]);
    expect(filtered.state.storyBag).not.toContain('lighter');
    expect(heroById(filtered.state, 'lev').slots).toEqual(['medkit', null]);
    expect(filtered.state.floorItems[group.roomId]).toEqual([
      { itemId: 'lighter', x: group.x, y: group.y },
      { itemId: 'bandage', x: other.x, y: other.y },
    ]);
  });

  it('skips full heroes in members order and leaves normal items on the floor when nobody has a slot', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const group = activeGroup(base);
    if (!group) throw new Error('group');
    const tile = [{ itemId: 'medkit', x: group.x, y: group.y }];

    const levFull = {
      ...base,
      floorItems: { [group.roomId]: tile },
      heroes: base.heroes.map((hero) =>
        hero.id === 'lev' ? { ...hero, slots: ['lighter', 'vacuum'] as [string, string] } : hero,
      ),
    };
    const skipped = pickupFloor(levFull, db, group.id, group.x, group.y);
    expect(skipped.picked).toEqual(['medkit']);
    expect(heroById(skipped.state, 'lev').slots).toEqual(['lighter', 'vacuum']);
    expect(heroById(skipped.state, 'asya').slots).toEqual(['medkit', null]);

    const allFull = {
      ...base,
      floorItems: {
        [group.roomId]: [
          { itemId: 'bandage', x: group.x, y: group.y },
          { itemId: 'medkit', x: group.x, y: group.y },
        ],
      },
      heroes: base.heroes.map((hero) =>
        hero.groupId === 'group_a' ? { ...hero, slots: ['lighter', 'vacuum'] as [string, string] } : hero,
      ),
    };
    const left = pickupFloor(allFull, db, group.id, group.x, group.y);
    expect(left.picked).toEqual([]);
    expect(left.left.sort()).toEqual(['bandage', 'medkit']);
    expect(left.state).toBe(allFull);
    expect(left.state.floorItems[group.roomId]).toEqual(allFull.floorItems[group.roomId]);
  });

  it('does not pick up floor items automatically when moving', async () => {
    const db = await content();
    const base = createNewGame(db, 5);
    const group = activeGroup(base);
    if (!group) throw new Error('group');
    let checked = false;
    for (const dir of DIRS) {
      const vec = DIR_VEC[dir];
      const probe = planMove(base, db, dir, Rng.fromState(base.rngState), { encounters: false });
      if (!probe.moved || probe.blocked || probe.exit) continue;
      const nx = group.x + vec.x;
      const ny = group.y + vec.y;
      const withLoot = {
        ...base,
        floorItems: { [group.roomId]: [{ itemId: 'medkit', x: nx, y: ny }] },
      };
      const plan = planMove(withLoot, db, dir, Rng.fromState(withLoot.rngState), { encounters: false });
      expect(plan.moved).toBe(true);
      expect(plan.picked).toEqual([]);
      expect(plan.full).toBe(false);
      expect(plan.state.floorItems[group.roomId]).toEqual([{ itemId: 'medkit', x: nx, y: ny }]);
      expect(heroById(plan.state, 'lev').slots).toEqual([null, null]);
      expect(plan.state.storyBag).toEqual([]);
      checked = true;
      break;
    }
    expect(checked).toBe(true);
  });

  it('lists the items dropped on death (unique + slots, never *_spare)', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    const lev = { ...heroById(state, 'lev'), slots: ['thermal_lamp_spare', 'medkit'] as [string, string] };
    expect(deathDropItems(lev)).toEqual(['lighter', 'medkit']);
    expect(deathDropItems({ ...lev, uniqueItem: null, slots: [null, null] })).toEqual([]);
  });

  it('fills every free slot and then refuses another item', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    const sig = (id: string) => signatureOf(db, id);
    for (let i = 0; i < 4; i += 1) {
      const granted = grantItem(state, 'group_b', 'bandage', sig);
      expect(granted.ok).toBe(true);
      if (!granted.ok) return;
      state = granted.state;
    }
    expect(grantItem(state, 'group_b', 'bandage', sig).ok).toBe(false);
  });

  it('transfers inside a group and heals with the medkit in the active group only', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    const moved = transferItem(state, 'nina', 'asya', 'medkit', (id) => signatureOf(db, id));
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    state = moved.state;
    expect(heroById(state, 'nina').uniqueItem).toBeNull();
    expect(heroById(state, 'asya').slots).toContain('medkit');

    const healthy = state;
    const fullUsed = useFieldItem(healthy, db, 'asya', 'medkit', 'lev');
    expect(fullUsed.error).toBe('item.not_now');
    expect(heroById(fullUsed.state, 'asya').slots).toContain('medkit');

    const wrongGroup = useFieldItem(state, db, 'asya', 'medkit', 'gleb');
    expect(wrongGroup.error).toBe('item.not_now');
    expect(heroById(wrongGroup.state, 'asya').slots).toContain('medkit');

    const inactiveHolder = useFieldItem({ ...state, activeGroupId: 'group_b' }, db, 'asya', 'medkit', 'lev');
    expect(inactiveHolder.error).toBe('item.not_now');
    expect(heroById(inactiveHolder.state, 'asya').slots).toContain('medkit');

    state = { ...state, heroes: state.heroes.map((hero) => (hero.id === 'lev' ? { ...hero, hp: 10 } : hero)) };
    const used = useFieldItem(state, db, 'asya', 'medkit', 'lev');
    expect(used.textKey).toBe('item.healed');
    expect(heroById(used.state, 'lev').hp).toBe(46);
    expect(heroById(used.state, 'asya').slots).not.toContain('medkit');
    expect(useFieldItem(used.state, db, 'lev', 'lighter', 'lev').error).toBe('item.not_now');
  });
});
