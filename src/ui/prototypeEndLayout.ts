import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * Prototype-end screen geometry at the ×4 screen layer (1920×1080, #51).
 * Every value is the 480×270 base layout from PrototypeEndScene × SCREEN_SCALE.
 */
const px = (base: number): number => base * SCREEN_SCALE;
const CONTENT_X = px(28);
const CONTENT_W = SCREEN_W - px(56);

export const PROTOTYPE_END_LAYOUT = {
  backgroundAlpha: 1,
  panel: {
    x: px(14),
    y: px(10),
    width: SCREEN_W - px(28),
    height: SCREEN_H - px(20),
    alpha: 0.98,
  },
  title: { x: SCREEN_W / 2, y: px(18), size: px(16) },
  root: {
    paragraph1: { x: CONTENT_X, y: px(42), size: px(9), width: CONTENT_W },
    paragraph2: { x: CONTENT_X, y: px(62), size: px(9), width: CONTENT_W },
    statsSize: px(9),
    columns: {
      leftX: CONTENT_X,
      rightX: px(250),
      firstY: px(92),
      rightWidth: px(200),
    },
    left: {
      timeStepY: px(16),
      truthFullOffsetY: px(11),
      truthFullSize: px(8),
      notesGapY: px(28),
      notesStepY: px(12),
      titlesSize: px(8),
      titlesWidth: px(200),
    },
    right: {
      stepY: px(16),
    },
    rows: {
      firstX: px(120),
      stepX: px(140),
      y: px(232),
      size: px(10),
      width: px(120),
      zoneOffsetX: px(60),
      zoneOffsetY: px(2),
      zoneWidth: px(120),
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
