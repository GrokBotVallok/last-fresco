import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import { activeGroup } from '../../src/core/state';
import { setFlag } from '../../src/systems/FlagSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { planMove } from '../../src/systems/MovementSystem';
import { content, walkTo } from '../helpers';

describe('MovementSystem', () => {
  it('walks the east door into the corridor and blocks the burnt door until the flag', async () => {
    const db = await content();
    let state = createNewGame(db, 5);
    state = walkTo(state, db, 23, 10);
    expect(activeGroup(state)?.roomId).toBe('corridor');
    expect(activeGroup(state)?.x).toBe(2);
    expect(activeGroup(state)?.y).toBe(8);
    expect('encounter_steps' in state.counters).toBe(false);

    state = createNewGame(db, 5);
    const front = walkTo(state, db, 12, 1);
    const blocked = planMove(front, db, 'n', Rng.fromState(front.rngState), { encounters: false });
    expect(blocked.blocked).toBe(true);
    expect(blocked.exit).toBeNull();

    const open = setFlag(front, 'hall_door_open', true);
    const through = planMove(open, db, 'n', Rng.fromState(open.rngState), { encounters: false });
    expect(through.exit?.to).toBe('gallery');
  });
});
