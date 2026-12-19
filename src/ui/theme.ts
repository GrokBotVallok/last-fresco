import { HUD_H, HUD_Y, SCREEN_H, SCREEN_W } from '../core/constants';

export const FONT = '"PT Sans", sans-serif';
export const DISPLAY_FONT = '"Pixelify Sans", "PT Sans", sans-serif';
export const MONO_FONT = '"Press Start 2P", monospace';
export const SERIF_FONT = '"PT Serif", Georgia, serif';

export const INK = '#f3e6d0';
export const GOLD = '#e2b14a';
export const MUTED = '#b3a394';
export const DANGER = '#e07060';
export const TEAL = '#2a8f86';
export const GOOD = '#7dba6a';
export const BACKDROP = '#100c0a';
export const PANEL = '#1c1412';

/** Converts a `#rrggbb` palette string to a Phaser Graphics integer fill. */
const fill = (color: string): number => Number.parseInt(color.slice(1), 16);

/** Screen/camera clear colour string, #0e1116 (03 §3.3–3.4). */
export const SCREEN_BG = '#0e1116';
/** HUD/top-bar/dialog strip fill, #0e1116 (03 §3.3–3.4). */
export const STRIP_FILL = 0x0e1116;
/** CSS form of STRIP_FILL used for scene camera backgrounds. */
export const STRIP_FILL_CSS = '#0e1116';
/** Hint strip fill above the HUD, #1c232b (03 §3.5). */
export const HINT_FILL = 0x1c232b;
/** Focused row/card highlight and visited map room fill, #2a3540. */
export const SELECTED_FILL = 0x2a3540;
/** Divider/link line fill, #9aa394. */
export const LINE_FILL = 0x9aa394;
/** Current room / active marker / gold focus border, #d9b36a. */
export const GOLD_LINE_FILL = 0xd9b36a;
/** Visited room border and inactive map marker, #cfcbb8. */
export const ROOM_LINE_FILL = 0xcfcbb8;
/** Unknown room / fog border, #56605c. */
export const UNKNOWN_LINE_FILL = 0x56605c;
/** Normal HP bar fill, #9aa394 (03 §3.2). */
export const HP_FILL = 0x9aa394;
/** Low HP bar fill, #d9433a (03 §3.2; palette #31 pending). */
export const HP_LOW_FILL = 0xd9433a;
/** Gold progress-bar fill; derived from GOLD (#e2b14a). */
export const GOLD_FILL = fill(GOLD);

// Screen geometry lives in core/constants.ts so scenes, touch controls and
// tests share one contract (1920x1080 canvas = 480x270 base × SCREEN_SCALE).
export { HUD_H, HUD_Y, SCREEN_H, SCREEN_W };
