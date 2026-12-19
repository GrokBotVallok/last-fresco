import { HUD_H, HUD_Y, SCREEN_SCALE, SCREEN_W, TOP_BAR_H } from '../core/constants';

/**
 * UIScene geometry for the 1920×1080 screen layer (#42, #48).
 * Every value is the 480×270 base layout from план-х16.md «Экран, ×4» multiplied by SCREEN_SCALE:
 * top bar 30→120, HUD 46→184 at y 224→896, fonts 8–9→32–36,
 * portraits 18×24→72×96 (top bar) and 32×40→128×160 (dialog, fits 184 px strip).
 * The only literals below are the historical 480×270 base dimensions they scale from.
 */
const s = (base: number): number => base * SCREEN_SCALE;

/**
 * Bottom-bar hint column (#66): starts at the 8 px base inset and stops short of
 * the I/J key chips so a wrapped tutorial line can never touch their labels or zones.
 */
const HINT_X = s(8);
/** Gap between the hint column and the key-chip click zones (480×270 base 8 px, #66). */
const CHIP_COLUMN_GAP = s(8);
/** Left edge of the I/J chip click zones (480×270 base: 480 − 154 = 326 px, #48). */
const CHIP_ZONE_X = SCREEN_W - s(154);
/** Text column width available to the bottom-bar hints (#66). */
const HINT_TEXT_WIDTH = CHIP_ZONE_X - CHIP_COLUMN_GAP - HINT_X;
/**
 * Conservative height of one 8 px base font line (base 10 px): two tutorial lines
 * starting at y = HUD_Y + s(23) still fit the 46 px base HUD strip (#66).
 */
const HINT_LINE_HEIGHT = s(10);
/** Wrapped lines reserved for the tutorial strip (content hints fit in two at HINT_TEXT_WIDTH). */
const HINT_MAX_LINES = 2;

export const HUD_LAYOUT = {
  /** Explore toast under the top bar (03 §3.4). */
  toast: {
    x: SCREEN_W / 2,
    y: s(34),
    size: s(9),
    width: SCREEN_W - s(160),
  },
  topBar: {
    x: 0,
    y: 0,
    width: SCREEN_W,
    height: TOP_BAR_H,
    alpha: 0.8,
    title: { x: s(6), y: s(3), size: s(9) },
    room: { right: s(6), y: s(3), size: s(9) },
    member: {
      startX: s(6),
      stepX: s(98),
      portraitY: s(14),
      portraitW: s(18),
      portraitH: s(24),
      nameOffsetX: s(21),
      nameOffsetY: s(-1),
      nameSize: s(8),
      hpBarOffsetX: s(21),
      hpBarOffsetY: s(10),
      hpBarW: s(24),
      hpBarH: s(3),
      hpOffsetX: s(48),
      hpOffsetY: s(8),
      hpSize: s(8),
      warningOffsetX: s(78),
      warningOffsetY: s(7),
      warningSize: s(9),
    },
    switchChip: {
      x: SCREEN_W / 2 + s(60),
      y: s(17),
      size: s(8),
      zonePadX: s(4),
      zonePadY: s(2),
      zoneHeight: s(14),
    },
  },
  bottomBar: {
    x: 0,
    y: HUD_Y,
    width: SCREEN_W,
    height: HUD_H,
    alpha: 0.95,
    hint: {
      x: HINT_X,
      y: HUD_Y + s(7),
      size: s(9),
      width: s(300),
    },
    hintZone: {
      x: s(4),
      y: HUD_Y + s(2),
      width: s(306),
      height: s(26),
    },
    tutorial: {
      x: HINT_X,
      y: HUD_Y + s(23),
      size: s(8),
      width: HINT_TEXT_WIDTH,
      lineHeight: HINT_LINE_HEIGHT,
      maxLines: HINT_MAX_LINES,
    },
    inventoryChip: {
      x: SCREEN_W - s(150),
      y: HUD_Y + s(22),
      size: s(8),
      width: s(70),
      zone: {
        x: CHIP_ZONE_X,
        y: HUD_Y + s(18),
        width: s(72),
        height: s(22),
      },
    },
    journalChip: {
      x: SCREEN_W - s(74),
      y: HUD_Y + s(22),
      size: s(8),
      width: s(68),
      zone: {
        x: SCREEN_W - s(78),
        y: HUD_Y + s(18),
        width: s(74),
        height: s(22),
      },
    },
  },
  longAction: {
    alpha: 0.96,
    label: { x: s(8), y: HUD_Y + s(5), size: s(9), width: s(300) },
    bar: { x: s(8), y: HUD_Y + s(20), width: s(120), height: s(6) },
    time: { x: s(136), y: HUD_Y + s(18), size: s(8) },
    cancel: { x: s(198), y: HUD_Y + s(18), size: s(8) },
    warning: { x: s(8), y: HUD_Y + s(31), size: s(8) },
    hint: {
      panelX: s(8),
      panelY: HUD_Y - s(18),
      panelWidth: s(340),
      panelHeight: s(16),
      textX: s(12),
      textY: HUD_Y - s(14),
      size: s(8),
      textWidth: s(332),
    },
  },
  dialog: {
    alpha: 0.97,
    x: s(4),
    y: HUD_Y,
    width: SCREEN_W - s(8),
    height: HUD_H,
    right: SCREEN_W,
    portrait: {
      x: s(12),
      y: HUD_Y + s(3),
      width: s(32),
      height: s(40),
    },
    textX: s(12),
    textWithPortraitX: s(50),
    speakerY: HUD_Y + s(3),
    bodyY: HUD_Y + s(14),
    bodyNoSpeakerY: HUD_Y + s(6),
    speakerSize: s(9),
    bodySize: s(9),
    rightPadding: s(16),
    next: {
      right: s(10),
      y: HUD_Y + HUD_H - s(12),
      size: s(8),
    },
    zone: {
      x: s(4),
      y: HUD_Y,
      width: SCREEN_W - s(8),
      height: HUD_H,
    },
  },
};

/** UIScene redraw throttles (timings from the 480×270 prototype, preserved in #48). */
export const UI_TIMINGS = {
  longActionRedrawMs: 100,
  dialogRedrawMs: 50,
};
