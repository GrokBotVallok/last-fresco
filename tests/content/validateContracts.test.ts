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
});
