import { describe, expect, it } from 'vitest';
import type { EndingDef } from '../../src/core/schemas';
import { survivors } from '../../src/core/state';
import { materializeTestSave, resolveEnding } from '../../src/systems/EndingSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { content, shippedContent } from '../helpers';

describe('endings', () => {
  it('resolves exact, ranged and fallback endings', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    const endings: EndingDef[] = [
      { id: 'end_default', titleKey: 't', bodyKeys: ['b'], when: { survivors: 0 } },
      { id: 'end_range', titleKey: 't', bodyKeys: ['b'], when: { min: 2, max: 4 } },
      { id: 'end_exact', titleKey: 't', bodyKeys: ['b'], when: { survivors: state.heroes.length } },
    ];
    expect(resolveEnding(endings, state).id).toBe('end_exact');

    const reduced = {
      ...state,
      heroes: state.heroes.map((hero, index) => (index === 0 ? { ...hero, alive: false, hp: 0 } : hero)),
    };
    expect(survivors(reduced)).toBe(state.heroes.length - 1);
    expect(resolveEnding(endings, reduced).id).toBe('end_range');
    expect(resolveEnding([endings[0]!], state).id).toBe('end_default');
    expect(() => resolveEnding([], state)).toThrow('ending:missing');
  });

  it('materializes shipped test saves into their declared ending', async () => {
    const db = await shippedContent();
    for (const spec of db.testSaves) {
      const state = materializeTestSave(db, spec);
      expect(resolveEnding(db.endings, state).id).toBe(spec.endingId);
    }
  });
});
