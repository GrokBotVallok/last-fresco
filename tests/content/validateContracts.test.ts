import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import type { I18nTree } from '../../src/core/schemas';
import { validateContent } from '../../src/systems/ContentValidate';
import { fixtureContent } from '../fixtures';

const realI18n = JSON.parse(readFileSync(path.resolve('public/i18n/ru.json'), 'utf8')) as I18nTree;

/** Unit-test fixture (not shipped content) paired with the real RU dictionary. */
function baseContent(): ContentDB {
  const db = JSON.parse(JSON.stringify(fixtureContent())) as ContentDB;
  return { ...db, i18n: JSON.parse(JSON.stringify(realI18n)) as I18nTree };
}

describe('ContentValidate v2 contracts', () => {
  it('treats an event used only through runEvent as used', () => {
    const db = baseContent();
    const porch = db.rooms.find((room) => room.id === 'z1_porch');
    if (!porch) throw new Error('z1_porch');
    porch.onEnter = 'ev_root';
    db.events.push(
      {
        id: 'ev_root',
        trigger: 'enter',
        then: [{ runEvent: { event: 'ev_via_run' } }],
      },
      {
        id: 'ev_via_run',
        trigger: 'interact',
        then: [{ say: { speaker: 'narrator', text: 'game.title' } }],
      },
    );
    expect(validateContent(db, { fileExists: () => true })).toEqual([]);
  });

  it('allows exits/doors to sit in wall tiles', () => {
    const db = baseContent();
    const runtime = db.runtime.find((room) => room.id === 'z1_porch');
    const porch = db.rooms.find((room) => room.id === 'z1_porch');
    if (!runtime || !porch) throw new Error('z1_porch');
    runtime.objects.push({ name: 'door_wall', type: 'interact', x: 0, y: 1, trigger: 'interact', repeat: false });
    porch.exits.push({ object: 'door_wall', to: 'z1_porch', spawn: 'party_a' });
    const row = runtime.blocked[1];
    if (!row) throw new Error('row');
    row[0] = true;
    expect(validateContent(db, { fileExists: () => true })).toEqual([]);
  });

  it('requires the party.no_second UI text', () => {
    const db = baseContent();
    const party = db.i18n.party as Record<string, unknown>;
    delete party.no_second;
    const errors = validateContent(db, { fileExists: () => true });
    expect(errors).toContain('missing text party.no_second');
  });

  it('validates nested else actions and new action/condition references', () => {
    const db = baseContent();
    const porch = db.rooms.find((room) => room.id === 'z1_porch');
    if (!porch) throw new Error('z1_porch');
    porch.onEnter = 'ev_root';
    db.events.push({
      id: 'ev_root',
      trigger: 'enter',
      then: [
        { say: { speaker: 'narrator', text: 'game.title' } },
        { runEvent: { event: 'missing_event' } },
        { pickupFloor: { item: 'missing_pick', x: 1, y: 1 } },
        { removeItem: { item: 'missing_rm2', from: 'floor' } },
        { teleport: { room: 'z1_porch', spawn: 'party_a', groups: 'all', otherSpawn: 'missing_spawn' } },
        { giveItem: { item: 'missing_give', to: 'floor', room: 'missing_room' } },
      ],
      else: [
        {
          if: {
            if: [{ hasItem: { item: 'missing_cond', scope: 'group' } }],
            then: [{ removeItem: { item: 'missing_remove', from: 'bag' } }],
          },
        },
      ],
    });
    const errors = validateContent(db, { fileExists: () => true });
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

  it('accepts reserved full-version item ids in conditions without adding them to content', () => {
    const db = baseContent();
    const porch = db.rooms.find((room) => room.id === 'z1_porch');
    if (!porch) throw new Error('z1_porch');
    porch.onEnter = 'ev_root';
    db.events.push({
      id: 'ev_root',
      trigger: 'enter',
      then: [
        {
          if: {
            if: [{ hasItem: { item: 'crowbar', scope: 'any' } }],
            then: [{ say: { speaker: 'narrator', text: 'game.title' } }],
          },
        },
      ],
    });
    expect(db.items.some((item) => item.id === 'crowbar')).toBe(false);
    expect(validateContent(db, { fileExists: () => true })).toEqual([]);
  });
});
