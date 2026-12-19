/** Shared title-screen panel geometry and layout math (03 §2.1, §4.1). */

export const TITLE_PANEL = { x: 84, y: 18, w: 312, h: 234 } as const;
export const TITLE_PANEL_BOTTOM = TITLE_PANEL.y + TITLE_PANEL.h;
/** Title backdrop map layers are dimmed so the menu panel stays readable (TitleScene). */
export const TITLE_BACKDROP_ALPHA = 0.45;
const PANEL_PADDING = 6;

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
  const headerBottom = input.headerBottom ?? 72;
  const introHeight = Math.max(0, input.introHeight ?? 0);
  const noteHeight = Math.max(0, input.noteHeight ?? 0);
  const rowCount = Math.max(0, input.rowCount);
  const contentBottom = TITLE_PANEL_BOTTOM - PANEL_PADDING;
  const footerY = contentBottom - Math.max(0, input.footerHeight);
  const noteY = noteHeight > 0 ? footerY - 4 - noteHeight : null;
  const noteTop = noteY !== null ? noteY : footerY - 4;
  const introY = headerBottom + 4;
  const introBottom = introY + introHeight;
  const rowsMin = introBottom + 8;
  const rowsMax = noteTop - 6;
  const available = Math.max(0, rowsMax - rowsMin);

  let rowSize = rowCount > 5 ? 9 : 11;
  let rowHeight = rowSize + 5;
  let rowStep = rowCount > 1 ? Math.min(22, Math.floor((available - rowHeight) / (rowCount - 1))) : 22;
  if (rowCount > 1 && rowStep < rowHeight) {
    rowSize = 9;
    rowHeight = 14;
    rowStep = Math.min(19, Math.floor((available - rowHeight) / (rowCount - 1)));
  }
  if (rowCount > 1 && rowStep < rowHeight) {
    rowSize = 8;
    rowHeight = 12;
    rowStep = Math.max(10, Math.floor((available - rowHeight) / (rowCount - 1)));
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
