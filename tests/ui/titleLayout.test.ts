import { describe, expect, it } from 'vitest';
import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../../src/core/constants';
import { TITLE_LAYOUT, TITLE_PANEL, TITLE_PANEL_BOTTOM, titleLayout } from '../../src/ui/titleLayout';

const px = (base: number): number => base * SCREEN_SCALE;

describe('title screen layout ×4 (#51)', () => {
  it('scales the panel, header and fonts ×4 inside 1920×1080', () => {
    expect(TITLE_PANEL).toEqual({
      x: 84 * SCREEN_SCALE,
      y: 18 * SCREEN_SCALE,
      w: 312 * SCREEN_SCALE,
      h: 234 * SCREEN_SCALE,
    });
    expect(TITLE_PANEL.x).toBeGreaterThanOrEqual(0);
    expect(TITLE_PANEL.y).toBeGreaterThanOrEqual(0);
    expect(TITLE_PANEL.x + TITLE_PANEL.w).toBeLessThanOrEqual(SCREEN_W);
    expect(TITLE_PANEL_BOTTOM).toBeLessThanOrEqual(SCREEN_H);
    expect(TITLE_LAYOUT.title.size).toBe(22 * SCREEN_SCALE);
    expect(TITLE_LAYOUT.subtitle.size).toBe(10 * SCREEN_SCALE);
    expect(TITLE_LAYOUT.footer.size).toBe(8 * SCREEN_SCALE);
    expect(TITLE_LAYOUT.version.size).toBe(8 * SCREEN_SCALE);
    for (const size of [
      TITLE_LAYOUT.title.size,
      TITLE_LAYOUT.subtitle.size,
      TITLE_LAYOUT.footer.size,
      TITLE_LAYOUT.version.size,
      TITLE_LAYOUT.controls.title.size,
      TITLE_LAYOUT.controls.list.size,
      TITLE_LAYOUT.row.controlsSize,
    ]) {
      expect(size).toBeGreaterThanOrEqual(32);
      expect(size).toBeLessThanOrEqual(96);
    }
  });

  it('fits the root menu with no intro or note', () => {
    const layout = titleLayout({ rowCount: 6, footerHeight: px(22) });
    expect(layout.fits).toBe(true);
    expect(layout.rowsTop).toBeGreaterThanOrEqual(px(84));
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.contentBottom);
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.footerY);
    expect(layout.rowSize).toBeGreaterThanOrEqual(px(8));
  });

  it('keeps a 5-row slot page above a long note and inside the panel', () => {
    const layout = titleLayout({ introHeight: px(24), rowCount: 5, noteHeight: px(30), footerHeight: px(24) });
    expect(layout.fits).toBe(true);
    expect(layout.noteY).not.toBeNull();
    expect(layout.rowsBottom).toBeLessThanOrEqual((layout.noteY ?? 0) - px(6));
    expect(layout.rowsBottom).toBeLessThanOrEqual(TITLE_PANEL_BOTTOM - px(6));
    expect(layout.footerY).toBeGreaterThanOrEqual(layout.rowsBottom);
  });

  it('keeps the import slot page (4 rows) above a multi-line error note', () => {
    const layout = titleLayout({ introHeight: px(12), rowCount: 4, noteHeight: px(30), footerHeight: px(22) });
    expect(layout.fits).toBe(true);
    expect(layout.rowsBottom).toBeLessThanOrEqual((layout.noteY ?? 0) - px(6));
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.contentBottom);
  });

  it('keeps the long confirmation intro above the buttons', () => {
    const layout = titleLayout({ introHeight: px(40), rowCount: 2, noteHeight: 0, footerHeight: px(22) });
    expect(layout.fits).toBe(true);
    expect(layout.rowsTop).toBeGreaterThanOrEqual(layout.introY + px(40) + px(8));
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.footerY - px(4));
  });

  it('never places the note under the footer or rows outside the panel', () => {
    for (const rowCount of [2, 4, 5, 6]) {
      for (const introHeight of [0, px(12), px(24), px(40)]) {
        for (const noteHeight of [0, px(12), px(24), px(30)]) {
          const layout = titleLayout({ introHeight, rowCount, noteHeight, footerHeight: px(24) });
          expect(layout.footerY).toBeGreaterThanOrEqual(0);
          expect(layout.rowSize).toBeGreaterThanOrEqual(px(8));
          if (layout.noteY !== null) {
            expect(layout.noteY + noteHeight).toBeLessThanOrEqual(layout.footerY - px(4));
          }
          if (layout.fits) {
            expect(layout.rowsTop).toBeGreaterThanOrEqual(layout.introY + introHeight + px(8));
            expect(layout.rowsBottom).toBeLessThanOrEqual(layout.contentBottom);
          }
        }
      }
    }
  });
});
