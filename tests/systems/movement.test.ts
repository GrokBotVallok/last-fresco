import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import type { Dir, GameState } from '../../src/core/schemas';
import { activeGroup } from '../../src/core/state';
import { setFlag } from '../../src/systems/FlagSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { findInteract, planMove } from '../../src/systems/MovementSystem';
import { content, face, interactExit } from '../helpers';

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

function withDoor(db: ContentDB, options: { requires?: string; interactable?: string } = {}): ContentDB {
  const next = clone(db);
  const porch = next.rooms.find((room) => room.id === 'z1_porch');
  const runtime = next.runtime.find((room) => room.id === 'z1_porch');
  if (!porch || !runtime) throw new Error('z1_porch');
  runtime.objects.push({ name: 'door', type: 'interact', x: 2, y: 1, trigger: 'interact', repeat: false });
  porch.exits.push({
    object: 'door',
    to: 'z1_vestibule',
    spawn: 'from_porch',
    ...(options.requires ? { requires: { flag: options.requires } } : {}),
  });
  if (options.interactable) {
    porch.interactables.push({ object: 'door', event: options.interactable });
  }
  return next;
}

describe('MovementSystem', () => {
  it('blocks wall cells and moves onto free neighbouring tiles', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    const group = activeGroup(state);
    if (!group) throw new Error('group');

    const blocked = planMove(state, db, 'n', Rng.fromState(state.rngState), { encounters: false });
    expect(blocked.blocked).toBe(true);
    expect(blocked.exit).toBeNull();

    const moved = planMove(state, db, 'e', Rng.fromState(state.rngState), { encounters: false });
    expect(moved.moved).toBe(true);
    expect(activeGroup(moved.state)?.x).toBe(group.x + 1);
    expect(activeGroup(moved.state)?.y).toBe(group.y);
    expect('encounter_steps' in moved.state.counters).toBe(false);
  });

  it('never transitions on step over an exit tile; interaction with the door does', async () => {
    const db = withDoor(await content());
    const base = createNewGame(db, 5);
    const state = face(place(base, 1, 1, 's'), 'e');
    expect(findInteract(state, db)).toEqual({ exit: { to: 'z1_vestibule', spawn: 'from_porch' } });
    expect(findInteract(face(state, 'w'), db)).toBeNull();

    const plan = planMove(state, db, 'e', Rng.fromState(state.rngState), { encounters: false });
    expect(plan).toMatchObject({ moved: true, blocked: false, exit: null, picked: [] });
    expect(activeGroup(plan.state)).toMatchObject({ roomId: 'z1_porch', x: 2, y: 1 });
    expect(findInteract(plan.state, db)).toEqual({ exit: { to: 'z1_vestibule', spawn: 'from_porch' } });

    const next = interactExit(plan.state, db);
    expect(activeGroup(next)).toMatchObject({ roomId: 'z1_vestibule', x: 1, y: 1 });
    expect(next.roomsVisited).toContain('z1_vestibule');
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
    const db = withDoor(await content());
    const base = createNewGame(db, 5);
    const atDoor = face(place(base, 1, 1, 's'), 'e');
    expect(findInteract(atDoor, db)).toEqual({ exit: { to: 'z1_vestibule', spawn: 'from_porch' } });

    const currentLoot = {
      ...atDoor,
      floorItems: { z1_porch: [{ itemId: 'medkit', x: 1, y: 1 }] },
    };
    expect(findInteract(currentLoot, db)).toEqual({ floor: { x: 1, y: 1 } });

    const frontLoot = {
      ...atDoor,
      floorItems: { z1_porch: [{ itemId: 'medkit', x: 2, y: 1 }] },
    };
    expect(findInteract(frontLoot, db)).toEqual({ exit: { to: 'z1_vestibule', spawn: 'from_porch' } });

    const glassDb = clone(db);
    const porch = glassDb.rooms.find((room) => room.id === 'z1_porch');
    const runtime = glassDb.runtime.find((room) => room.id === 'z1_porch');
    if (!porch || !runtime) throw new Error('z1_porch');
    porch.exits = [];
    runtime.objects.push({ name: 'glass', type: 'interact', x: 2, y: 1, trigger: 'interact', repeat: false });
    porch.interactables.push({ object: 'glass', event: 'ev_glass' });
    const atGlass = face(place(base, 1, 1, 's'), 'e');
    expect(findInteract(atGlass, glassDb)).toEqual({ eventId: 'ev_glass' });
    const glassLoot = {
      ...atGlass,
      floorItems: { z1_porch: [{ itemId: 'medkit', x: 1, y: 1 }] },
    };
    expect(findInteract(glassLoot, glassDb)).toEqual({ floor: { x: 1, y: 1 } });
  });

  it('uses the door interactable while locked, then the exit after its flag is set', async () => {
    const db = withDoor(await content(), { requires: 'gate_open', interactable: 'ev_gate' });
    const base = createNewGame(db, 5);
    const before = face(place(base, 1, 1, 's'), 'e');
    expect(findInteract(before, db)).toEqual({ eventId: 'ev_gate' });

    const open = setFlag(before, 'gate_open', true);
    const step = planMove(open, db, 'e', Rng.fromState(open.rngState), { encounters: false });
    expect(step.moved).toBe(true);
    expect(step.exit).toBeNull();
    expect(activeGroup(step.state)?.roomId).toBe('z1_porch');
    expect(findInteract(open, db)).toEqual({ exit: { to: 'z1_vestibule', spawn: 'from_porch' } });
    expect(findInteract(step.state, db)).toEqual({ exit: { to: 'z1_vestibule', spawn: 'from_porch' } });
    expect(activeGroup(interactExit(step.state, db))?.roomId).toBe('z1_vestibule');
  });

  it('returns locked for an unmet exit without an interactable, and picks the first map object on a tile', async () => {
    const db = await content();
    const base = createNewGame(db, 5);

    const lockedDb = clone(db);
    const lockedPorch = lockedDb.rooms.find((room) => room.id === 'z1_porch');
    const lockedRuntime = lockedDb.runtime.find((room) => room.id === 'z1_porch');
    if (!lockedPorch || !lockedRuntime) throw new Error('z1_porch');
    lockedPorch.exits.push({
      object: 'party_b',
      to: 'z1_vestibule',
      spawn: 'from_porch',
      requires: { flag: 'locked_probe' },
    });
    const atPartyB = face(place(base, 1, 1, 's'), 'e');
    expect(findInteract(atPartyB, lockedDb)).toEqual({ locked: true });
    const unlocked = { ...atPartyB, flags: { ...atPartyB.flags, locked_probe: true } };
    expect(findInteract(unlocked, lockedDb)).toEqual({ exit: { to: 'z1_vestibule', spawn: 'from_porch' } });

    const orderedDb = clone(db);
    const runtime = orderedDb.runtime.find((room) => room.id === 'z1_porch');
    const orderedPorch = orderedDb.rooms.find((room) => room.id === 'z1_porch');
    if (!runtime || !orderedPorch) throw new Error('z1_porch');
    runtime.objects.push(
      { name: 'probe_a', type: 'interact', x: 2, y: 1, trigger: 'interact', repeat: false },
      { name: 'probe_b', type: 'interact', x: 2, y: 1, trigger: 'interact', repeat: false },
      { name: 'probe_cur', type: 'interact', x: 1, y: 1, trigger: 'interact', repeat: false },
    );
    orderedPorch.interactables.push(
      { object: 'probe_a', event: 'ev_probe_a' },
      { object: 'probe_b', event: 'ev_probe_b' },
      { object: 'probe_cur', event: 'ev_probe_cur' },
    );
    expect(findInteract(face(place(base, 1, 1, 's'), 'e'), orderedDb)).toEqual({ eventId: 'ev_probe_a' });
    expect(findInteract(face(place(base, 1, 1, 's'), 'n'), orderedDb)).toEqual({ eventId: 'ev_probe_cur' });

    const probeA = runtime.objects.find((obj) => obj.name === 'probe_a');
    if (!probeA) throw new Error('probe_a');
    runtime.objects = [...runtime.objects.filter((obj) => obj.name !== 'probe_a'), probeA];
    expect(findInteract(face(place(base, 1, 1, 's'), 'e'), orderedDb)).toEqual({ eventId: 'ev_probe_b' });
  });
});
