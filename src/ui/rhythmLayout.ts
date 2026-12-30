import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * Z5 rhythm puzzle overlay geometry at the ×4 screen layer.
 * Values are the 480×270 base layout × SCREEN_SCALE, plus the T7 visual track
 * (docs/DESIGN-T7-rhythm.md §3): rail 1 px = 1 ms, three interval rows.
 */
const px = (base: number): number => base * SCREEN_SCALE;

const TRACK_RAIL_X = px(90);
const TRACK_RAIL_W = px(260);
const TRACK_MS_PER_PX = 1;
/** Interval wider than the rail is clamped to this many ms and marks `TRACK_OVERFLOW_MARK`. */
const TRACK_CAPACITY_MS = TRACK_RAIL_W / TRACK_MS_PER_PX;
const TRACK_BAND_H = px(8);
const TRACK_DELTA_X = TRACK_RAIL_X + TRACK_RAIL_W + px(4);

/** Non-colour verdict markers of the track (docs/DESIGN-T7-rhythm.md §4; precedent `LIE_MARKER`). */
export const TRACK_HIT_MARK = '✓';
export const TRACK_MISS_MARK = '✗';
export const TRACK_OVERFLOW_MARK = '»';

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
  body: { x: SCREEN_W / 2, y: px(76), size: px(10), width: SCREEN_W - px(160) },
  /**
   * Visual track (docs/DESIGN-T7-rhythm.md §3.2): three interval rows on a
   * 1 px = 1 ms rail (360..1400). Rows are 448 / 508 / 568; the band is the
   * tolerance slot, the bar the tapped interval.
   */
  track: {
    x: px(60),
    y: px(100),
    width: SCREEN_W - px(120),
    height: px(54),
    railX: TRACK_RAIL_X,
    railW: TRACK_RAIL_W,
    msPerPx: TRACK_MS_PER_PX,
    capacityMs: TRACK_CAPACITY_MS,
    rowOffsetY: px(12),
    rowStepY: px(15),
    barHeight: px(6),
    bandHeight: TRACK_BAND_H,
    label: { x: px(62), width: px(24), size: px(9) },
    delta: { x: TRACK_DELTA_X, width: px(60), size: px(8) },
    legend: { x: TRACK_DELTA_X, y: px(101), width: px(60), size: px(8) },
    originTick: { x: TRACK_RAIL_X, width: px(1), height: TRACK_BAND_H },
    /** Target ("норма") gold tick drawn at railX + targetMs (§3.2). */
    target: { tickWidth: px(1), offsetY: px(2), size: px(8), width: px(30) },
    /** Reserved width of the verdict marker so it never crosses the delta column (§3.2). */
    marker: { reserve: px(12), gap: px(1) },
  },
  status: { x: SCREEN_W / 2, y: px(162), size: px(10), width: SCREEN_W - px(160) },
  taps: { x: SCREEN_W / 2, y: px(179), size: px(9) },
  attempts: { x: SCREEN_W / 2, y: px(194), size: px(8) },
  /**
   * Actions on one bottom row (§3.3): three 480 px zones centred at 480/960/1440,
   * zones 240..720 / 720..1200 / 1200..1680 (panel 200..1720, bottom 912 < 920).
   * `recorded` is drawn only when the dictaphone is available; positions are fixed.
   */
  actions: {
    y: px(212),
    firstX: px(120),
    stepX: px(120),
    width: px(120),
    size: px(10),
    zoneWidth: px(120),
    zoneHeight: px(18),
    zoneOffsetX: px(60),
    zoneOffsetY: px(2),
    slots: [
      { id: 'tap', label: 'rhythm.tap' },
      { id: 'recorded', label: 'rhythm.recorded' },
      { id: 'cancel', label: 'rhythm.cancel' },
    ],
  },
  /** Explicit line heights of the vertical stack (§3.1); never font metrics. */
  lineH: {
    title: px(17),
    body: px(12),
    status: px(12),
    taps: px(11),
    attempts: px(10),
    actions: px(12),
  },
} as const;
