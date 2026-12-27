import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

const px = (base: number): number => base * SCREEN_SCALE;

/** Minimal Z5 rhythm puzzle overlay. Visual beat track is ticket T7 (#133). */
export const RHYTHM_LAYOUT = {
  backdropAlpha: 0.88,
  panel: {
    x: px(50),
    y: px(40),
    width: SCREEN_W - px(100),
    height: SCREEN_H - px(80),
    alpha: 0.98,
  },
  title: { x: SCREEN_W / 2, y: px(54), size: px(14), width: SCREEN_W - px(140) },
  body: { x: SCREEN_W / 2, y: px(80), size: px(10), width: SCREEN_W - px(160) },
  status: { x: SCREEN_W / 2, y: px(120), size: px(10), width: SCREEN_W - px(160) },
  taps: { x: SCREEN_W / 2, y: px(146), size: px(9) },
  attempts: { x: SCREEN_W / 2, y: px(166), size: px(8) },
  actions: {
    tapY: px(196),
    recordedY: px(216),
    cancelY: px(236),
    size: px(10),
    zoneWidth: px(220),
    zoneHeight: px(18),
  },
} as const;
