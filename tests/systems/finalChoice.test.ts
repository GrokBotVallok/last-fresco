import { describe, expect, it } from 'vitest';
import { TRUTH_COUNT_COUNTER, TRUTH_COUNT_THRESHOLD } from '../../src/core/finalConfig';
import { BOSS_SEVERSKY_DEAD_FLAG } from '../../src/core/finalConfig';
import type { GameState } from '../../src/core/schemas';
import { conditionOk } from '../../src/systems/Conditions';
import {
  CANONICAL_ENDING_RULES,
  ENDING_3_ID,
  ENDING_5_ID,
  resolveEnding,
} from '../../src/systems/EndingSystem';
import {
  applyFinalChoice,
  availableFinalChoices,
  isFinalChoiceAvailable,
  isValidFinalChoice,
} from '../../src/systems/FinalChoiceSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

async function readyState(truth: number, bossDead = true): Promise<GameState> {
  const db = await content();
  const base = createNewGame(db, 21);
  return {
    ...base,
    counters: { ...base.counters, [TRUTH_COUNT_COUNTER]: truth },
    flags: { ...base.flags, [BOSS_SEVERSKY_DEAD_FLAG]: bossDead },
  };
}

describe('FinalChoiceSystem', () => {
  it('unlocks finish/leave at truth_count >= 5 after the final boss and not at 4', async () => {
    const atThreshold = await readyState(TRUTH_COUNT_THRESHOLD);
    const below = await readyState(TRUTH_COUNT_THRESHOLD - 1);
    expect(isFinalChoiceAvailable(atThreshold)).toBe(true);
    expect(availableFinalChoices(atThreshold)).toEqual(['finish', 'leave']);
    expect(isFinalChoiceAvailable(below)).toBe(false);
    expect(availableFinalChoices(below)).toEqual([]);
  });

  it('keeps the choice locked until boss_seversky is dead', async () => {
    const beforeBoss = await readyState(TRUTH_COUNT_THRESHOLD, false);
    expect(isFinalChoiceAvailable(beforeBoss)).toBe(false);
  });

  it('accepts only finish and leave', () => {
    expect(isValidFinalChoice('finish')).toBe(true);
    expect(isValidFinalChoice('leave')).toBe(true);
    expect(isValidFinalChoice('stay')).toBe(false);
    expect(isValidFinalChoice(null)).toBe(false);
  });

  it('writes a valid choice and is idempotent on repeat', async () => {
    const state = await readyState(TRUTH_COUNT_THRESHOLD);
    const first = applyFinalChoice(state, 'finish');
    expect(first.finalChoice).toBe('finish');
    const again = applyFinalChoice(first, 'finish');
    expect(again.finalChoice).toBe('finish');
    const blocked = applyFinalChoice(first, 'leave');
    expect(blocked.finalChoice).toBe('finish');
  });

  it('does not write a choice when the threshold is not met', async () => {
    const state = await readyState(TRUTH_COUNT_THRESHOLD - 1);
    expect(applyFinalChoice(state, 'leave').finalChoice).toBeNull();
  });

  it('feeds Conditions and EndingSystem in ending_0 → finale → matrix order', async () => {
    const endings = CANONICAL_ENDING_RULES.map((rule) => ({
      id: rule.id,
      titleKey: 't',
      bodyKeys: ['b'],
      when: { ...rule.when },
    }));
    const chosen = applyFinalChoice(await readyState(TRUTH_COUNT_THRESHOLD), 'finish');
    expect(conditionOk(chosen, { finalChoice: 'finish' })).toBe(true);
    expect(conditionOk(chosen, { truthAtLeast: TRUTH_COUNT_THRESHOLD })).toBe(true);
    expect(resolveEnding(endings, chosen).id).toBe(ENDING_5_ID);

    const left = applyFinalChoice(await readyState(TRUTH_COUNT_THRESHOLD), 'leave');
    expect(resolveEnding(endings, left).id).toBe(ENDING_3_ID);
  });
});
