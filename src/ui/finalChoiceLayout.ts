import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

const px = (base: number): number => base * SCREEN_SCALE;

/** Final-choice screen at ×4 (1920×1080). Esc/X cannot dismiss a required choice. */
export const FINAL_CHOICE_LAYOUT = {
  backdropAlpha: 1,
  panel: {
    x: px(40),
    y: px(36),
    width: SCREEN_W - px(80),
    height: SCREEN_H - px(72),
    alpha: 0.98,
  },
  title: { x: SCREEN_W / 2, y: px(52), size: px(14), width: SCREEN_W - px(120) },
  body: { x: SCREEN_W / 2, y: px(78), size: px(10), width: SCREEN_W - px(140) },
  options: {
    firstY: px(120),
    stepY: px(28),
    size: px(11),
    width: px(280),
    zoneWidth: px(300),
    zoneHeight: px(24),
  },
  hint: { x: SCREEN_W / 2, y: SCREEN_H - px(48), size: px(8), width: SCREEN_W - px(120) },
} as const;
