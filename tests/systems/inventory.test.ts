import { describe, expect, it } from 'vitest';
import { heroById } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import { dropItem, grantItem, groupHasItem, transferItem, useFieldItem } from '../../src/systems/InventorySystem';
import { signatureOf } from '../../src/core/ContentLoader';
import { content } from '../helpers';

describe('InventorySystem', () => {
  it('treats a tool on the same room floor as available', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    const dropped = dropItem(state, 'gleb', 'thermal_lamp');
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    state = dropped.state;
    expect(heroById(state, 'gleb').uniqueItem).toBeNull();
    expect(groupHasItem(state, 'group_a', 'thermal_lamp')).toBe(true);
    expect(groupHasItem(state, 'group_b', 'thermal_lamp')).toBe(true);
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

  it('transfers inside a group and heals with a consumable', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    const moved = transferItem(state, 'sonya', 'lera', 'lockpicks', (id) => signatureOf(db, id));
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    state = moved.state;
    expect(heroById(state, 'sonya').uniqueItem).toBeNull();
    expect(heroById(state, 'lera').slots).toContain('lockpicks');
    state = {
      ...state,
      heroes: state.heroes.map((hero) => {
        if (hero.id === 'gleb') return { ...hero, hp: 10 };
        if (hero.id === 'lera') return { ...hero, slots: ['lockpicks', 'medkit'] };
        return hero;
      }),
    };
    const used = useFieldItem(state, db, 'lera', 'medkit', 'gleb');
    expect(used.textKey).toBe('item.healed');
    expect(heroById(used.state, 'gleb').hp).toBe(25);
    expect(heroById(used.state, 'lera').slots).not.toContain('medkit');
    expect(useFieldItem(used.state, db, 'gleb', 'thermal_lamp', 'gleb').error).toBe('item.not_now');
  });
});
