import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../src/battle/BattleEngine';
import { battleItems } from '../../src/battle/setup';
import { ItemSchema } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('battleItems contract mapping', () => {
  it('keeps legacy content battle kinds and maps new battleEffect kinds', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    expect(battleItems(state, db, 'lev')[0]).toMatchObject({ id: 'lighter', kind: 'burn', power: 10 });
    expect(battleItems(state, db, 'asya')[0]).toMatchObject({ id: 'vacuum', kind: 'suck', power: 6 });
    expect(battleItems(state, db, 'mira')[0]).toMatchObject({ id: 'lockpick', kind: 'jab', power: 6 });
    expect(battleItems(state, db, 'nina')[0]).toMatchObject({ id: 'medkit', kind: 'heal', power: 36, consume: true });

    const lock = ItemSchema.parse({
      id: 'test_lock',
      nameKey: 'item.lockpick.name',
      descKey: 'item.lockpick.desc',
      icon: 0,
      category: 'unique',
      battleEffect: { type: 'lockDown', lockAmount: 4, targets: 'enemy' },
    });
    const dict = ItemSchema.parse({
      id: 'test_dict',
      nameKey: 'item.camera.name',
      descKey: 'item.camera.desc',
      icon: 0,
      category: 'unique',
      battleEffect: { type: 'dictaphone', prayerBonus: 2, targets: 'self' },
    });
    const extended = { ...db, items: [...db.items, lock, dict] };
    const lockState = {
      ...state,
      heroes: state.heroes.map((hero) => (hero.id === 'lev' ? { ...hero, uniqueItem: 'test_lock' } : hero)),
    };
    expect(battleItems(lockState, extended, 'lev')[0]).toMatchObject({
      id: 'test_lock',
      kind: 'lockDown',
      power: 4,
      lockAmount: 4,
    });
    const dictState = {
      ...state,
      heroes: state.heroes.map((hero) => (hero.id === 'lev' ? { ...hero, uniqueItem: 'test_dict' } : hero)),
    };
    expect(battleItems(dictState, extended, 'lev')[0]).toMatchObject({
      id: 'test_dict',
      kind: 'dictaphone',
      power: 2,
      prayerBonus: 2,
    });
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
        { id: 'e', defId: 'e', nameKey: 'e', hp: 50, maxHp: 50, atk: 1, def: 6, spd: 1, boss: false, ai: 'basic' },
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
        { id: 'e', defId: 'e', nameKey: 'e', hp: 50, maxHp: 50, atk: 1, def: 0, spd: 1, boss: false, ai: 'basic' },
      ],
    });
    dictEngine.submit({ type: 'item', itemId: 'dict', targetIndex: 0 });
    expect(dictEngine.combatant('h').prayer).toBe(3);
  });
});
