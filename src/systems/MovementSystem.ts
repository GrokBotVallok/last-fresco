import type { ContentDB } from '../core/ContentLoader';
import { DIR_VEC } from '../core/dir';
import { isTileBlocked, type RoomRuntime } from '../core/roomRuntime';
import { Rng } from '../core/Rng';
import type { Dir, ExitDef, GameState, RoomDef } from '../core/schemas';
import { activeGroup, mapGroup } from '../core/state';
import { rollEncounter } from './EncounterSystem';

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
  return next;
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
  // A step never picks up floor items and never triggers room exits: both are interaction-driven.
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
    picked: [],
    full: false,
  };
}

export interface InteractTarget {
  /** Loose items on the group's current tile (highest priority). */
  floor?: { x: number; y: number };
  eventId?: string;
  exit?: { to: string; spawn: string };
  /** A locked exit without an interactable event on the same object. */
  locked?: boolean;
}

function exitForObject(room: RoomDef, objectName: string): ExitDef | null {
  return room.exits.find((exit) => exit.object === objectName) ?? null;
}

/**
 * Interaction (`Enter`/`Z`) priority (PLAN §2.4/§2.8):
 * 1. floor items on the group's current tile;
 * 2. first non-step object on the tile in front of the group;
 * 3. non-step objects on the group's current tile.
 * For an exit object: an unlocked exit transitions; a locked one falls back to
 * an interactable event on the same object, then to the generic "locked" reply.
 */
export function findInteract(state: GameState, content: ContentDB): InteractTarget | null {
  const group = activeGroup(state);
  if (!group) return null;
  const room = content.rooms.find((entry) => entry.id === group.roomId);
  const runtime = runtimeOf(content, group.roomId);
  if (!room) return null;

  const floor = state.floorItems[group.roomId] ?? [];
  if (floor.some((item) => item.x === group.x && item.y === group.y)) {
    return { floor: { x: group.x, y: group.y } };
  }

  const vec = DIR_VEC[group.dir];
  const tiles = [
    { x: group.x + vec.x, y: group.y + vec.y },
    { x: group.x, y: group.y },
  ];
  for (const tile of tiles) {
    const objects = runtime.objects.filter(
      (obj) => obj.x === tile.x && obj.y === tile.y && obj.trigger !== 'step',
    );
    for (const obj of objects) {
      const exit = exitForObject(room, obj.name);
      if (exit) {
        if (!exit.requires || state.flags[exit.requires.flag] === true) {
          return { exit: { to: exit.to, spawn: exit.spawn } };
        }
        const interactable = room.interactables.find((entry) => entry.object === obj.name);
        if (interactable) return { eventId: interactable.event };
        return { locked: true };
      }
      const interactable = room.interactables.find((entry) => entry.object === obj.name);
      if (interactable) return { eventId: interactable.event };
    }
  }
  return null;
}
