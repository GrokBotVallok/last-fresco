import { SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * QTE overlay geometry at the screen layer scale (#49).
 * Every coordinate, panel size, padding and font size is the 480×270 prototype
 * value from план-х16.md «Экран, ×4» multiplied by SCREEN_SCALE (×4) for 1920×1080.
 */
const px = (base: number): number => base * SCREEN_SCALE;

/** Milliseconds in one second: converts QTE `left` ms to the "0,0" timer display. */
export const MS_PER_SECOND = 1000;

export const QTE_LAYOUT = {
  /** Full-screen dimming overlay over the battle/scene (#49; base alpha kept). */
  overlayAlpha: 0.4,
  /** Center panel: base inset 160, y 78, height 116, inner padding 16 → ×4 (#49). */
  panel: {
    horizontalInset: px(160),
    y: px(78),
    height: px(116),
    paddingX: px(16),
  },
  /** Title (base y 88, font 14) and instruction (base y 108, font 8) → ×4 (#49). */
  title: {
    y: px(88),
    size: px(14),
  },
  instruction: {
    y: px(108),
    size: px(8),
  },
  /** Timer label (base y 130, font 8, right inset 16) → ×4 (#49). */
  timer: {
    y: px(130),
    size: px(8),
    rightInset: px(16),
  },
  /** QTE progress bar: base y 132, height 10, right inset 60, low-ratio 0.3 → ×4 (#49). */
  bar: {
    y: px(132),
    rightInset: px(60),
    height: px(10),
    lowRatio: 0.3,
  },
  /** Key hint and touch/press target (base y 170, font 10, zone 140×22 at y 166) → ×4 (#49). */
  keys: {
    xOffset: px(16),
    y: px(170),
    size: px(10),
    depth: 5,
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
  /** Tutorial hint line (base y 183, font 8) → ×4 (#49). */
  hint: {
    y: px(183),
    size: px(8),
  },
  /** Success/failure banner (base y 152, font 16) → ×4 (#49). */
  banner: {
    x: SCREEN_W / 2,
    y: px(152),
    size: px(16),
  },
  /** Delay before resolving the QTE after success/failure (prototype 250 ms, #49). */
  completionDelayMs: 250,
  /** Accessibility caption between instruction and timer (#84): base y 120, font 8 → ×4. */
  caption: {
    y: px(120),
    size: px(8),
  },
} as const;

/** Prototype QTE colors (not scaled): dimmed backdrop, normal and low-time bar (#49). */
export const QTE_COLORS = {
  backdrop: 0x0e1116,
  backdropCss: '#0e1116',
  bar: 0xd9b36a,
  lowBar: 0xd9433a,
} as const;
