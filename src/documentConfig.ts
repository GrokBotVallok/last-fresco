import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from './core/constants';
import { RENDER_CONFIG } from './renderConfig';

/**
 * DocumentScene layout and styling (#50, PLAN.md §1.3, план-х16.md «Экран, ×4»).
 *
 * Display sizes come from the план-х16.md table (записка 160×200 → 640×800,
 * фреска 320×180 → 1280×720). The rest of the screen keeps the original
 * 480×270 DocumentScene layout multiplied by SCREEN_SCALE (×4); every value is
 * named here so the scene itself contains no magic literals.
 */

/** Note display width: 160 at 480×270 density × SCREEN_SCALE (план-х16.md «Экран, ×4»). */
const NOTE_BASE_W = 160;
/** Note display height: 200 at 480×270 density × SCREEN_SCALE (план-х16.md «Экран, ×4»). */
const NOTE_BASE_H = 200;
/** Fresco display width: 320 at 480×270 density × SCREEN_SCALE (план-х16.md «Экран, ×4»). */
const FRESCO_BASE_W = 320;
/** Fresco display height: 180 at 480×270 density × SCREEN_SCALE (план-х16.md «Экран, ×4»). */
const FRESCO_BASE_H = 180;

/** Note display box 640×800 (#50, план-х16.md «Экран, ×4»). */
export const NOTE_W = NOTE_BASE_W * SCREEN_SCALE;
export const NOTE_H = NOTE_BASE_H * SCREEN_SCALE;
/** Fresco display box 1280×720 (#50, план-х16.md «Экран, ×4»). */
export const FRESCO_W = FRESCO_BASE_W * SCREEN_SCALE;
export const FRESCO_H = FRESCO_BASE_H * SCREEN_SCALE;

/** Gap between the note image and its info column (было 16 at 480×270: 196 − 180). */
const NOTE_COLUMN_GAP_BASE = 16;
/** Gap between the fresco image and its info column (было 8 at 480×270: 348 − 340). */
const FRESCO_COLUMN_GAP_BASE = 8;
export const NOTE_COLUMN_GAP = NOTE_COLUMN_GAP_BASE * SCREEN_SCALE;
export const FRESCO_COLUMN_GAP = FRESCO_COLUMN_GAP_BASE * SCREEN_SCALE;

/** Note info column width (было 260 at 480×270: 456 − 196). */
const NOTE_COLUMN_BASE_W = 260;
/** Fresco info column width (было 108 at 480×270: 456 − 348). */
const FRESCO_COLUMN_BASE_W = 108;
export const NOTE_COLUMN_W = NOTE_COLUMN_BASE_W * SCREEN_SCALE;
export const FRESCO_COLUMN_W = FRESCO_COLUMN_BASE_W * SCREEN_SCALE;

/** Horizontal document blocks (image + gap + info column); both are 1744 px wide. */
export const NOTE_BLOCK_W = NOTE_W + NOTE_COLUMN_GAP + NOTE_COLUMN_W;
export const FRESCO_BLOCK_W = FRESCO_W + FRESCO_COLUMN_GAP + FRESCO_COLUMN_W;

/**
 * Document blocks are centred on the 1920×1080 canvas: equal left/right
 * margins (88 px) and the image box centred vertically (y = 140 / 180).
 */
export const NOTE_X = (SCREEN_W - NOTE_BLOCK_W) / 2;
export const FRESCO_X = (SCREEN_W - FRESCO_BLOCK_W) / 2;
export const NOTE_Y = (SCREEN_H - NOTE_H) / 2;
export const FRESCO_Y = (SCREEN_H - FRESCO_H) / 2;

/** Info column starts after the image plus its gap. */
export const NOTE_COLUMN_X = NOTE_X + NOTE_W + NOTE_COLUMN_GAP;
export const FRESCO_COLUMN_X = FRESCO_X + FRESCO_W + FRESCO_COLUMN_GAP;

/** Info column top edge (было 24 at 480×270). */
const COLUMN_Y_BASE = 24;
export const DOC_COLUMN_Y = COLUMN_Y_BASE * SCREEN_SCALE;

/** Full-screen backdrop panel: 8 / 12 insets at 480×270 (24 / 36 total). */
const PANEL_INSET_X_BASE = 8;
const PANEL_INSET_Y_BASE = 12;
const PANEL_TOTAL_INSET_X_BASE = 16;
const PANEL_TOTAL_INSET_Y_BASE = 24;
export const DOC_PANEL_X = PANEL_INSET_X_BASE * SCREEN_SCALE;
export const DOC_PANEL_Y = PANEL_INSET_Y_BASE * SCREEN_SCALE;
export const DOC_PANEL_W = SCREEN_W - PANEL_TOTAL_INSET_X_BASE * SCREEN_SCALE;
export const DOC_PANEL_H = SCREEN_H - PANEL_TOTAL_INSET_Y_BASE * SCREEN_SCALE;

/** Note text inset inside the note image (было 16 по X и 16 по Y: 36 − 20, 46 − 30). */
const NOTE_TEXT_INSET_BASE = 16;
export const NOTE_TEXT_X = NOTE_X + NOTE_TEXT_INSET_BASE * SCREEN_SCALE;
export const NOTE_TEXT_Y = NOTE_Y + NOTE_TEXT_INSET_BASE * SCREEN_SCALE;
/** Note word-wrap box width: NOTE_W − 32 (было 128 at 480×270). */
const NOTE_TEXT_SIDE_PAD_BASE = 32;
export const NOTE_TEXT_W = NOTE_W - NOTE_TEXT_SIDE_PAD_BASE * SCREEN_SCALE;
/** Note body wraps at 22 characters and shows 12 lines per page (original contract). */
export const NOTE_WRAP_CHARS = 22;
export const NOTE_MAX_LINES = 12;

/** Shared scrollbar width (было 2) and fill opacity. */
export const SCROLLBAR_W = 2 * SCREEN_SCALE;
export const SCROLLBAR_ALPHA = 0.8;
/** Note scrollbar: 6 px from the note right edge, track NOTE_H − 36, thumb min 12 (×4). */
export const NOTE_SCROLL_X = NOTE_X + NOTE_W - 6 * SCREEN_SCALE;
export const NOTE_SCROLL_TRACK_H = NOTE_H - 36 * SCREEN_SCALE;
export const NOTE_SCROLL_MIN_H = 12 * SCREEN_SCALE;

/** Fresco body wraps at 16 characters (original contract). */
export const FRESCO_WRAP_CHARS = 16;
/** Fresco scrollbar: 4 px inset from the column right edge, thumb min 10 (×4). */
export const FRESCO_SCROLL_INSET_RIGHT = 4 * SCREEN_SCALE;
export const FRESCO_SCROLL_MIN_H = 10 * SCREEN_SCALE;

/** Gap between the column header and the body (было 2) and before the close button (было 4). */
export const DOC_BODY_TOP_GAP = 2 * SCREEN_SCALE;
export const DOC_BODY_BOTTOM_GAP = 4 * SCREEN_SCALE;

/** Font sizes at 480×270 density: 8 labels, 9 close button, 10 body (× SCREEN_SCALE). */
const LABEL_FONT_BASE = 8;
const CLOSE_FONT_BASE = 9;
const BODY_FONT_BASE = 10;
export const DOC_LABEL_SIZE = LABEL_FONT_BASE * SCREEN_SCALE;
export const DOC_CLOSE_SIZE = CLOSE_FONT_BASE * SCREEN_SCALE;
export const DOC_BODY_SIZE = BODY_FONT_BASE * SCREEN_SCALE;
/** Body line height (было 12 at 480×270). */
const LINE_H_BASE = 12;
export const DOC_LINE_H = LINE_H_BASE * SCREEN_SCALE;

/** Title row minimum step: max(24, title.height + 6) at 480×270 density. */
const TITLE_MIN_H_BASE = 24;
const TITLE_GAP_BASE = 6;
export const DOC_TITLE_MIN_H = TITLE_MIN_H_BASE * SCREEN_SCALE;
export const DOC_TITLE_GAP = TITLE_GAP_BASE * SCREEN_SCALE;
/** Small row steps in the info column (было 12 и 4). */
const ROW_STEP_BASE = 12;
const ROW_GAP_BASE = 4;
export const DOC_ROW_STEP = ROW_STEP_BASE * SCREEN_SCALE;
export const DOC_ROW_GAP = ROW_GAP_BASE * SCREEN_SCALE;
/** «Правда +1» badge vertical step (было 16). */
const TRUTH_STEP_BASE = 16;
export const DOC_TRUTH_STEP = TRUTH_STEP_BASE * SCREEN_SCALE;

/** Truth badge border: 1 px line, frame offsets −2, width +8, height +4 (× SCREEN_SCALE). */
export const DOC_TRUTH_BORDER_W = SCREEN_SCALE;
export const DOC_TRUTH_BORDER_PAD = 2 * SCREEN_SCALE;
export const DOC_TRUTH_BORDER_EXTRA_W = 8 * SCREEN_SCALE;
export const DOC_TRUTH_BORDER_EXTRA_H = 4 * SCREEN_SCALE;

/** Close button height, text inset and hint offset (было 22, 6, 6, 26). */
const CLOSE_H_BASE = 22;
const CLOSE_INSET_BASE = 6;
const CLOSE_HINT_OFFSET_BASE = 26;
export const CLOSE_H = CLOSE_H_BASE * SCREEN_SCALE;
export const CLOSE_TEXT_INSET_X = CLOSE_INSET_BASE * SCREEN_SCALE;
export const CLOSE_TEXT_INSET_Y = CLOSE_INSET_BASE * SCREEN_SCALE;
export const CLOSE_HINT_OFFSET_Y = CLOSE_HINT_OFFSET_BASE * SCREEN_SCALE;

/** Tutorial hint sits below the document image, aligned with its left edge. */
export const DOC_HINT_GAP = 2 * SCREEN_SCALE;

// Palette kept from the original DocumentScene; background reuses the render config.
export const DOC_BACKGROUND = RENDER_CONFIG.backgroundColor;
export const DOC_BACKDROP_FILL = 0x0e1116;
export const DOC_BACKDROP_ALPHA = 0.72;
export const DOC_PANEL_FILL = 0x1c232b;
export const DOC_PANEL_ALPHA = 0.98;
export const DOC_NOTE_FALLBACK_FILL = 0xe6dcc4;
export const DOC_FRESCO_FALLBACK_FILL = 0x2a211c;
export const DOC_NOTE_TEXT_COLOR = '#2a211c';
export const DOC_SCROLLBAR_FILL = 0x9aa394;
export const DOC_TRUTH_BORDER_COLOR = 0xd9b36a;
export const DOC_TRUTH_BORDER_ALPHA = 0.9;

/** i18n keys and caption key shape used by DocumentScene. */
export const DOC_I18N = {
  noteType: 'ui.document_note',
  frescoType: 'ui.document_fresco',
  added: 'ui.document_added',
  truth: 'ui.truth_plus',
  close: 'ui.close',
  applyHint: 'ui.apply_hint',
  captionPrefix: 'note.',
  captionSuffix: '.caption',
} as const;

/** Revealed fresco texture overrides (flash-revealed art for fresco_02/04/07). */
export const FRESCO_REVEALED_IMAGES: Readonly<Record<string, string>> = {
  fresco_02: 'fresco_02_revealed',
  fresco_04: 'fresco_04_revealed',
  fresco_07: 'fresco_07_revealed',
};
