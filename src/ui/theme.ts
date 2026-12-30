import { HUD_H, HUD_Y, SCREEN_H, SCREEN_W } from '../core/constants';
import type { VoiceSpeakerKind } from '../core/voiceConfig';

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

/**
 * Muted fill for the fallen on the epilogue wall of `EndingScene` (T4 #130,
 * docs/DESIGN-T4-epilogues.md §5): the portrait keeps alpha 1 and is tinted with
 * the `MUTED` token, so the state is never colour-only (the frame also changes
 * to the `hurt` expression row).
 */
export const MUTED_FILL = fill(MUTED);

/** Hit / miss bar fills of the Z5 rhythm track (T7 #133): derived from `GOOD` / `DANGER`, no new colours. */
export const GOOD_FILL = fill(GOOD);
export const DANGER_FILL = fill(DANGER);

/**
 * Hover row fill (#83, DESIGN.md §2.2): slightly lighter than `SELECTED_FILL`
 * so mouse hover is distinct from keyboard focus, still on the same slate family.
 */
export const HOVER_FILL = 0x24303a;
/** Hover fill opacity; rows stay readable over the panel. */
export const HOVER_FILL_ALPHA = 0.72;
/** Hover underline / marker colour, same gold as the focus border. */
export const HOVER_LINE = GOLD_LINE_FILL;
export const HOVER_LINE_ALPHA = 0.95;
/** Hover underline thickness: 1 base px × SCREEN_SCALE 4 (DESIGN.md §1.3). */
export const HOVER_LINE_WIDTH = 4;
/** Horizontal inset of the hover underline inside the row zone (×4 of 2 base px). */
export const HOVER_UNDERLINE_INSET = 8;
/** Non-colour hover marker used with `contrastFocus` (DESIGN.md §3.1). */
export const HOVER_MARKER = '· ';

/**
 * Speaker-name colours for the hybrid voice caption (#139, DESIGN.md §1.1/§3.1).
 * The speaker name itself stays visible text, so role is never colour-only.
 */
/** Speaker name for hero and `$active` lines (default). */
export const VOICE_HERO_COLOR = GOLD;
/** Speaker name for `npc:*` lines. */
export const VOICE_NPC_COLOR = TEAL;
/** Speaker name for `monster:*` lines. */
export const VOICE_MONSTER_COLOR = DANGER;

/** Caption speaker-name colour for a voice role kind (#139). */
export function voiceSpeakerColor(kind: VoiceSpeakerKind | undefined): string {
  switch (kind) {
    case 'npc':
      return VOICE_NPC_COLOR;
    case 'monster':
      return VOICE_MONSTER_COLOR;
    default:
      return VOICE_HERO_COLOR;
  }
}

// Screen geometry lives in core/constants.ts so scenes, touch controls and
// tests share one contract (1920x1080 canvas = 480x270 base × SCREEN_SCALE).
export { HUD_H, HUD_Y, SCREEN_H, SCREEN_W };
