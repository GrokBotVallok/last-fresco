import { Rng } from '../core/Rng';
import {
  REPAINT_LAYER_ID,
  REPAINT_REVEAL_MS,
  REPAINT_ROOM_ID,
  REPAINT_STATE_REVEALED,
  REPAINT_STATE_SHIFTED,
  repaintRevealTimerId,
} from '../core/repaintConfig';
import { TIMER_KIND_REPAINT_REVEAL } from '../core/timersConfig';
import type { GameState, RepaintState } from '../core/schemas';
import { startTimer } from './TimerSystem';

const REPAINT_SEED_SALT = 0x9e3779b9;

/** Stable FNV-ish room-id hash; shared with the map "lie" mechanic (DESIGN.md §2.3). */
export function hashRoom(roomId: string): number {
  let hash = 0;
  for (let i = 0; i < roomId.length; i += 1) {
    hash = (Math.imul(hash, 33) + roomId.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function roomState(state: GameState, roomId: string): RepaintState | undefined {
  return state.repaint[roomId];
}

/**
 * Fisher–Yates permutation of exit ids from a dedicated RNG
 * (`seed ^ room hash`). Does not consume `GameState.rngState`.
 * When there are two or more exits, the identity order is rotated so doors swap.
 */
export function permuteExits(exitIds: readonly string[], seed: number, roomId: string): string[] {
  const next = [...exitIds];
  if (next.length <= 1) return next;
  const rng = new Rng((seed ^ hashRoom(roomId) ^ REPAINT_SEED_SALT) >>> 0);
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    const swap = next[i] as string;
    next[i] = next[j] as string;
    next[j] = swap;
  }
  if (next.every((id, index) => id === exitIds[index])) {
    const first = next.shift();
    if (first) next.push(first);
  }
  return next;
}

export function shiftLayer(state: GameState, roomId: string, trueExitIds: readonly string[]): GameState {
  const permutation = permuteExits(trueExitIds, state.seed, roomId);
  return {
    ...state,
    repaint: {
      ...state.repaint,
      [roomId]: { permutation, revealedUntil: roomState(state, roomId)?.revealedUntil ?? null },
    },
  };
}

export function revealTrueLayer(state: GameState, roomId: string): GameState {
  const current = roomState(state, roomId) ?? { permutation: [], revealedUntil: null };
  const withReveal: GameState = {
    ...state,
    repaint: {
      ...state.repaint,
      [roomId]: { ...current, revealedUntil: REPAINT_REVEAL_MS },
    },
  };
  return startTimer(withReveal, {
    id: repaintRevealTimerId(roomId),
    kind: TIMER_KIND_REPAINT_REVEAL,
    roomId,
    remainingMs: REPAINT_REVEAL_MS,
  });
}

export function isTrueLayerRevealed(state: GameState, roomId: string): boolean {
  const until = roomState(state, roomId)?.revealedUntil;
  return typeof until === 'number' && until > 0;
}

export function currentExitOrder(
  state: GameState,
  roomId: string,
  trueExitIds: readonly string[],
): string[] {
  if (isTrueLayerRevealed(state, roomId)) return [...trueExitIds];
  return [...(roomState(state, roomId)?.permutation ?? trueExitIds)];
}

export function applyRepaintAction(
  state: GameState,
  spec: { layer: string; state: string },
  trueExitIds: readonly string[],
): GameState {
  if (spec.layer !== REPAINT_LAYER_ID) return state;
  if (spec.state === REPAINT_STATE_SHIFTED) return shiftLayer(state, REPAINT_ROOM_ID, trueExitIds);
  if (spec.state === REPAINT_STATE_REVEALED) {
    const shifted =
      state.repaint[REPAINT_ROOM_ID] == null ? shiftLayer(state, REPAINT_ROOM_ID, trueExitIds) : state;
    return revealTrueLayer(shifted, REPAINT_ROOM_ID);
  }
  return state;
}
