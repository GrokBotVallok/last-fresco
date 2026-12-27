import type { GameState, TimerState } from '../core/schemas';
import { heroById, mapHero } from '../core/state';
import {
  COLLAPSE_DAMAGE,
  COLLAPSE_INTERVAL_MS,
  COLLAPSE_ROOM_IDS,
  COLLAPSE_TIMER_PREFIX,
  TIMER_KIND_COLLAPSE,
  TIMER_KIND_REPAINT_REVEAL,
} from '../core/timersConfig';
import { REPAINT_REVEAL_TIMER_PREFIX } from '../core/repaintConfig';
import { killHero } from './PartySystem';

export interface TickTimersResult {
  state: GameState;
  expired: TimerState[];
}

export function startTimer(state: GameState, timer: TimerState): GameState {
  const timers = state.timers.filter((entry) => entry.id !== timer.id);
  return { ...state, timers: [...timers, { ...timer }] };
}

function clearRepaintReveal(state: GameState, timer: TimerState): GameState {
  if (timer.kind !== TIMER_KIND_REPAINT_REVEAL) return state;
  const roomId = timer.roomId ?? timer.id.slice(REPAINT_REVEAL_TIMER_PREFIX.length);
  const current = state.repaint[roomId];
  if (!current) return state;
  return {
    ...state,
    repaint: {
      ...state.repaint,
      [roomId]: { ...current, revealedUntil: null },
    },
  };
}

function syncRepaintRevealRemaining(state: GameState, timer: TimerState): GameState {
  if (timer.kind !== TIMER_KIND_REPAINT_REVEAL || !timer.roomId) return state;
  const current = state.repaint[timer.roomId];
  if (!current) return state;
  return {
    ...state,
    repaint: {
      ...state.repaint,
      [timer.roomId]: { ...current, revealedUntil: timer.remainingMs },
    },
  };
}

/**
 * Deterministic timer tick. Paused ticks leave remaining time unchanged.
 * Expired timers are removed and returned with `remainingMs: 0`.
 */
export function tickTimers(
  state: GameState,
  elapsedMs: number,
  options: { paused: boolean },
): TickTimersResult {
  if (options.paused || elapsedMs <= 0 || state.timers.length === 0) {
    return { state, expired: [] };
  }
  let next = state;
  const remaining: TimerState[] = [];
  const expired: TimerState[] = [];
  for (const timer of state.timers) {
    const left = timer.remainingMs - elapsedMs;
    if (left > 0) {
      const updated = { ...timer, remainingMs: left };
      remaining.push(updated);
      next = syncRepaintRevealRemaining(next, updated);
    } else {
      expired.push({ ...timer, remainingMs: 0 });
      next = clearRepaintReveal(next, timer);
    }
  }
  return { state: { ...next, timers: remaining }, expired };
}

export function collapseTimerId(roomId: string): string {
  return `${COLLAPSE_TIMER_PREFIX}${roomId}`;
}

export function isCollapseRoom(roomId: string): boolean {
  return (COLLAPSE_ROOM_IDS as readonly string[]).includes(roomId);
}

/** Starts a collapse timer for a Z8 room if one is not already running. */
export function startCollapseTimers(state: GameState, roomId: string): GameState {
  if (!isCollapseRoom(roomId)) return state;
  const id = collapseTimerId(roomId);
  if (state.timers.some((timer) => timer.id === id)) return state;
  return startTimer(state, {
    id,
    kind: TIMER_KIND_COLLAPSE,
    roomId,
    remainingMs: COLLAPSE_INTERVAL_MS,
  });
}

/**
 * Keeps collapse timers aligned with groups currently in Z8.
 * Leaving the gallery/hall stops the timer; returning starts it again.
 */
export function syncCollapseTimers(state: GameState): GameState {
  const occupied = new Set(
    state.groups.map((group) => group.roomId).filter((roomId) => isCollapseRoom(roomId)),
  );
  const kept = state.timers.filter(
    (timer) => timer.kind !== TIMER_KIND_COLLAPSE || (timer.roomId !== undefined && occupied.has(timer.roomId)),
  );
  const missing = [...occupied].filter(
    (roomId) => !kept.some((timer) => timer.id === collapseTimerId(roomId)),
  );
  if (kept.length === state.timers.length && missing.length === 0) return state;
  let next: GameState = { ...state, timers: kept };
  for (const roomId of occupied) next = startCollapseTimers(next, roomId);
  return next;
}

function damageGroupLeadersInRoom(state: GameState, roomId: string): GameState {
  let next = state;
  for (const group of next.groups.filter((entry) => entry.roomId === roomId)) {
    const leaderId = group.members.find((id) => heroById(next, id).alive);
    if (!leaderId) continue;
    const hero = heroById(next, leaderId);
    const hp = hero.hp - COLLAPSE_DAMAGE;
    next = mapHero(next, leaderId, (current) => ({ ...current, hp: Math.max(0, hp) }));
    if (hp <= 0) next = killHero(next, leaderId);
  }
  return next;
}

/**
 * Applies expired Z8 collapse timers: damage leaders still in the room, then
 * restart the timer if anyone remains. Exits are never sealed.
 */
export function applyExpiredCollapses(state: GameState, expired: readonly TimerState[]): GameState {
  let next = state;
  for (const timer of expired) {
    if (timer.kind !== TIMER_KIND_COLLAPSE || !timer.roomId) continue;
    const roomId = timer.roomId;
    if (!next.groups.some((group) => group.roomId === roomId)) continue;
    next = damageGroupLeadersInRoom(next, roomId);
    if (next.groups.some((group) => group.roomId === roomId)) {
      next = startCollapseTimers(next, roomId);
    }
  }
  return syncCollapseTimers(next);
}
