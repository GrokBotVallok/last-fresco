import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * Ending screen geometry at the ×4 screen layer (1920×1080, #51).
 * Every value is the 480×270 base layout from EndingScene × SCREEN_SCALE.
 */
const px = (base: number): number => base * SCREEN_SCALE;
const CONTENT_X = px(28);
const CONTENT_W = SCREEN_W - px(56);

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
    buttons: {
      firstX: px(140),
      stepX: px(160),
      y: px(232),
      size: px(10),
      width: px(150),
      zoneOffsetX: px(75),
      zoneOffsetY: px(2),
      zoneWidth: px(150),
      zoneHeight: px(18),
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
