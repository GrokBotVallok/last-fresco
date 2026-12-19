import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * 18+ warning screen geometry at the ×4 screen layer (1920×1080, #51).
 * Every value is the 480×270 base layout from WarningScene × SCREEN_SCALE.
 */
const px = (base: number): number => base * SCREEN_SCALE;

export const WARNING_LAYOUT = {
  backgroundAlpha: 1,
  panel: {
    x: px(40),
    y: px(24),
    width: SCREEN_W - px(80),
    height: SCREEN_H - px(48),
    alpha: 0.98,
  },
  title: { x: SCREEN_W / 2, y: px(40), size: px(22) },
  body: {
    x: SCREEN_W / 2,
    y: px(84),
    size: px(9),
    width: SCREEN_W - px(120),
  },
  rows: {
    firstY: px(172),
    stepY: px(28),
    size: px(10),
    zoneOffsetX: px(120),
    zoneOffsetY: px(3),
    zoneWidth: px(240),
    zoneHeight: px(18),
    lineWidth: px(2),
    lineAlpha: 1,
  },
} as const;
