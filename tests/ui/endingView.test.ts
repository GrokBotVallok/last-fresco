import { describe, expect, it } from 'vitest';
import { TRUTH_COUNT_COUNTER } from '../../src/core/finalConfig';
import { createNewGame } from '../../src/systems/GameFactory';
import { killHero } from '../../src/systems/PartySystem';
import { endingViewModel, finalChoiceViewModel } from '../../src/ui/endingView';
import { content } from '../helpers';

async function withAlive(count: number) {
  const db = await content();
  let state = createNewGame(db, 1);
  const ids = db.heroes.map((hero) => hero.id);
  for (const id of ids.slice(count)) state = killHero(state, id);
  return { db, state };
}

describe('ending view model (#114)', () => {
  it('renders ending_0 with the game-over keys', async () => {
    const { db, state } = await withAlive(0);
    const view = endingViewModel(state, db.endings);
    const ending0 = db.endings.find((entry) => entry.id === 'ending_0');
    expect(view.endingId).toBe('ending_0');
    expect(view.titleKey).toBe(ending0?.titleKey);
    expect(view.bodyKeys).toEqual(ending0?.bodyKeys);
    expect(view.extraKeys).toEqual([]);
  });

  it('selects the three ending_3 text branches without changing the id', async () => {
    const { db } = await withAlive(3);
    let finished = (await withAlive(3)).state;
    finished = {
      ...finished,
      counters: { ...finished.counters, [TRUTH_COUNT_COUNTER]: 5 },
      finalChoice: 'finish',
    };
    const finishedView = endingViewModel(finished, [
      ...db.endings,
      { id: 'ending_3', titleKey: 'ending.e3.title', bodyKeys: ['ending.e3.p1', 'ending.e3.p2'], when: { min: 3, max: 5 } },
    ]);
    expect(finishedView.endingId).toBe('ending_3');
    expect(finishedView.extraKeys).toContain('ending.e3.finished');

    let left = (await withAlive(4)).state;
    left = { ...left, counters: { ...left.counters, [TRUTH_COUNT_COUNTER]: 5 }, finalChoice: 'leave' };
    const leftView = endingViewModel(left, [
      { id: 'ending_3', titleKey: 'ending.e3.title', bodyKeys: ['ending.e3.p1'], when: { min: 3, max: 5 } },
    ]);
    expect(leftView.extraKeys).toContain('ending.e3.left_fallen');

    let unfinished = (await withAlive(5)).state;
    unfinished = { ...unfinished, counters: { ...unfinished.counters, [TRUTH_COUNT_COUNTER]: 2 } };
    const unfinishedView = endingViewModel(unfinished, [
      { id: 'ending_3', titleKey: 'ending.e3.title', bodyKeys: ['ending.e3.p1'], when: { min: 3, max: 5 } },
    ]);
    expect(unfinishedView.extraKeys).toContain('ending.e3.unfinished');
  });

  it('adds the finish-face phrase for ending_1 and ending_2', async () => {
    let one = (await withAlive(1)).state;
    one = { ...one, finalChoice: 'finish' };
    const view1 = endingViewModel(one, [
      { id: 'ending_1', titleKey: 'ending.e1.title', bodyKeys: ['ending.e1.p1'], when: { survivors: 1 } },
    ]);
    expect(view1.extraKeys).toContain('ending.e1.finish');

    let two = (await withAlive(2)).state;
    two = { ...two, finalChoice: 'finish' };
    const view2 = endingViewModel(two, [
      { id: 'ending_2', titleKey: 'ending.e2.title', bodyKeys: ['ending.e2.p1'], when: { survivors: 2 } },
    ]);
    expect(view2.extraKeys).toContain('ending.e2.finish');
  });

  it('offers finish/leave only when the final choice is available and still unset', async () => {
    const { state } = await withAlive(5);
    const locked = finalChoiceViewModel(state);
    expect(locked.required).toBe(false);
    expect(locked.options).toEqual([]);

    const ready = {
      ...state,
      flags: { ...state.flags, boss_seversky_dead: true },
      counters: { ...state.counters, [TRUTH_COUNT_COUNTER]: 5 },
      finalChoice: null,
    };
    const open = finalChoiceViewModel(ready);
    expect(open.required).toBe(true);
    expect(open.options.map((entry) => entry.id)).toEqual(['finish', 'leave']);
    expect(open.cancelCloses).toBe(false);
  });
});
