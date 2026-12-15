import { signatureOf, type ContentDB } from '../core/ContentLoader';
import { DIR_VEC } from '../core/dir';
import { isTileBlocked, type RoomRuntime } from '../core/roomRuntime';
import { Rng } from '../core/Rng';
import type { Dir, ExitDef, GameState } from '../core/schemas';
import { activeGroup, mapGroup } from '../core/state';
import { rollEncounter } from './EncounterSystem';
import { pickupAt } from './InventorySystem';

export interface MovePlan {
  state: GameState;
  moved: boolean;
  blocked: boolean;
  exit: { to: string; spawn: string } | null;
  encounter: string[] | null;
  stepEvent: string | null;
  picked: string[];
  full: boolean;
}

function runtimeOf(content: ContentDB, roomId: string): RoomRuntime {
  const runtime = content.runtime.find((room) => room.id === roomId);
  if (!runtime) throw new Error(`room:${roomId}`);
  return runtime;
}

export function transitionTo(state: GameState, content: ContentDB, roomId: string, spawnName: string): GameState {
  const group = activeGroup(state);
  if (!group) return state;
  const spawn = content.spawns[roomId]?.[spawnName];
  if (!spawn) throw new Error(`spawn:${roomId}:${spawnName}`);
  let next = mapGroup(state, group.id, (current) => ({ ...current, roomId, x: spawn.x, y: spawn.y }));
  if (!next.roomsVisited.includes(roomId)) next = { ...next, roomsVisited: [...next.roomsVisited, roomId] };
  return { ...next, counters: { ...next.counters, encounter_steps: 0 } };
}

function exitOnTile(content: ContentDB, roomId: string, x: number, y: number): ExitDef | null {
  const room = content.rooms.find((entry) => entry.id === roomId);
  const runtime = runtimeOf(content, roomId);
  if (!room) return null;
  for (const exit of room.exits) {
    const obj = runtime.objects.find((entry) => entry.name === exit.object);
    if (obj && obj.x === x && obj.y === y) return exit;
  }
  return null;
}

export function planMove(
  state: GameState,
  content: ContentDB,
  dir: Dir,
  rng: Rng,
  opts: { encounters: boolean },
): MovePlan {
  const group = activeGroup(state);
  if (!group) {
    return { state, moved: false, blocked: true, exit: null, encounter: null, stepEvent: null, picked: [], full: false };
  }
  const room = content.rooms.find((entry) => entry.id === group.roomId);
  const runtime = runtimeOf(content, group.roomId);
  if (!room) throw new Error(`room:${group.roomId}`);
  const vec = DIR_VEC[dir];
  const nx = group.x + vec.x;
  const ny = group.y + vec.y;
  const turned = mapGroup(state, group.id, (current) => ({ ...current, dir }));
  if (isTileBlocked(runtime, state.flags, nx, ny)) {
    return {
      state: { ...turned, rngState: rng.getState() },
      moved: false,
      blocked: true,
      exit: null,
      encounter: null,
      stepEvent: null,
      picked: [],
      full: false,
    };
  }
  let next = mapGroup(turned, group.id, (current) => ({ ...current, x: nx, y: ny, dir }));
  const pickup = pickupAt(next, group.id, group.roomId, nx, ny, (id) => signatureOf(content, id));
  next = pickup.state;
  const exit = exitOnTile(content, group.roomId, nx, ny);
  if (exit && (!exit.requires || next.flags[exit.requires.flag] === true)) {
    return {
      state: { ...next, rngState: rng.getState() },
      moved: true,
      blocked: false,
      exit: { to: exit.to, spawn: exit.spawn },
      encounter: null,
      stepEvent: null,
      picked: pickup.picked,
      full: pickup.left.length > 0,
    };
  }
  let encounter: string[] | null = null;
  if (opts.encounters) {
    const rolled = rollEncounter(next, room.encounter, content.encounters, rng, room.id);
    next = rolled.state;
    encounter = rolled.monsters;
  } else {
    next = { ...next, rngState: rng.getState() };
  }
  const stepObj = runtime.objects.find((obj) => obj.x === nx && obj.y === ny && obj.trigger === 'step');
  const stepEvent = stepObj ? (room.interactables.find((entry) => entry.object === stepObj.name)?.event ?? null) : null;
  return {
    state: next,
    moved: true,
    blocked: false,
    exit: null,
    encounter,
    stepEvent,
    picked: pickup.picked,
    full: pickup.left.length > 0,
  };
}

export interface InteractTarget {
  eventId?: string;
  exit?: { to: string; spawn: string };
}

export function findInteract(state: GameState, content: ContentDB): InteractTarget | null {
  const group = activeGroup(state);
  if (!group) return null;
  const room = content.rooms.find((entry) => entry.id === group.roomId);
  const runtime = runtimeOf(content, group.roomId);
  if (!room) return null;
  const vec = DIR_VEC[group.dir];
  const tiles = [
    { x: group.x + vec.x, y: group.y + vec.y },
    { x: group.x, y: group.y },
  ];
  for (const tile of tiles) {
    const exit = exitOnTile(content, group.roomId, tile.x, tile.y);
    if (exit && (!exit.requires || state.flags[exit.requires.flag] === true)) {
      return { exit: { to: exit.to, spawn: exit.spawn } };
    }
    const objects = runtime.objects.filter((obj) => obj.x === tile.x && obj.y === tile.y && obj.trigger !== 'step');
    for (const obj of objects) {
      const interactable = room.interactables.find((entry) => entry.object === obj.name);
      if (interactable) return { eventId: interactable.event };
    }
    if (exit) {
      const interactable = room.interactables.find((entry) => entry.object === exit.object);
      if (interactable) return { eventId: interactable.event };
    }
  }
  return null;
}
