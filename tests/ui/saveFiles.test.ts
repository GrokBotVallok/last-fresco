import { describe, expect, it } from 'vitest';
import { createNewGame } from '../../src/systems/GameFactory';
import type { SaveBlob } from '../../src/systems/SaveSystem';
import { formatSavedAt, saveDownloadName, slotSummary } from '../../src/ui/saveFiles';
import { content } from '../helpers';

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

  it('summarises a slot with date/time and stored label', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    const savedAt = new Date(2026, 0, 2, 9, 5).toISOString();
    const blob: SaveBlob = { savedAt, label: 'Вестибюль · 2 живых · 3 мин', state };
    expect(slotSummary(blob)).toBe('02.01.2026 09:05 · Вестибюль · 2 живых · 3 мин');
    expect(slotSummary({ ...blob, label: '' })).toBe('02.01.2026 09:05');
  });
});
