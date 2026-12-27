import { describe, expect, it } from 'vitest';
import { cassetteHeardFlag } from '../../src/core/constants';
import { createNewGame } from '../../src/systems/GameFactory';
import { journalCassettesEnabled, journalModel } from '../../src/ui/views';
import { content } from '../helpers';

describe('journal cassette tab model (#113)', () => {
  it('keeps the cassette tab as a stub in prototype content', async () => {
    const db = await content();
    expect(journalCassettesEnabled(db.manifest.mode)).toBe(false);
  });

  it('lists found cassettes from the story bag before they are heard', async () => {
    const db = await content();
    const notes = [
      {
        id: 'cassette_01',
        kind: 'cassette' as const,
        titleKey: 'note.cassette_01.title',
        bodyKey: 'note.cassette_01.body',
        truth: 1 as const,
        flagOnHeard: 'cassette_01_heard',
      },
    ];
    const i18n = {
      ...db.i18n,
      note: {
        ...(typeof db.i18n.note === 'object' && db.i18n.note ? db.i18n.note : {}),
        cassette_01: { title: 'Кассета 1', body: 'Расшифровка' },
      },
    };
    const base = createNewGame(db, 1);
    const state = { ...base, storyBag: ['cassette_01'] };
    const model = journalModel(state, { notes }, i18n);
    expect(model.cassettes.map((entry) => entry.id)).toEqual(['cassette_01']);
    expect(model.cassettes[0]?.heard).toBe(false);
    expect(model.notes).toEqual([]);
  });

  it('marks a cassette heard after notesFound and the heard flag', async () => {
    const db = await content();
    const notes = [
      {
        id: 'cassette_01',
        kind: 'cassette' as const,
        titleKey: 'note.cassette_01.title',
        bodyKey: 'note.cassette_01.body',
        truth: 1 as const,
        flagOnHeard: 'cassette_01_heard',
      },
    ];
    const i18n = {
      ...db.i18n,
      note: {
        ...(typeof db.i18n.note === 'object' && db.i18n.note ? db.i18n.note : {}),
        cassette_01: { title: 'Кассета 1', body: 'Расшифровка' },
      },
    };
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      storyBag: ['cassette_01'],
      notesFound: ['cassette_01'],
      flags: { ...base.flags, [cassetteHeardFlag('cassette_01')]: true },
    };
    const model = journalModel(state, { notes }, i18n);
    expect(model.cassettes[0]?.heard).toBe(true);
    expect(model.totalFound).toBe(1);
  });
});
