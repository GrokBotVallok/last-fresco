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
    state = bagAdd(state, 'thermal_lamp');
    state = bagAdd(state, 'key_parlor');
    expect(state.storyBag).toEqual(['thermal_lamp', 'key_parlor']);
    expect(bagAdd(state, 'thermal_lamp')).toBe(state);
    expect(bagHasItem(state, 'thermal_lamp')).toBe(true);
    expect(bagHasItem(state, 'medkit')).toBe(false);

    const removed = bagRemove(state, 'thermal_lamp');
    expect(removed.storyBag).toEqual(['key_parlor']);
    expect(bagRemove(removed, 'missing')).toBe(removed);
  });

  it('checks hasItem for bag/group/any scopes without floor loot or dead heroes', async () => {
    const db = await content();
    const state = createNewGame(db, 1);

    expect(hasItem(state, 'thermal_lamp', 'bag')).toBe(false);
    expect(hasItem(state, 'thermal_lamp', 'group')).toBe(true);
    // restorer_kit belongs to timur (group_b): not available to the active group_a.
    expect(hasItem(state, 'restorer_kit', 'group')).toBe(false);
    expect(hasItem(state, 'restorer_kit', 'group', 'group_b')).toBe(true);
    expect(hasItem(state, 'restorer_kit', 'any')).toBe(true);

    const dropped = dropItem(state, 'gleb', 'thermal_lamp');
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    expect(heroById(dropped.state, 'gleb').uniqueItem).toBeNull();
    // Floor loot never satisfies group/any/bag checks.
    expect(hasItem(dropped.state, 'thermal_lamp', 'group')).toBe(false);
    expect(hasItem(dropped.state, 'thermal_lamp', 'any')).toBe(false);
    expect(hasItem(dropped.state, 'thermal_lamp', 'bag')).toBe(false);

    const dead = {
      ...state,
      heroes: state.heroes.map((hero) =>
        hero.id === 'gleb' ? { ...hero, alive: false, uniqueItem: 'thermal_lamp' } : hero,
      ),
    };
    expect(hasItem(dead, 'thermal_lamp', 'group')).toBe(false);
    expect(hasItem(dead, 'thermal_lamp', 'any')).toBe(false);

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
        hero.groupId === 'group_b' ? { ...hero, slots: ['thermal_lamp', 'vacuum'] as [string, string] } : hero,
      ),
    };
    expect(groupHasFreeSlot(filled, 'group_b')).toBe(false);
    expect(groupHasFreeSlot(filled, 'group_a')).toBe(true);

    const dead = {
      ...filled,
      heroes: filled.heroes.map((hero) =>
        hero.id === 'gleb' ? { ...hero, alive: false, slots: [null, null] as [null, null] } : hero,
      ),
    };
    // gleb is dead, lera/sonya still have free slots; fill them and check again.
    const allGroupADeadOrFull = {
      ...dead,
      heroes: dead.heroes.map((hero) =>
        hero.groupId === 'group_a' && hero.alive
          ? { ...hero, slots: ['thermal_lamp', 'vacuum'] as [string, string] }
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
          { itemId: 'flash_camera', x: group.x, y: group.y },
          { itemId: 'spare_tool', x: group.x, y: group.y },
          { itemId: 'story_key', x: group.x, y: group.y },
          { itemId: 'medkit', x: group.x, y: group.y },
        ],
      },
    };

    const result = pickupFloor(state, db, group.id, group.x, group.y);
    expect(result.picked.sort()).toEqual(['flash_camera', 'medkit', 'spare_tool', 'story_key']);
    expect(result.left).toEqual([]);
    expect(result.state.storyBag).toEqual(['flash_camera', 'spare_tool', 'story_key']);
    expect(result.state.storyBag).not.toContain('medkit');
    expect(heroById(result.state, 'gleb').slots).toEqual(['medkit', null]);
    expect(result.state.floorItems[group.roomId]).toBeUndefined();

    // Picking up a story item already in the bag does not duplicate it.
    const already = {
      ...base,
      storyBag: ['flash_camera'],
      floorItems: { [group.roomId]: [{ itemId: 'flash_camera', x: group.x, y: group.y }] },
    };
    const again = pickupFloorAction(already, db, group.id, group.x, group.y);
    expect(again.picked).toEqual(['flash_camera']);
    expect(again.state.storyBag).toEqual(['flash_camera']);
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
          { itemId: 'thermal_lamp', x: group.x, y: group.y },
          { itemId: 'medkit', x: group.x, y: group.y },
          { itemId: 'galoshes', x: other.x, y: other.y },
        ],
      },
    };

    const filtered = pickupFloor(state, db, group.id, group.x, group.y, 'medkit');
    expect(filtered.picked).toEqual(['medkit']);
    expect(filtered.left).toEqual([]);
    expect(filtered.state.storyBag).not.toContain('thermal_lamp');
    expect(heroById(filtered.state, 'gleb').slots).toEqual(['medkit', null]);
    expect(filtered.state.floorItems[group.roomId]).toEqual([
      { itemId: 'thermal_lamp', x: group.x, y: group.y },
      { itemId: 'galoshes', x: other.x, y: other.y },
    ]);
  });

  it('skips full heroes in members order and leaves normal items on the floor when nobody has a slot', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const group = activeGroup(base);
    if (!group) throw new Error('group');
    const tile = [{ itemId: 'medkit', x: group.x, y: group.y }];

    const glebFull = {
      ...base,
      floorItems: { [group.roomId]: tile },
      heroes: base.heroes.map((hero) =>
        hero.id === 'gleb' ? { ...hero, slots: ['thermal_lamp', 'vacuum'] as [string, string] } : hero,
      ),
    };
    const skipped = pickupFloor(glebFull, db, group.id, group.x, group.y);
    expect(skipped.picked).toEqual(['medkit']);
    expect(heroById(skipped.state, 'gleb').slots).toEqual(['thermal_lamp', 'vacuum']);
    expect(heroById(skipped.state, 'lera').slots).toEqual(['medkit', null]);

    const allFull = {
      ...base,
      floorItems: {
        [group.roomId]: [
          { itemId: 'galoshes', x: group.x, y: group.y },
          { itemId: 'medkit', x: group.x, y: group.y },
        ],
      },
      heroes: base.heroes.map((hero) =>
        hero.groupId === 'group_a' ? { ...hero, slots: ['thermal_lamp', 'vacuum'] as [string, string] } : hero,
      ),
    };
    const left = pickupFloor(allFull, db, group.id, group.x, group.y);
    expect(left.picked).toEqual([]);
    expect(left.left.sort()).toEqual(['galoshes', 'medkit']);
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
      expect(heroById(plan.state, 'gleb').slots).toEqual([null, null]);
      expect(plan.state.storyBag).toEqual([]);
      checked = true;
      break;
    }
    expect(checked).toBe(true);
  });

  it('lists the items dropped on death (unique + slots, never *_spare)', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    const hero = { ...heroById(state, 'gleb'), slots: ['thermal_lamp_spare', 'medkit'] as [string, string] };
    expect(deathDropItems(hero)).toEqual(['thermal_lamp', 'medkit']);
    expect(deathDropItems({ ...hero, uniqueItem: null, slots: [null, null] })).toEqual([]);
  });

  it('fills every free slot and then refuses another item', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    const sig = (id: string) => signatureOf(db, id);
    for (let i = 0; i < 4; i += 1) {
      const granted = grantItem(state, 'group_b', 'medkit', sig);
      expect(granted.ok).toBe(true);
      if (!granted.ok) return;
      state = granted.state;
    }
    expect(grantItem(state, 'group_b', 'medkit', sig).ok).toBe(false);
  });

  it('transfers inside a group and heals with the medkit in the active group only', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      heroes: base.heroes.map((hero) =>
        hero.id === 'lera' ? { ...hero, slots: ['medkit', null] as [string | null, string | null] } : hero,
      ),
    };
    const moved = transferItem(state, 'lera', 'sonya', 'medkit', (id) => signatureOf(db, id));
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const after = moved.state;
    expect(heroById(after, 'lera').slots).toEqual([null, null]);
    expect(heroById(after, 'sonya').slots).toContain('medkit');

    const healthy = after;
    const fullUsed = useFieldItem(healthy, db, 'sonya', 'medkit', 'gleb');
    expect(fullUsed.error).toBe('item.not_now');
    expect(heroById(fullUsed.state, 'sonya').slots).toContain('medkit');

    const wrongGroup = useFieldItem(after, db, 'sonya', 'medkit', 'timur');
    expect(wrongGroup.error).toBe('item.not_now');
    expect(heroById(wrongGroup.state, 'sonya').slots).toContain('medkit');

    const inactiveHolder = useFieldItem({ ...after, activeGroupId: 'group_b' }, db, 'sonya', 'medkit', 'gleb');
    expect(inactiveHolder.error).toBe('item.not_now');
    expect(heroById(inactiveHolder.state, 'sonya').slots).toContain('medkit');

    const hurt = {
      ...after,
      heroes: after.heroes.map((hero) => (hero.id === 'gleb' ? { ...hero, hp: 10 } : hero)),
    };
    const used = useFieldItem(hurt, db, 'sonya', 'medkit', 'gleb');
    expect(used.textKey).toBe('item.healed');
    expect(heroById(used.state, 'gleb').hp).toBe(25);
    expect(heroById(used.state, 'sonya').slots).not.toContain('medkit');
    expect(useFieldItem(used.state, db, 'gleb', 'thermal_lamp', 'gleb').error).toBe('item.not_now');
  });
});
