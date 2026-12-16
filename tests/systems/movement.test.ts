import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import type { Dir, GameState } from '../../src/core/schemas';
import { activeGroup } from '../../src/core/state';
import { setFlag } from '../../src/systems/FlagSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { findInteract, planMove } from '../../src/systems/MovementSystem';
import { content, face, interactExit, walkTo } from '../helpers';

function place(state: GameState, x: number, y: number, dir: Dir): GameState {
  const group = activeGroup(state);
  if (!group) throw new Error('group');
  return {
    ...state,
    groups: state.groups.map((entry) => (entry.id === group.id ? { ...entry, x, y, dir } : entry)),
  };
}

function clone(db: ContentDB): ContentDB {
  return JSON.parse(JSON.stringify(db)) as ContentDB;
}

describe('MovementSystem', () => {
  it('never transitions on step over an exit tile; interaction with the door does', async () => {
    const db = await content();
    let state = createNewGame(db, 5);
    state = face(walkTo(state, db, 22, 10), 'e');
    expect(findInteract(state, db)).toEqual({ exit: { to: 'corridor', spawn: 'from_hall' } });
    expect(findInteract(face(state, 'w'), db)).toBeNull();

    const plan = planMove(state, db, 'e', Rng.fromState(state.rngState), { encounters: false });
    expect(plan).toMatchObject({ moved: true, blocked: false, exit: null, picked: [] });
    expect(activeGroup(plan.state)).toMatchObject({ roomId: 'hall', x: 23, y: 10 });
    expect(findInteract(plan.state, db)).toEqual({ exit: { to: 'corridor', spawn: 'from_hall' } });

    const next = interactExit(plan.state, db);
    expect(activeGroup(next)).toMatchObject({ roomId: 'corridor', x: 2, y: 8 });
    expect(next.roomsVisited).toContain('corridor');
  });

  it('never picks up floor items on step', async () => {
    const db = await content();
    const base = createNewGame(db, 5);
    const group = activeGroup(base);
    if (!group) throw new Error('group');
    const nx = group.x + 1;
    const ny = group.y;
    const state = {
      ...base,
      floorItems: { [group.roomId]: [{ itemId: 'medkit', x: nx, y: ny }] },
    };
    const plan = planMove(face(state, 'e'), db, 'e', Rng.fromState(state.rngState), { encounters: false });
    expect(plan.moved).toBe(true);
    expect(plan.exit).toBeNull();
    expect(plan.picked).toEqual([]);
    expect(plan.full).toBe(false);
    expect(plan.state.floorItems[group.roomId]).toEqual(state.floorItems[group.roomId]);
    expect(plan.state.storyBag).toEqual([]);
  });

  it('interaction prioritises floor items on the current tile over front objects and doors', async () => {
    const db = await content();
    const base = createNewGame(db, 5);
    const atDoor = place(base, 22, 10, 'e');
    expect(findInteract(atDoor, db)).toEqual({ exit: { to: 'corridor', spawn: 'from_hall' } });

    const currentLoot = {
      ...atDoor,
      floorItems: { hall: [{ itemId: 'medkit', x: 22, y: 10 }] },
    };
    expect(findInteract(currentLoot, db)).toEqual({ floor: { x: 22, y: 10 } });

    const frontLoot = {
      ...atDoor,
      floorItems: { hall: [{ itemId: 'medkit', x: 23, y: 10 }] },
    };
    expect(findInteract(frontLoot, db)).toEqual({ exit: { to: 'corridor', spawn: 'from_hall' } });

    const atGlass = place(base, 4, 10, 'e');
    expect(findInteract(atGlass, db)).toEqual({ eventId: 'ev_glass' });
    const glassLoot = {
      ...atGlass,
      floorItems: { hall: [{ itemId: 'medkit', x: 4, y: 10 }] },
    };
    expect(findInteract(glassLoot, db)).toEqual({ floor: { x: 4, y: 10 } });
  });

  it('uses the door interactable while locked, then the exit after its flag is set', async () => {
    const db = await content();
    const base = createNewGame(db, 5);
    const before = face(walkTo(base, db, 12, 1), 'n');
    const blocked = planMove(before, db, 'n', Rng.fromState(before.rngState), { encounters: false });
    expect(blocked.moved).toBe(false);
    expect(blocked.blocked).toBe(true);
    expect(blocked.exit).toBeNull();
    expect(findInteract(before, db)).toEqual({ eventId: 'ev_burnt_door' });

    const open = setFlag(before, 'hall_door_open', true);
    const step = planMove(open, db, 'n', Rng.fromState(open.rngState), { encounters: false });
    expect(step.moved).toBe(true);
    expect(step.exit).toBeNull();
    expect(activeGroup(step.state)?.roomId).toBe('hall');
    expect(findInteract(open, db)).toEqual({ exit: { to: 'gallery', spawn: 'from_hall' } });
    expect(findInteract(step.state, db)).toEqual({ exit: { to: 'gallery', spawn: 'from_hall' } });
    expect(activeGroup(interactExit(step.state, db))?.roomId).toBe('gallery');
  });

  it('returns locked for an unmet exit without an interactable, and picks the first map object on a tile', async () => {
    const db = await content();
    const base = createNewGame(db, 5);

    const lockedDb = clone(db);
    const lockedHall = lockedDb.rooms.find((room) => room.id === 'hall');
    if (!lockedHall) throw new Error('hall');
    lockedHall.exits.push({
      object: 'party_b',
      to: 'corridor',
      spawn: 'from_hall',
      requires: { flag: 'locked_probe' },
    });
    const atPartyB = place(base, 14, 7, 's');
    expect(findInteract(atPartyB, lockedDb)).toEqual({ locked: true });
    const unlocked = { ...atPartyB, flags: { ...atPartyB.flags, locked_probe: true } };
    expect(findInteract(unlocked, lockedDb)).toEqual({ exit: { to: 'corridor', spawn: 'from_hall' } });

    const orderedDb = clone(db);
    const runtime = orderedDb.runtime.find((room) => room.id === 'hall');
    const orderedHall = orderedDb.rooms.find((room) => room.id === 'hall');
    if (!runtime || !orderedHall) throw new Error('hall');
    runtime.objects.push(
      { name: 'probe_a', type: 'interact', x: 11, y: 9, trigger: 'interact', repeat: false },
      { name: 'probe_b', type: 'interact', x: 11, y: 9, trigger: 'interact', repeat: false },
      { name: 'probe_cur', type: 'interact', x: 11, y: 8, trigger: 'interact', repeat: false },
    );
    orderedHall.interactables.push(
      { object: 'probe_a', event: 'ev_probe_a' },
      { object: 'probe_b', event: 'ev_probe_b' },
      { object: 'probe_cur', event: 'ev_probe_cur' },
    );
    expect(findInteract(place(base, 11, 8, 's'), orderedDb)).toEqual({ eventId: 'ev_probe_a' });
    expect(findInteract(place(base, 11, 8, 'n'), orderedDb)).toEqual({ eventId: 'ev_probe_cur' });

    const probeA = runtime.objects.find((obj) => obj.name === 'probe_a');
    if (!probeA) throw new Error('probe_a');
    runtime.objects = [...runtime.objects.filter((obj) => obj.name !== 'probe_a'), probeA];
    expect(findInteract(place(base, 11, 8, 's'), orderedDb)).toEqual({ eventId: 'ev_probe_b' });
  });
});
