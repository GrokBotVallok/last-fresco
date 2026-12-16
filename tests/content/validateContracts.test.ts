import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { validateContent } from '../../src/systems/ContentValidate';
import { content } from '../helpers';

function cloneContent(db: ContentDB): ContentDB {
  return JSON.parse(JSON.stringify(db)) as ContentDB;
}

describe('ContentValidate v2 contracts', () => {
  it('treats an event used only through runEvent as used', async () => {
    const db = await content();
    const clone = cloneContent(db);
    const glass = clone.events.find((entry) => entry.id === 'ev_glass');
    if (!glass) throw new Error('ev_glass');
    glass.then.push({ runEvent: { event: 'ev_via_run' } });
    clone.events.push({
      id: 'ev_via_run',
      trigger: 'interact',
      then: [{ say: { speaker: 'narrator', text: 'intro.1' } }],
    });
    expect(validateContent(clone, { fileExists: () => true })).toEqual([]);
  });

  it('allows exits/doors to sit in wall tiles', async () => {
    const db = await content();
    const clone = cloneContent(db);
    const runtime = clone.runtime.find((room) => room.id === 'hall');
    const hall = clone.rooms.find((room) => room.id === 'hall');
    if (!runtime || !hall) throw new Error('hall');
    const door = runtime.objects.find((obj) => obj.name === 'door_e');
    if (!door) throw new Error('door_e');
    const row = runtime.blocked[door.y];
    if (!row) throw new Error('row');
    row[door.x] = true;
    expect(validateContent(clone, { fileExists: () => true })).toEqual([]);
  });

  it('requires the party.no_second UI text', async () => {
    const db = await content();
    const clone = cloneContent(db);
    const party = clone.i18n.party as Record<string, unknown>;
    delete party.no_second;
    const errors = validateContent(clone, { fileExists: () => true });
    expect(errors).toContain('missing text party.no_second');
  });

  it('validates nested else actions and new action/condition references', async () => {
    const db = await content();
    const clone = cloneContent(db);
    const glass = clone.events.find((entry) => entry.id === 'ev_glass');
    if (!glass) throw new Error('ev_glass');
    glass.else = glass.else ?? [];
    glass.else.push({
      if: {
        if: [{ hasItem: { item: 'missing_cond', scope: 'group' } }],
        then: [{ removeItem: { item: 'missing_remove', from: 'bag' } }],
      },
    });
    glass.then.push(
      { runEvent: { event: 'missing_event' } },
      { pickupFloor: { item: 'missing_pick', x: 1, y: 1 } },
      { removeItem: { item: 'missing_rm2', from: 'floor' } },
      { teleport: { room: 'hall', spawn: 'party', groups: 'all', otherSpawn: 'missing_spawn' } },
      { giveItem: { item: 'missing_give', to: 'floor', room: 'missing_room' } },
    );
    const errors = validateContent(clone, { fileExists: () => true });
    for (const expected of [
      'condition item missing_cond',
      'remove item missing_remove',
      'runEvent missing_event',
      'pickup item missing_pick',
      'remove item missing_rm2',
      'teleport otherSpawn missing_spawn',
      'give missing_give',
      'give room missing_room',
    ]) {
      expect(errors.some((error) => error.includes(expected)), `${expected} in ${errors.join(' | ')}`).toBe(true);
    }
  });
});
