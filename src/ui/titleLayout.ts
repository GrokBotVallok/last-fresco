import { MAP_H, MAP_W, SCREEN_H, SCREEN_SCALE, SCREEN_W, WORLD_TILE } from '../core/constants';

/**
 * Shared title-screen panel geometry, scene layout and layout math (03 §2.1, §4.1).
 * All measurements are the 480×270 base values multiplied by SCREEN_SCALE (×4)
 * for the 1920×1080 screen layer (#51, план-х16.md «Экран, ×4»).
 */
const px = (base: number): number => base * SCREEN_SCALE;

/** Title backdrop map layers are dimmed so the menu panel stays readable (TitleScene). */
export const TITLE_BACKDROP_ALPHA = 0.45;

/** Base panel 84,18,312×234 scaled ×4. */
export const TITLE_PANEL = { x: px(84), y: px(18), w: px(312), h: px(234) } as const;
export const TITLE_PANEL_BOTTOM = TITLE_PANEL.y + TITLE_PANEL.h;

/**
 * World-scale tilemap backdrop view (#43, tile 256 px): the 30×14 start room is
 * 7680×3584 world px, so the screen shows its centre crop behind the veil.
 */
export const TITLE_BACKDROP_VIEW = {
  offsetX: -(MAP_W * WORLD_TILE - SCREEN_W) / 2,
  offsetY: -(MAP_H * WORLD_TILE - SCREEN_H) / 2,
} as const;

export const TITLE_LAYOUT = {
  backdropAlpha: TITLE_BACKDROP_ALPHA,
  veilAlpha: 0.66,
  panelAlpha: 0.92,
  title: { x: SCREEN_W / 2, y: px(28), size: px(22) },
  subtitle: { x: SCREEN_W / 2, y: px(58), size: px(10), width: px(280) },
  footer: { x: SCREEN_W / 2, size: px(8), width: px(280) },
  version: { rightInset: px(8), bottomInset: px(12), size: px(8) },
  intro: {
    x: SCREEN_W / 2,
    width: px(272),
    sizes: {
      confirmNew: px(9),
      confirmDelete: px(10),
      confirmLoad: px(9),
      slot: px(9),
      importSlot: px(10),
    },
  },
  note: { x: SCREEN_W / 2, size: px(8), width: px(280) },
  row: {
    x: px(96),
    width: px(288),
    widthGap: px(8),
    zoneOffsetY: px(-1),
    controlsY: px(206),
    controlsHeight: px(16),
    controlsSize: px(9),
  },
  controls: {
    title: { x: px(104), y: px(80), size: px(12) },
    list: { x: px(104), firstY: px(94), stepY: px(11), size: px(8), width: px(280) },
    footerY: px(246),
  },
} as const;

/** Layout math gaps and row tolerances, all ×4 from the 480×270 base. */
const TITLE_MATH = {
  panelPadding: px(6),
  headerBottom: px(72),
  introGap: px(4),
  introRowsGap: px(8),
  footerGap: px(4),
  rowsMaxGap: px(6),
  rowSizes: { wide: px(11), dense: px(9), compact: px(8) },
  rowHeights: { widePad: px(5), dense: px(14), compact: px(12) },
  rowSteps: { max: px(22), dense: px(19), compactMin: px(10) },
} as const;

export interface TitleLayoutInput {
  /** Height of the page intro/confirmation text (0 when absent). */
  introHeight?: number;
  rowCount: number;
  /** Height of the note/toast text (0 when absent). */
  noteHeight?: number;
  /** Height of the storage warning footer. */
  footerHeight: number;
  /** Bottom of the title/subtitle header; intro starts below it. */
  headerBottom?: number;
}

export interface TitleLayout {
  introY: number;
  rowsTop: number;
  rowStep: number;
  rowSize: number;
  rowHeight: number;
  rowsBottom: number;
  noteY: number | null;
  footerY: number;
  contentBottom: number;
  fits: boolean;
}

export function titleLayout(input: TitleLayoutInput): TitleLayout {
  const headerBottom = input.headerBottom ?? TITLE_MATH.headerBottom;
  const introHeight = Math.max(0, input.introHeight ?? 0);
  const noteHeight = Math.max(0, input.noteHeight ?? 0);
  const rowCount = Math.max(0, input.rowCount);
  const contentBottom = TITLE_PANEL_BOTTOM - TITLE_MATH.panelPadding;
  const footerY = contentBottom - Math.max(0, input.footerHeight);
  const noteY = noteHeight > 0 ? footerY - TITLE_MATH.footerGap - noteHeight : null;
  const noteTop = noteY !== null ? noteY : footerY - TITLE_MATH.footerGap;
  const introY = headerBottom + TITLE_MATH.introGap;
  const introBottom = introY + introHeight;
  const rowsMin = introBottom + TITLE_MATH.introRowsGap;
  const rowsMax = noteTop - TITLE_MATH.rowsMaxGap;
  const available = Math.max(0, rowsMax - rowsMin);

  let rowSize = rowCount > 5 ? TITLE_MATH.rowSizes.dense : TITLE_MATH.rowSizes.wide;
  let rowHeight = rowSize + TITLE_MATH.rowHeights.widePad;
  let rowStep =
    rowCount > 1
      ? Math.min(TITLE_MATH.rowSteps.max, Math.floor((available - rowHeight) / (rowCount - 1)))
      : TITLE_MATH.rowSteps.max;
  if (rowCount > 1 && rowStep < rowHeight) {
    rowSize = TITLE_MATH.rowSizes.dense;
    rowHeight = TITLE_MATH.rowHeights.dense;
    rowStep = Math.min(TITLE_MATH.rowSteps.dense, Math.floor((available - rowHeight) / (rowCount - 1)));
  }
  if (rowCount > 1 && rowStep < rowHeight) {
    rowSize = TITLE_MATH.rowSizes.compact;
    rowHeight = TITLE_MATH.rowHeights.compact;
    rowStep = Math.max(TITLE_MATH.rowSteps.compactMin, Math.floor((available - rowHeight) / (rowCount - 1)));
  }
  if (rowCount <= 1) rowStep = rowHeight;

  const rowsTotal = rowCount > 0 ? (rowCount - 1) * rowStep + rowHeight : 0;
  const slack = Math.max(0, available - rowsTotal);
  const rowsTop = rowCount > 0 ? rowsMin + Math.floor(slack / 2) : rowsMin;
  const rowsBottom = rowsTop + rowsTotal;
  return {
    introY,
    rowsTop,
    rowStep,
    rowSize,
    rowHeight,
    rowsBottom,
    noteY,
    footerY,
    contentBottom,
    fits: rowsTotal <= available && rowsBottom <= rowsMax && footerY >= 0,
  };
}
