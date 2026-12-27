import { LOW_HP_BLINK_MS, LOW_HP_RATIO } from './hud';
import { QTE_LAYOUT } from './qteLayout';

/**
 * Named visual thresholds (#84, DESIGN.md §3.4, 03 §3.2).
 * Values already used by the HUD and QTE bar; collected here so E6 can close
 * the open question without inventing new numbers.
 */

/** HP ratio below which the HUD uses the low-HP colour and `!` icon (DESIGN.md §3.4). */
export const VISUAL_LOW_HP_RATIO = LOW_HP_RATIO;
/** Low-HP warning blink period in milliseconds (DESIGN.md §3, 03 §3.2). */
export const VISUAL_LOW_HP_BLINK_MS = LOW_HP_BLINK_MS;
/** QTE bar turns to the low-time colour below this remaining-window ratio. */
export const VISUAL_QTE_BAR_LOW_RATIO = QTE_LAYOUT.bar.lowRatio;
