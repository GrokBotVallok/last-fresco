import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../src/battle/BattleEngine';
import { battleItems } from '../../src/battle/setup';
import { ItemSchema } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('battleItems contract mapping', () => {
  it('maps new battleEffect kinds and keeps legacy battle kinds', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    expect(battleItems(state, db, 'lera')[0]).toMatchObject({ id: 'flash_camera', kind: 'flash', power: 0 });
    expect(battleItems(state, db, 'sonya')[0]).toMatchObject({ id: 'lockpicks', kind: 'lockDown', power: 4, lockAmount: 4 });
    expect(battleItems(state, db, 'mark')[0]).toMatchObject({ id: 'dictaphone', kind: 'dictaphone', power: 2, prayerBonus: 2 });
    expect(battleItems(state, db, 'gleb')[0]).toMatchObject({ id: 'thermal_lamp', kind: 'none', power: 0 });

    const lock = ItemSchema.parse({
      id: 'test_lock',
      nameKey: 'item.lockpicks.name',
      descKey: 'item.lockpicks.desc',
      icon: 0,
      category: 'unique',
      battleEffect: { type: 'lockDown', lockAmount: 4, targets: 'enemy' },
    });
    const dict = ItemSchema.parse({
      id: 'test_dict',
      nameKey: 'item.dictaphone.name',
      descKey: 'item.dictaphone.desc',
      icon: 0,
      category: 'unique',
      battleEffect: { type: 'dictaphone', prayerBonus: 2, targets: 'self' },
    });
    const legacy = ItemSchema.parse({
      id: 'test_legacy',
      nameKey: 'item.restorer_kit.name',
      descKey: 'item.restorer_kit.desc',
      icon: 0,
      category: 'unique',
      battle: 'burn',
      power: 10,
    });
    const extended = { ...db, items: [...db.items, lock, dict, legacy] };
    const lockState = {
      ...state,
      heroes: state.heroes.map((hero) => (hero.id === 'gleb' ? { ...hero, uniqueItem: 'test_lock' } : hero)),
    };
    expect(battleItems(lockState, extended, 'gleb')[0]).toMatchObject({
      id: 'test_lock',
      kind: 'lockDown',
      power: 4,
      lockAmount: 4,
    });
    const dictState = {
      ...state,
      heroes: state.heroes.map((hero) => (hero.id === 'gleb' ? { ...hero, uniqueItem: 'test_dict' } : hero)),
    };
    expect(battleItems(dictState, extended, 'gleb')[0]).toMatchObject({
      id: 'test_dict',
      kind: 'dictaphone',
      power: 2,
      prayerBonus: 2,
    });
    const legacyState = {
      ...state,
      heroes: state.heroes.map((hero) => (hero.id === 'gleb' ? { ...hero, uniqueItem: 'test_legacy' } : hero)),
    };
    expect(battleItems(legacyState, extended, 'gleb')[0]).toMatchObject({ id: 'test_legacy', kind: 'burn', power: 10 });
  });

  it('applies lockDown and dictaphone in the current battle engine', () => {
    const lockEngine = new BattleEngine({
      rngState: 1,
      flags: {},
      heroes: [
        {
          id: 'h',
          nameKey: 'h',
          hp: 20,
          maxHp: 20,
          atk: 5,
          def: 0,
          spd: 10,
          prayer: 1,
          items: [{ id: 'lock', kind: 'lockDown', power: 4, lockAmount: 4, consume: false }],
        },
      ],
      enemies: [
        { id: 'e', defId: 'e', nameKey: 'e', hp: 50, maxHp: 50, atk: 1, def: 6, spd: 1, boss: false, pattern: 'basic' },
      ],
    });
    lockEngine.submit({ type: 'item', itemId: 'lock', targetIndex: 0 });
    expect(lockEngine.combatant('e').def).toBe(2);

    const dictEngine = new BattleEngine({
      rngState: 1,
      flags: {},
      heroes: [
        {
          id: 'h',
          nameKey: 'h',
          hp: 20,
          maxHp: 20,
          atk: 5,
          def: 0,
          spd: 10,
          prayer: 1,
          items: [{ id: 'dict', kind: 'dictaphone', power: 2, prayerBonus: 2, consume: false }],
        },
      ],
      enemies: [
        { id: 'e', defId: 'e', nameKey: 'e', hp: 50, maxHp: 50, atk: 1, def: 0, spd: 1, boss: false, pattern: 'basic' },
      ],
    });
    dictEngine.submit({ type: 'item', itemId: 'dict', targetIndex: 0 });
    expect(dictEngine.combatant('h').prayer).toBe(3);
  });
});
