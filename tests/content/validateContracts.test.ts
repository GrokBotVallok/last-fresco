import { describe, expect, it } from 'vitest';
import { validateContent } from '../../src/systems/ContentValidate';
import { clonePrototype } from './prototypeFixture';

describe('ContentValidate v2 contracts', () => {
  it('treats an event used only through runEvent as used', () => {
    const clone = clonePrototype();
    const beam = clone.events.find((entry) => entry.id === 'ev_z2_beam');
    if (!beam) throw new Error('ev_z2_beam');
    beam.then.push({ runEvent: { event: 'ev_via_run' } });
    clone.events.push({
      id: 'ev_via_run',
      trigger: 'interact',
      then: [{ say: { speaker: 'narrator', text: 'ev.text' } }],
    });
    expect(validateContent(clone, { fileExists: () => true })).toEqual([]);
  });

  it('allows exits/doors to sit in wall tiles', () => {
    const clone = clonePrototype();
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

  it('requires the party.no_second UI text', () => {
    const clone = clonePrototype();
    const party = clone.i18n.party as Record<string, unknown>;
    delete party.no_second;
    const errors = validateContent(clone, { fileExists: () => true });
    expect(errors).toContain('missing text party.no_second');
  });

  it('validates nested else actions and new action/condition references', () => {
    const clone = clonePrototype();
    const beam = clone.events.find((entry) => entry.id === 'ev_z2_beam');
    if (!beam) throw new Error('ev_z2_beam');
    beam.else = beam.else ?? [];
    beam.else.push({
      if: {
        if: [{ hasItem: { item: 'missing_cond', scope: 'group' } }],
        then: [{ removeItem: { item: 'missing_remove', from: 'bag' } }],
      },
    });
    beam.then.push(
      { runEvent: { event: 'missing_event' } },
      { pickupFloor: { item: 'missing_pick', x: 1, y: 1 } },
      { removeItem: { item: 'missing_rm2', from: 'floor' } },
      { teleport: { room: 'z1_vestibule', spawn: 'entry', groups: 'all', otherSpawn: 'missing_spawn' } },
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

  it('accepts reserved full-version item ids in conditions without adding them to content', () => {
    const clone = clonePrototype();
    const beam = clone.events.find((entry) => entry.id === 'ev_z2_beam');
    if (!beam) throw new Error('ev_z2_beam');
    beam.then.push({
      if: {
        if: [{ hasItem: { item: 'crowbar', scope: 'any' } }],
        then: [{ say: { speaker: 'narrator', text: 'game.title' } }],
      },
    });
    expect(clone.items.some((item) => item.id === 'crowbar')).toBe(false);
    expect(validateContent(clone, { fileExists: () => true })).toEqual([]);
  });

  it('validates v3 cassette conditions/actions and truth/finalChoice conditions in full mode', () => {
    const clone = clonePrototype();
    clone.i18n.cassette_01_title = 'Кассета';
    clone.i18n.cassette_01_body = 'Расшифровка';
    clone.notes.push({
      id: 'cassette_01',
      kind: 'cassette',
      titleKey: 'cassette_01_title',
      bodyKey: 'cassette_01_body',
      audioKey: 'audio/sfx_cassette_play',
      flagOnHeard: 'cassette_01_heard',
      truth: 1,
    });
    const beam = clone.events.find((entry) => entry.id === 'ev_z2_beam');
    if (!beam) throw new Error('ev_z2_beam');
    beam.then.push(
      { playCassette: 'cassette_01' },
      {
        if: {
          if: [
            { cassetteHeard: 'cassette_01' },
            { truthAtLeast: 5 },
            { finalChoice: 'finish' },
            { anyOf: [{ truthAtLeast: 4 }, { not: { finalChoice: 'leave' } }] },
          ],
          then: [{ setFinalChoice: { choice: 'finish' } }, { repaint: { layer: 'repaint_tower', state: 'layer_shift' } }],
        },
      },
    );
    expect(validateContent(clone, { fileExists: () => true, mode: 'full' })).toEqual([]);

    beam.then.push(
      {
        if: {
          if: [{ cassetteHeard: 'missing_cassette' }],
          then: [{ playCassette: 'missing_cassette' }],
        },
      },
    );
    // A note with kind: 'note' is not a valid cassette reference either.
    beam.then.push({
      if: {
        if: [{ cassetteHeard: 'note_01' }],
        then: [{ playCassette: 'note_01' }],
      },
    });
    // A flagOnHeard override must match the `cassetteHeardFlag(id)` convention.
    const cassette = clone.notes.find((entry) => entry.id === 'cassette_01');
    if (!cassette) throw new Error('cassette_01');
    cassette.flagOnHeard = 'other_flag';
    const errors = validateContent(clone, { fileExists: () => true, mode: 'full' });
    expect(errors).toContain('event ev_z2_beam condition cassette missing_cassette');
    expect(errors).toContain('cassette missing_cassette');
    expect(errors).toContain('event ev_z2_beam condition cassette note_01');
    expect(errors).toContain('cassette note_01');
    expect(errors).toContain('cassette cassette_01 flagOnHeard other_flag');
  });
});
