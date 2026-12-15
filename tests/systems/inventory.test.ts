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
    const dropped = dropItem(state, 'lev', 'lighter');
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    state = dropped.state;
    expect(heroById(state, 'lev').uniqueItem).toBeNull();
    expect(groupHasItem(state, 'group_a', 'lighter')).toBe(true);
    expect(groupHasItem(state, 'group_b', 'lighter')).toBe(true);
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

  it('transfers inside a group and heals with the medkit', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    const moved = transferItem(state, 'nina', 'asya', 'medkit', (id) => signatureOf(db, id));
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    state = moved.state;
    expect(heroById(state, 'nina').uniqueItem).toBeNull();
    expect(heroById(state, 'asya').slots).toContain('medkit');
    state = { ...state, heroes: state.heroes.map((hero) => (hero.id === 'lev' ? { ...hero, hp: 10 } : hero)) };
    const used = useFieldItem(state, db, 'asya', 'medkit', 'lev');
    expect(used.textKey).toBe('item.healed');
    expect(heroById(used.state, 'lev').hp).toBe(46);
    expect(heroById(used.state, 'asya').slots).not.toContain('medkit');
    expect(useFieldItem(used.state, db, 'lev', 'lighter', 'lev').error).toBe('item.not_now');
  });
});
