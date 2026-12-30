import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * Ending screen geometry at the ×4 screen layer (1920×1080, #51).
 * Every value is the 480×270 base layout from EndingScene × SCREEN_SCALE.
 */
const px = (base: number): number => base * SCREEN_SCALE;
const CONTENT_X = px(28);
const CONTENT_W = SCREEN_W - px(56);

/**
 * Explicit line heights of the epilogue step (T4 #130, docs/DESIGN-T4-epilogues.md §4).
 * Geometry is verified arithmetically against these constants, never against font metrics.
 */
export const EPILOGUE_LINE_H = {
  title: px(15),
  lead: px(11),
  name: px(12),
  text: px(10),
} as const;

/** Fate paragraphs rendered per card: `p1` and `p2` (§3). */
export const EPILOGUE_MAX_LINES = 2;

/** Root-page footer rows: `enter`/`open` + menu + load (§4.6). */
export const ENDING_BUTTON_ROWS = 3;

/** Epilogue card internals: name row and the gap before the fate text (§4.3). */
const EPILOGUE_NAME_Y = px(50);
const EPILOGUE_CARD_GAP_Y = px(2);

export const ENDING_LAYOUT = {
  backgroundAlpha: 1,
  panel: {
    x: px(14),
    y: px(10),
    width: SCREEN_W - px(28),
    height: SCREEN_H - px(20),
    alpha: 0.98,
  },
  root: {
    title: { x: CONTENT_X, y: px(22), size: px(18), width: CONTENT_W },
    subtitle: { x: CONTENT_X, y: px(48), size: px(12), width: CONTENT_W },
    body: { x: CONTENT_X, firstY: px(66), size: px(9), width: CONTENT_W, gapY: px(4) },
    stats: {
      x: CONTENT_X,
      firstY: px(100),
      stepY: px(13),
      size: px(8),
      width: CONTENT_W,
      mutedIndex: 4,
      /** Full mode drops the prototype "/ 3" line, so the died row moves up by one. */
      mutedIndexFull: 3,
    },
    /**
     * Three footer rows (T4 #130 §4.6): the old two-row step (firstX 140, stepX 160,
     * zoneOffsetX 75) does not fit a third label inside the panel.
     */
    buttons: {
      firstX: px(120),
      stepX: px(120),
      y: px(232),
      size: px(10),
      width: px(120),
      zoneOffsetX: px(60),
      zoneOffsetY: px(2),
      zoneWidth: px(120),
      zoneHeight: px(18),
    },
  },
  /**
   * Epilogue step of the root page (T4 #130 §4.1–§4.3): the wall of the five.
   * Vertical stack: title 80..140, lead 152..196, grid 200..916 (< button zones 920).
   */
  epilogue: {
    title: { x: CONTENT_X, y: px(20), size: px(12), width: CONTENT_W, lineH: EPILOGUE_LINE_H.title },
    lead: { x: CONTENT_X, y: px(38), size: px(9), width: CONTENT_W, lineH: EPILOGUE_LINE_H.lead },
    /** 3 + 2 cards: 3×528 + 2×56 = 1696 = CONTENT_W. */
    grid: {
      cols: 3,
      rows: 2,
      cardW: px(132),
      cardH: px(87),
      gapX: px(14),
      gapY: px(5),
      firstX: CONTENT_X,
      firstY: px(50),
      /** Shorter second row is centred: (CONTENT_W − (2×cardW + gapX)) / 2 = 292. */
      row2OffsetX: px(73),
    },
    card: {
      /** Portrait 192×192 centred horizontally and pinned to the card top. */
      portrait: { offsetX: px(42), offsetY: 0, size: px(48) },
      name: {
        offsetX: px(4),
        offsetY: EPILOGUE_NAME_Y,
        size: px(10),
        width: px(124),
        lineH: EPILOGUE_LINE_H.name,
      },
      /** Fate text: `name.offsetY + name.lineH + gapY` = 256; two lines end at 344 ≤ 348. */
      text: {
        offsetX: px(4),
        offsetY: EPILOGUE_NAME_Y + EPILOGUE_LINE_H.name + EPILOGUE_CARD_GAP_Y,
        size: px(8),
        width: px(124),
        lineH: EPILOGUE_LINE_H.text,
        gapY: EPILOGUE_CARD_GAP_Y,
        maxLines: EPILOGUE_MAX_LINES,
      },
    },
  },
  load: {
    heading: { x: SCREEN_W / 2, y: px(46), size: px(10) },
    rows: {
      x: px(40),
      firstY: px(70),
      stepY: px(22),
      size: px(9),
      width: SCREEN_W - px(80),
      zoneX: px(30),
      zoneOffsetY: px(2),
      zoneWidth: SCREEN_W - px(60),
      zoneHeight: px(20),
    },
  },
  confirm: {
    text: { x: CONTENT_X, y: px(60), size: px(10), width: CONTENT_W },
  },
  note: {
    x: SCREEN_W / 2,
    bottomInset: px(24),
    size: px(8),
    width: SCREEN_W - px(60),
  },
} as const;
