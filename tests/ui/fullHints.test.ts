import { describe, expect, it } from 'vitest';
import { HINT_IDS } from '../../src/systems/PrototypeSpec';
import { createNewGame } from '../../src/systems/GameFactory';
import { FULL_HINT_IDS, catalogIds, pickHint, type HintContext } from '../../src/ui/tutorial';
import { content } from '../helpers';
import type { StorageLike } from '../../src/ui/settings';

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('full-version tutorial hints (#117)', () => {
  it('keeps the prototype catalog length and adds full-version hint ids', () => {
    expect(HINT_IDS).toHaveLength(38);
    expect(catalogIds()).toHaveLength(38);
    expect(FULL_HINT_IDS.length).toBeGreaterThan(0);
    expect(FULL_HINT_IDS).toEqual(expect.arrayContaining([
      'ui_tut_cassettes',
      'ui_tut_fog',
      'ui_tut_layers',
      'ui_tut_repaint',
      'ui_tut_rhythm',
      'ui_tut_final_choice',
    ]));
  });

  it('shows the cassette hint in the journal when a cassette is in the bag', async () => {
    const db = await content();
    const state = { ...createNewGame(db, 1), storyBag: ['cassette_01'] };
    const ctx: HintContext = {
      state,
      content: db,
      settings: { showHints: true },
      mode: 'journal',
      storage: memoryStorage(),
    };
    const pick = pickHint(ctx);
    expect(pick?.id).toBe('ui_tut_cassettes');
  });
});
