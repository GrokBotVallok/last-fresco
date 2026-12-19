import { describe, expect, it } from 'vitest';
import { SCREEN_W } from '../../src/core/constants';
import {
  CLOSE_H,
  CLOSE_HINT_OFFSET_Y,
  DOC_BODY_SIZE,
  DOC_CLOSE_SIZE,
  DOC_HINT_GAP,
  DOC_LABEL_SIZE,
  DOC_LINE_H,
  DOC_PANEL_H,
  DOC_PANEL_W,
  DOC_PANEL_X,
  DOC_PANEL_Y,
  FRESCO_BLOCK_W,
  FRESCO_COLUMN_W,
  FRESCO_COLUMN_X,
  FRESCO_H,
  FRESCO_W,
  FRESCO_X,
  FRESCO_Y,
  NOTE_BLOCK_W,
  NOTE_COLUMN_W,
  NOTE_COLUMN_X,
  NOTE_H,
  NOTE_W,
  NOTE_X,
  NOTE_Y,
  SCROLLBAR_W,
} from '../../src/documentConfig';

describe('DocumentScene layout config (#50)', () => {
  it('keeps the ×4 document sizes and fits centred blocks and controls inside the panel', () => {
    expect(NOTE_W).toBe(640);
    expect(NOTE_H).toBe(800);
    expect(FRESCO_W).toBe(1280);
    expect(FRESCO_H).toBe(720);
    expect(DOC_LABEL_SIZE).toBe(32);
    expect(DOC_CLOSE_SIZE).toBe(36);
    expect(DOC_BODY_SIZE).toBe(40);
    expect(DOC_LINE_H).toBe(48);
    expect(SCROLLBAR_W).toBe(8);

    expect(NOTE_X).toBe((SCREEN_W - NOTE_BLOCK_W) / 2);
    expect(FRESCO_X).toBe((SCREEN_W - FRESCO_BLOCK_W) / 2);
    expect(DOC_PANEL_W).toBeLessThanOrEqual(SCREEN_W);

    expect(NOTE_X).toBeGreaterThanOrEqual(DOC_PANEL_X);
    expect(FRESCO_X).toBeGreaterThanOrEqual(DOC_PANEL_X);
    expect(NOTE_COLUMN_X + NOTE_COLUMN_W).toBeLessThanOrEqual(DOC_PANEL_X + DOC_PANEL_W);
    expect(FRESCO_COLUMN_X + FRESCO_COLUMN_W).toBeLessThanOrEqual(DOC_PANEL_X + DOC_PANEL_W);
    expect(NOTE_Y).toBeGreaterThanOrEqual(DOC_PANEL_Y);
    expect(FRESCO_Y).toBeGreaterThanOrEqual(DOC_PANEL_Y);
    expect(NOTE_Y + NOTE_H).toBeLessThanOrEqual(DOC_PANEL_Y + DOC_PANEL_H);
    expect(FRESCO_Y + FRESCO_H).toBeLessThanOrEqual(DOC_PANEL_Y + DOC_PANEL_H);

    const panelBottom = DOC_PANEL_Y + DOC_PANEL_H;
    expect(NOTE_Y + NOTE_H).toBeLessThanOrEqual(panelBottom);
    expect(FRESCO_Y + FRESCO_H).toBeLessThanOrEqual(panelBottom);
    expect(NOTE_Y + NOTE_H - CLOSE_H + CLOSE_HINT_OFFSET_Y).toBeLessThan(panelBottom);
    expect(FRESCO_Y + FRESCO_H - CLOSE_H + CLOSE_HINT_OFFSET_Y).toBeLessThan(panelBottom);
    expect(NOTE_Y + NOTE_H + DOC_HINT_GAP).toBeLessThan(panelBottom);
    expect(FRESCO_Y + FRESCO_H + DOC_HINT_GAP).toBeLessThan(panelBottom);
  });
});
