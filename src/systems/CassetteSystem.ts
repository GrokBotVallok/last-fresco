import {
  DICTAPHONE_ITEM_ID,
  DICTAPHONE_PRAYER_BONUS,
  DICTAPHONE_SPARE_ITEM_ID,
  DICTAPHONE_SPARE_PRAYER_BONUS,
  STUDIO_ROOM_ID,
  recordFlag,
} from '../core/cassetteConfig';
import { cassetteHeardFlag } from '../core/constants';
import { TRUTH_COUNT_COUNTER } from '../core/finalConfig';
import type { GameState, NoteDef } from '../core/schemas';
import { activeGroup } from '../core/state';
import { setFlag } from './FlagSystem';
import { bagHasItem, hasItem } from './InventorySystem';

function heardFlag(note: NoteDef): string {
  return note.flagOnHeard ?? cassetteHeardFlag(note.id);
}

function activeRoomId(state: GameState): string | null {
  return activeGroup(state)?.roomId ?? null;
}

/** Portable dictaphone on a living hero, or the stationary spare while in the studio. */
export function canUseCassettePlayer(state: GameState): boolean {
  if (hasItem(state, DICTAPHONE_ITEM_ID, 'any')) return true;
  return activeRoomId(state) === STUDIO_ROOM_ID;
}

export function canListenCassette(state: GameState, note: NoteDef): boolean {
  return note.kind === 'cassette' && bagHasItem(state, note.id) && canUseCassettePlayer(state);
}

/**
 * First listen: heard flag, `notesFound`, optional one-shot truth.
 * Replay is a no-op for counters and flags. F2 decision: cassettes enter
 * `notesFound` when heard, matching "прослушанных кассет" (FULL-DESIGN §3.3).
 */
export function listenCassette(state: GameState, note: NoteDef): GameState {
  if (!canListenCassette(state, note)) return state;
  const flag = heardFlag(note);
  if (state.flags[flag] === true) return state;
  let next = setFlag(state, flag, true);
  if (!next.notesFound.includes(note.id)) {
    next = { ...next, notesFound: [...next.notesFound, note.id] };
  }
  if (note.truth === 1) {
    const once = recordFlag(note.id);
    if (next.flags[once] !== true) {
      next = {
        ...next,
        counters: {
          ...next.counters,
          [TRUTH_COUNT_COUNTER]: (next.counters[TRUTH_COUNT_COUNTER] ?? 0) + 1,
        },
      };
      next = setFlag(next, once, true);
    }
  }
  return next;
}

/**
 * Prayer bonus of a dictaphone item. Spare applies only in `z4_studio`.
 * Stacking is the caller's max(), same as the prototype dictaphone rule.
 */
export function dictaphonePrayerBonus(state: GameState, itemId: string): number {
  if (itemId === DICTAPHONE_ITEM_ID) return DICTAPHONE_PRAYER_BONUS;
  if (itemId === DICTAPHONE_SPARE_ITEM_ID) {
    return activeRoomId(state) === STUDIO_ROOM_ID ? DICTAPHONE_SPARE_PRAYER_BONUS : 0;
  }
  return 0;
}
