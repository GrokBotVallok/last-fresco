import type { GameState, TimerState } from '../core/schemas';
import { TIMER_KIND_REPAINT_REVEAL } from '../core/timersConfig';
import { REPAINT_REVEAL_TIMER_PREFIX } from '../core/repaintConfig';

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
