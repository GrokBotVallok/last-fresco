import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import { activeGroup } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import { planMove } from '../../src/systems/MovementSystem';
import { content } from '../helpers';

describe('MovementSystem', () => {
  it('blocks wall cells and moves onto free neighbouring tiles', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    const group = activeGroup(state);
    if (!group) throw new Error('group');

    const blocked = planMove(state, db, 'n', Rng.fromState(state.rngState), { encounters: false });
    expect(blocked.blocked).toBe(true);
    expect(blocked.exit).toBeNull();

    const moved = planMove(state, db, 'e', Rng.fromState(state.rngState), { encounters: false });
    expect(moved.moved).toBe(true);
    expect(activeGroup(moved.state)?.x).toBe(group.x + 1);
    expect(activeGroup(moved.state)?.y).toBe(group.y);
    expect('encounter_steps' in moved.state.counters).toBe(false);
  });
});
