import { describe, expect, it } from 'vitest';
import { signatureOf } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import { EventSchema } from '../../src/core/schemas';
import { heroById } from '../../src/core/state';
import { runEvent, type EventIO } from '../../src/systems/EventRunner';
import { createNewGame } from '../../src/systems/GameFactory';
import { dropItem } from '../../src/systems/InventorySystem';
import { content } from '../helpers';

function io(qteOk: boolean): EventIO & { says: string[] } {
  const says: string[] = [];
  return {
    says,
    say: async (_speaker, text) => {
      says.push(text);
    },
    qte: async () => qteOk,
    openNote: async () => undefined,
    openFresco: async () => undefined,
    startBattle: async (_state) => ({ outcome: 'victory', state: _state }),
    autosave: async () => undefined,
    ending: async () => undefined,
    sync: () => undefined,
  };
}

describe('EventRunner', () => {
  it('parses the architect example', () => {
    const example = {
      id: 'ev_gate',
      trigger: 'interact',
      if: [{ groupHasItem: 'thermal_lamp' }, { flagNot: 'gate_open' }],
      then: [
        { say: { speaker: '$active', text: 'gate.try' } },
        { qte: { id: 'qte_gate', keys: ['Space'], windowMs: 800, onFail: [{ damage: { target: 'randomMember', amount: 20 } }] } },
        { setFlag: 'gate_open' },
      ],
      else: [{ say: { speaker: '$active', text: 'gate.locked' } }],
    };
    expect(EventSchema.parse(example).id).toBe('ev_gate');
  });

  it('opens the gate with the tool and still opens it when the qte fails', async () => {
    const db = await content();
    const event = EventSchema.parse({
      id: 'ev_gate',
      trigger: 'interact',
      if: [{ groupHasItem: 'thermal_lamp' }, { flagNot: 'gate_open' }],
      then: [
        { say: { speaker: '$active', text: 'gate.try' } },
        { qte: { id: 'qte_gate', keys: ['Space'], windowMs: 800, onFail: [{ damage: { target: 'randomMember', amount: 20 } }] } },
        { setFlag: 'gate_open' },
      ],
      else: [{ say: { speaker: '$active', text: 'gate.locked' } }],
    });
    const success = io(true);
    let state = createNewGame(db, 4);
    state = await runEvent(state, event, { groupId: 'group_a', content: db, rng: Rng.fromState(state.rngState), god: false, signatureOf: (id) => signatureOf(db, id) }, success);
    expect(state.flags.gate_open).toBe(true);
    expect(success.says).toContain('gate.try');

    const dropped = dropItem(createNewGame(db, 4), 'gleb', 'thermal_lamp');
    if (!dropped.ok) throw new Error('drop');
    const floorIo = io(true);
    const fromFloor = await runEvent(
      dropped.state,
      event,
      { groupId: 'group_a', content: db, rng: Rng.fromState(dropped.state.rngState), god: false, signatureOf: (id) => signatureOf(db, id) },
      floorIo,
    );
    expect(fromFloor.flags.gate_open).toBeUndefined();
    expect(floorIo.says).toEqual(['gate.locked']);

    const fail = io(false);
    const before = createNewGame(db, 8);
    const hp = before.heroes.reduce((sum, hero) => sum + hero.hp, 0);
    const hurt = await runEvent(before, event, { groupId: 'group_a', content: db, rng: Rng.fromState(before.rngState), god: false, signatureOf: (id) => signatureOf(db, id) }, fail);
    expect(hurt.flags.gate_open).toBe(true);
    expect(hurt.heroes.reduce((sum, hero) => sum + hero.hp, 0)).toBe(hp - 20);
    expect(hurt.heroes.some((hero) => !hero.alive)).toBe(false);
  });

  it('refuses the gate without the tool', async () => {
    const db = await content();
    const event = EventSchema.parse({
      id: 'ev_gate',
      trigger: 'interact',
      if: [{ groupHasItem: 'thermal_lamp' }, { flagNot: 'gate_open' }],
      then: [{ setFlag: 'gate_open' }],
      else: [{ say: { speaker: '$active', text: 'gate.locked' } }],
    });
    let state = createNewGame(db, 4);
    const dropped = dropItem(state, 'gleb', 'thermal_lamp');
    if (!dropped.ok) throw new Error('drop');
    state = dropped.state;
    state = { ...state, floorItems: {} };
    const fake = io(true);
    state = await runEvent(
      state,
      event,
      { groupId: 'group_a', content: db, rng: Rng.fromState(state.rngState), god: false, signatureOf: (id) => signatureOf(db, id) },
      fake,
    );
    expect(state.flags.gate_open).toBeUndefined();
    expect(fake.says).toEqual(['gate.locked']);
    expect(heroById(state, 'gleb').hp).toBe(44);
  });
});
