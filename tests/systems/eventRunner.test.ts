import { describe, expect, it } from 'vitest';
import { signatureOf } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import { EventSchema } from '../../src/core/schemas';
import { heroById } from '../../src/core/state';
import { eventById, runEvent, type EventIO } from '../../src/systems/EventRunner';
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
      id: 'ev_burnt_door',
      trigger: 'interact',
      if: [{ groupHasItem: 'lighter' }, { flagNot: 'hall_door_open' }],
      then: [
        { say: { speaker: '$active', text: 'door.burn' } },
        { qte: { id: 'falling_beam', keys: ['Space'], windowMs: 800, onFail: [{ damage: { target: 'randomMember', amount: 30 } }] } },
        { setFlag: 'hall_door_open' },
      ],
      else: [{ say: { speaker: '$active', text: 'door.locked_hint' } }],
    };
    expect(EventSchema.parse(example).id).toBe('ev_burnt_door');
  });

  it('opens the burnt door with the lighter and still opens it when the beam hits', async () => {
    const db = await content();
    const event = eventById(db, 'ev_burnt_door');
    const success = io(true);
    let state = createNewGame(db, 4);
    state = await runEvent(state, event, { groupId: 'group_a', content: db, rng: Rng.fromState(state.rngState), god: false, signatureOf: (id) => signatureOf(db, id) }, success);
    expect(state.flags.hall_door_open).toBe(true);
    expect(success.says).toContain('door.burn');

    const dropped = dropItem(createNewGame(db, 4), 'lev', 'lighter');
    if (!dropped.ok) throw new Error('drop');
    const floorIo = io(true);
    const fromFloor = await runEvent(
      dropped.state,
      event,
      { groupId: 'group_a', content: db, rng: Rng.fromState(dropped.state.rngState), god: false, signatureOf: (id) => signatureOf(db, id) },
      floorIo,
    );
    expect(fromFloor.flags.hall_door_open).toBeUndefined();
    expect(floorIo.says).toEqual(['door.locked_hint']);

    const fail = io(false);
    const before = createNewGame(db, 8);
    const hp = before.heroes.reduce((sum, hero) => sum + hero.hp, 0);
    const hurt = await runEvent(before, event, { groupId: 'group_a', content: db, rng: Rng.fromState(before.rngState), god: false, signatureOf: (id) => signatureOf(db, id) }, fail);
    expect(hurt.flags.hall_door_open).toBe(true);
    expect(hurt.heroes.reduce((sum, hero) => sum + hero.hp, 0)).toBe(hp - 30);
    expect(hurt.heroes.some((hero) => !hero.alive)).toBe(false);
  });

  it('refuses the door without a lighter', async () => {
    const db = await content();
    let state = createNewGame(db, 4);
    const dropped = dropItem(state, 'lev', 'lighter');
    if (!dropped.ok) throw new Error('drop');
    state = dropped.state;
    state = { ...state, floorItems: {} };
    const fake = io(true);
    state = await runEvent(
      state,
      eventById(db, 'ev_burnt_door'),
      { groupId: 'group_a', content: db, rng: Rng.fromState(state.rngState), god: false, signatureOf: (id) => signatureOf(db, id) },
      fake,
    );
    expect(state.flags.hall_door_open).toBeUndefined();
    expect(fake.says).toEqual(['door.locked_hint']);
    expect(heroById(state, 'lev').hp).toBe(64);
  });
});
