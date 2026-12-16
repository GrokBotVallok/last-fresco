import type { ContentDB } from '../core/ContentLoader';
import { DIR_VEC } from '../core/dir';
import { isTileBlocked, type RoomRuntime } from '../core/roomRuntime';
import { Rng } from '../core/Rng';
import type { Dir, ExitDef, GameState, RoomDef } from '../core/schemas';
import { activeGroup, heroById, mapGroup } from '../core/state';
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

export interface TeleportSpec {
  room: string;
  spawn: string;
  groups?: 'active' | 'all';
  otherSpawn?: string;
}

function placeGroup(state: GameState, groupId: string, roomId: string, x: number, y: number): GameState {
  if (!state.groups.some((group) => group.id === groupId)) return state;
  let next = mapGroup(state, groupId, (current) => ({ ...current, roomId, x, y }));
  if (!next.roomsVisited.includes(roomId)) next = { ...next, roomsVisited: [...next.roomsVisited, roomId] };
  return next;
}

export function teleportGroup(
  state: GameState,
  content: ContentDB,
  groupId: string,
  roomId: string,
  spawnName: string,
): GameState {
  const spawn = content.spawns[roomId]?.[spawnName];
  if (!spawn) throw new Error(`spawn:${roomId}:${spawnName}`);
  return placeGroup(state, groupId, roomId, spawn.x, spawn.y);
}

export function transitionTo(state: GameState, content: ContentDB, roomId: string, spawnName: string): GameState {
  const group = activeGroup(state);
  if (!group) return state;
  return teleportGroup(state, content, group.id, roomId, spawnName);
}

function nearestFreeTile(
  state: GameState,
  content: ContentDB,
  roomId: string,
  origin: { x: number; y: number },
  taken: Set<string>,
): { x: number; y: number } | null {
  const runtime = runtimeOf(content, roomId);
  const seen = new Set<string>();
  const queue: { x: number; y: number }[] = [origin];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) break;
    const key = `${cur.x},${cur.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const blocked = isTileBlocked(runtime, state.flags, cur.x, cur.y);
    if (!blocked && !taken.has(key)) return cur;
    if (blocked && (cur.x !== origin.x || cur.y !== origin.y)) continue;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= runtime.width || ny >= runtime.height) continue;
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/**
 * Moves the acting group (`groupId`, or the active group by default) to `spawn`.
 * With `groups: 'all'` every other living group follows to `otherSpawn` (or the
 * nearest free tile around it); occupied/blocked tiles are never reused.
 */
export function teleportGroups(
  state: GameState,
  content: ContentDB,
  spec: TeleportSpec,
  groupId = state.activeGroupId,
): GameState {
  if (!state.groups.some((group) => group.id === groupId)) return state;
  const spawn = content.spawns[spec.room]?.[spec.spawn];
  if (!spawn) throw new Error(`spawn:${spec.room}:${spec.spawn}`);
  let next = teleportGroup(state, content, groupId, spec.room, spec.spawn);
  if (spec.groups !== 'all') return next;
  const otherOrigin = spec.otherSpawn ? content.spawns[spec.room]?.[spec.otherSpawn] : spawn;
  if (!otherOrigin) throw new Error(`spawn:${spec.room}:${spec.otherSpawn}`);
  const taken = new Set<string>([`${spawn.x},${spawn.y}`]);
  for (const group of state.groups) {
    if (group.id === groupId) continue;
    if (!group.members.some((id) => heroById(next, id).alive)) continue;
    const pos = nearestFreeTile(next, content, spec.room, otherOrigin, taken);
    if (!pos) throw new Error(`teleport:no_free_tile:${spec.room}`);
    taken.add(`${pos.x},${pos.y}`);
    next = placeGroup(next, group.id, spec.room, pos.x, pos.y);
  }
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
