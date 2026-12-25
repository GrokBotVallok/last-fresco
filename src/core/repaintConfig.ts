/**
 * Z6 tower repaint contract (docs/FULL-DESIGN.md §5.1; doc1 §3).
 * Exit ids themselves come from room content in F5; this module names layers,
 * states, timings and palette indices only.
 */

/** Trap/event id of the tower repaint (docs/FULL-DESIGN.md §5.1). */
export const REPAINT_LAYER_ID = 'repaint_tower';

/** Room whose exits are permuted (docs/FULL-DESIGN.md §2.2, §5.1). */
export const REPAINT_ROOM_ID = 'z6_top';

/** Permuted "painted" layer: doors and passages have swapped places. */
export const REPAINT_STATE_SHIFTED = 'shifted';

/** True layer shown for `REPAINT_REVEAL_MS` after a camera/polaroid flash. */
export const REPAINT_STATE_REVEALED = 'revealed';

/** Flash duration that restores the true layer (docs/FULL-DESIGN.md §5.1). */
export const REPAINT_REVEAL_MS = 30_000;

/** Timer id prefix stored in `GameState.timers` for the reveal window. */
export const REPAINT_REVEAL_TIMER_PREFIX = 'repaint_reveal_';

export function repaintRevealTimerId(roomId: string): string {
  return `${REPAINT_REVEAL_TIMER_PREFIX}${roomId}`;
}

/**
 * Palette indices from the 16-colour environment palette (doc1 §1.1, §3;
 * docs/FULL-DESIGN.md §5.1). Hex values are the art-bible colours.
 */
export const REPAINT_PALETTE = {
  woodStart: 9,
  woodEnd: 12,
  coldA: 4,
  coldB: 5,
  coldC: 6,
  coldD: 14,
  ghostViolet: 15,
  trueFrame: 7,
} as const;

/** Environment + blood colours; blood 16–18 are never used by the repaint. */
export const REPAINT_PALETTE_HEX = [
  '#0E1116',
  '#1C232B',
  '#2E3A40',
  '#46555A',
  '#6B7A73',
  '#9AA394',
  '#CFCBB8',
  '#EFE9D6',
  '#5A3E2B',
  '#8A6440',
  '#B89058',
  '#D9B36A',
  '#7A3B3A',
  '#3F5E73',
  '#7D5BA6',
  '#E07A3F',
] as const;
