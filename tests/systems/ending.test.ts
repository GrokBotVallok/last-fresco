import { describe, expect, it } from 'vitest';
import { materializeTestSave, resolveEnding } from '../../src/systems/EndingSystem';
import { content } from '../helpers';

describe('endings', () => {
  it('resolves every shipped test save to its ending', async () => {
    const db = await content();
    expect(db.testSaves.map((spec) => spec.endingId).sort()).toEqual([
      'ending_five',
      'ending_none',
      'ending_one',
      'ending_some',
    ]);
    for (const spec of db.testSaves) {
      const state = materializeTestSave(db, spec);
      expect(resolveEnding(db.endings, state).id).toBe(spec.endingId);
    }
  });
});
