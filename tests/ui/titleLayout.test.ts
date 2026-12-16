import { describe, expect, it } from 'vitest';
import { TITLE_PANEL_BOTTOM, titleLayout } from '../../src/ui/titleLayout';

describe('title screen layout', () => {
  it('fits the root menu with no intro or note', () => {
    const layout = titleLayout({ rowCount: 6, footerHeight: 22 });
    expect(layout.fits).toBe(true);
    expect(layout.rowsTop).toBeGreaterThanOrEqual(84);
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.contentBottom);
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.footerY);
  });

  it('keeps a 5-row slot page above a long note and inside the panel', () => {
    const layout = titleLayout({ introHeight: 24, rowCount: 5, noteHeight: 30, footerHeight: 24 });
    expect(layout.fits).toBe(true);
    expect(layout.noteY).not.toBeNull();
    expect(layout.rowsBottom).toBeLessThanOrEqual((layout.noteY ?? 0) - 6);
    expect(layout.rowsBottom).toBeLessThanOrEqual(TITLE_PANEL_BOTTOM - 6);
    expect(layout.footerY).toBeGreaterThanOrEqual(layout.rowsBottom);
  });

  it('keeps the import slot page (4 rows) above a multi-line error note', () => {
    const layout = titleLayout({ introHeight: 12, rowCount: 4, noteHeight: 30, footerHeight: 22 });
    expect(layout.fits).toBe(true);
    expect(layout.rowsBottom).toBeLessThanOrEqual((layout.noteY ?? 0) - 6);
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.contentBottom);
  });

  it('keeps the long confirmation intro above the buttons', () => {
    const layout = titleLayout({ introHeight: 40, rowCount: 2, noteHeight: 0, footerHeight: 22 });
    expect(layout.fits).toBe(true);
    expect(layout.rowsTop).toBeGreaterThanOrEqual(layout.introY + 40 + 8);
    expect(layout.rowsBottom).toBeLessThanOrEqual(layout.footerY - 4);
  });

  it('never places the note under the footer or rows outside the panel', () => {
    for (const rowCount of [2, 4, 5, 6]) {
      for (const introHeight of [0, 12, 24, 40]) {
        for (const noteHeight of [0, 12, 24, 30]) {
          const layout = titleLayout({ introHeight, rowCount, noteHeight, footerHeight: 24 });
          expect(layout.footerY).toBeGreaterThanOrEqual(0);
          if (layout.noteY !== null) {
            expect(layout.noteY + noteHeight).toBeLessThanOrEqual(layout.footerY - 4);
          }
          if (layout.fits) {
            expect(layout.rowsTop).toBeGreaterThanOrEqual(layout.introY + introHeight + 8);
            expect(layout.rowsBottom).toBeLessThanOrEqual(layout.contentBottom);
          }
        }
      }
    }
  });
});
