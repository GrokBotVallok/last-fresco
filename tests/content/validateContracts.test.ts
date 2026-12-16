import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { validateContent } from '../../src/systems/ContentValidate';
import { shippedContent } from '../helpers';

function cloneContent(db: ContentDB): ContentDB {
  return JSON.parse(JSON.stringify(db)) as ContentDB;
}

describe('ContentValidate v2 contracts', () => {
  it('treats an event used only through runEvent as used', async () => {
    const db = await shippedContent();
    const clone = cloneContent(db);
    const intro = clone.events.find((entry) => entry.id === 'ev_intro_porch');
    if (!intro) throw new Error('ev_intro_porch');
    intro.then.push(
      { runEvent: { event: 'ev_via_run' } },
      { say: { speaker: 'narrator', text: 'ev.intro_porch.rain' } },
    );
    clone.events.push({
      id: 'ev_via_run',
      trigger: 'interact',
      then: [{ say: { speaker: 'narrator', text: 'ev.intro_porch.rain' } }],
    });
    expect(validateContent(clone, { fileExists: () => true })).toEqual([]);
  });

  it('allows exits/doors to sit in wall tiles', async () => {
    const db = await shippedContent();
    const clone = cloneContent(db);
    const runtime = clone.runtime.find((room) => room.id === 'z1_porch');
    const porch = clone.rooms.find((room) => room.id === 'z1_porch');
    if (!runtime || !porch) throw new Error('z1_porch');
    runtime.objects.push({ name: 'door_wall', type: 'interact', x: 0, y: 1, trigger: 'interact', repeat: false });
    porch.exits.push({ object: 'door_wall', to: 'z1_porch', spawn: 'party_a' });
    const row = runtime.blocked[1];
    if (!row) throw new Error('row');
    row[0] = true;
    expect(validateContent(clone, { fileExists: () => true })).toEqual([]);
  });

  it('requires the party.no_second UI text', async () => {
    const db = await shippedContent();
    const clone = cloneContent(db);
    const party = clone.i18n.party as Record<string, unknown>;
    delete party.no_second;
    const errors = validateContent(clone, { fileExists: () => true });
    expect(errors).toContain('missing text party.no_second');
  });

  it('validates nested else actions and new action/condition references', async () => {
    const db = await shippedContent();
    const clone = cloneContent(db);
    const intro = clone.events.find((entry) => entry.id === 'ev_intro_porch');
    if (!intro) throw new Error('ev_intro_porch');
    intro.else = intro.else ?? [];
    intro.else.push({
      if: {
        if: [{ hasItem: { item: 'missing_cond', scope: 'group' } }],
        then: [{ removeItem: { item: 'missing_remove', from: 'bag' } }],
      },
    });
    intro.then.push(
      { runEvent: { event: 'missing_event' } },
      { pickupFloor: { item: 'missing_pick', x: 1, y: 1 } },
      { removeItem: { item: 'missing_rm2', from: 'floor' } },
      { teleport: { room: 'z1_porch', spawn: 'party_a', groups: 'all', otherSpawn: 'missing_spawn' } },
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
