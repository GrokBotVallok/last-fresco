import { SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * QTE overlay geometry at the screen layer scale (#49).
 * Base 480×270 coordinates are multiplied by SCREEN_SCALE (×4) for 1920×1080.
 */
const px = (base: number): number => base * SCREEN_SCALE;

export const QTE_LAYOUT = {
  overlayAlpha: 0.4,
  panel: {
    horizontalInset: px(160),
    y: px(78),
    height: px(116),
    paddingX: px(16),
  },
  title: {
    y: px(88),
    size: px(14),
  },
  instruction: {
    y: px(108),
    size: px(8),
  },
  timer: {
    y: px(130),
    size: px(8),
    rightInset: px(16),
  },
  bar: {
    y: px(132),
    rightInset: px(60),
    height: px(10),
    lowRatio: 0.3,
  },
  keys: {
    xOffset: px(16),
    y: px(170),
    size: px(10),
  },
  press: {
    x: SCREEN_W / 2,
    y: px(170),
    size: px(10),
    zoneOffsetX: px(70),
    zoneY: px(166),
    zoneWidth: px(140),
    zoneHeight: px(22),
  },
  hint: {
    y: px(183),
    size: px(8),
  },
  banner: {
    x: SCREEN_W / 2,
    y: px(152),
    size: px(16),
  },
  completionDelayMs: 250,
} as const;

export const QTE_COLORS = {
  backdrop: 0x0e1116,
  bar: 0xd9b36a,
  lowBar: 0xd9433a,
} as const;
