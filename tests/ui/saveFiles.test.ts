import { describe, expect, it } from 'vitest';
import { createNewGame } from '../../src/systems/GameFactory';
import type { SaveBlob } from '../../src/systems/SaveSystem';
import { activeLineupIds, formatSavedAt, saveDownloadName, slotSummary } from '../../src/ui/saveFiles';
import { content } from '../helpers';

const NAMES: Record<string, string> = { gleb: 'Глеб', lera: 'Лера', sonya: 'Соня', timur: 'Тимур', mark: 'Марк' };

describe('save file helpers', () => {
  it('formats the local save date/time for slot cards', () => {
    const iso = new Date(2026, 0, 2, 9, 5).toISOString();
    expect(formatSavedAt(iso)).toBe('02.01.2026 09:05');
    expect(formatSavedAt('')).toBe('');
    expect(formatSavedAt('not-a-date', 'fallback')).toBe('fallback');
    expect(formatSavedAt('not-a-date')).toBe('not-a-date');
  });

  it('builds the canonical export file name for slots and autosave', () => {
    const now = new Date(2026, 11, 16, 14, 7);
    expect(saveDownloadName(0, now)).toBe('lastfresco-save-slot1-20261216-1407.json');
    expect(saveDownloadName(2, now)).toBe('lastfresco-save-slot3-20261216-1407.json');
    expect(saveDownloadName('auto', now)).toBe('lastfresco-save-auto-20261216-1407.json');
  });

  it('summarises a slot with date/time, game time and active group composition (03 §4.1)', async () => {
    const db = await content();
    const state = { ...createNewGame(db, 1), playTimeSec: 125 };
    const savedAt = new Date(2026, 0, 2, 9, 5).toISOString();
    const blob: SaveBlob = { savedAt, label: 'Вестибюль · 2 живых · 3 мин', state };
    expect(slotSummary(blob, (id) => NAMES[id] ?? id)).toBe('02.01.2026 09:05 · 02:05 · Глеб, Лера, Соня');
    expect(slotSummary(blob)).toBe('02.01.2026 09:05 · 02:05 · gleb, lera, sonya');
    expect(slotSummary({ ...blob, label: '' }, (id) => NAMES[id] ?? id)).toBe(
      '02.01.2026 09:05 · 02:05 · Глеб, Лера, Соня',
    );
  });

  it('derives the lineup from the active group and skips dead heroes', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    expect(activeLineupIds(base)).toEqual(['gleb', 'lera', 'sonya']);
    const killed = {
      ...base,
      heroes: base.heroes.map((hero) => (hero.id === 'lera' ? { ...hero, alive: false } : hero)),
      groups: base.groups.map((group) =>
        group.id === 'group_a' ? { ...group, members: ['gleb', 'sonya'] } : group,
      ),
    };
    expect(activeLineupIds(killed)).toEqual(['gleb', 'sonya']);
    const switched = { ...base, activeGroupId: 'group_b' };
    expect(activeLineupIds(switched)).toEqual(['timur', 'mark']);
  });
});
