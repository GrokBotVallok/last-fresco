import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../../src/core/constants';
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
  FRESCO_COLUMN_GAP,
  FRESCO_COLUMN_W,
  FRESCO_COLUMN_X,
  FRESCO_H,
  FRESCO_W,
  FRESCO_X,
  FRESCO_Y,
  NOTE_BLOCK_W,
  NOTE_COLUMN_GAP,
  NOTE_COLUMN_W,
  NOTE_COLUMN_X,
  NOTE_H,
  NOTE_W,
  NOTE_X,
  NOTE_Y,
  SCROLLBAR_W,
} from '../../src/documentConfig';

const sceneSource = readFileSync(path.resolve('src/scenes/DocumentScene.ts'), 'utf8');

describe('DocumentScene ×4 layout (#50)', () => {
  it('shows notes at 640×800 and frescoes at 1280×720', () => {
    expect(SCREEN_W).toBe(1920);
    expect(SCREEN_H).toBe(1080);
    expect(SCREEN_SCALE).toBe(4);
    expect(NOTE_W).toBe(640);
    expect(NOTE_H).toBe(800);
    expect(FRESCO_W).toBe(1280);
    expect(FRESCO_H).toBe(720);
    expect(NOTE_W).toBe(160 * SCREEN_SCALE);
    expect(NOTE_H).toBe(200 * SCREEN_SCALE);
    expect(FRESCO_W).toBe(320 * SCREEN_SCALE);
    expect(FRESCO_H).toBe(180 * SCREEN_SCALE);
  });

  it('centres both document blocks on the 1920×1080 canvas', () => {
    // Equal horizontal margins: the whole document block is centred on the canvas.
    expect(NOTE_X).toBe((SCREEN_W - NOTE_BLOCK_W) / 2);
    expect(FRESCO_X).toBe((SCREEN_W - FRESCO_BLOCK_W) / 2);
    expect(NOTE_X).toBe(SCREEN_W - (NOTE_X + NOTE_BLOCK_W));
    expect(FRESCO_X).toBe(SCREEN_W - (FRESCO_X + FRESCO_BLOCK_W));
    expect(NOTE_BLOCK_W).toBe(1744);
    expect(FRESCO_BLOCK_W).toBe(1744);

    // The image boxes are centred vertically.
    expect(NOTE_Y).toBe((SCREEN_H - NOTE_H) / 2);
    expect(FRESCO_Y).toBe((SCREEN_H - FRESCO_H) / 2);
    expect(NOTE_Y + NOTE_H / 2).toBe(SCREEN_H / 2);
    expect(FRESCO_Y + FRESCO_H / 2).toBe(SCREEN_H / 2);
  });

  it('fits image + info column inside the screen panel and canvas', () => {
    expect(DOC_PANEL_X).toBe(32);
    expect(DOC_PANEL_Y).toBe(48);
    expect(DOC_PANEL_W).toBe(SCREEN_W - 64);
    expect(DOC_PANEL_H).toBe(SCREEN_H - 96);

    expect(NOTE_COLUMN_GAP).toBe(16 * SCREEN_SCALE);
    expect(FRESCO_COLUMN_GAP).toBe(8 * SCREEN_SCALE);
    expect(NOTE_COLUMN_W).toBe(260 * SCREEN_SCALE);
    expect(FRESCO_COLUMN_W).toBe(108 * SCREEN_SCALE);
    expect(NOTE_X).toBeGreaterThanOrEqual(DOC_PANEL_X);
    expect(FRESCO_X).toBeGreaterThanOrEqual(DOC_PANEL_X);
    expect(NOTE_COLUMN_X + NOTE_COLUMN_W).toBeLessThanOrEqual(DOC_PANEL_X + DOC_PANEL_W);
    expect(FRESCO_COLUMN_X + FRESCO_COLUMN_W).toBeLessThanOrEqual(DOC_PANEL_X + DOC_PANEL_W);
    expect(NOTE_Y).toBeGreaterThanOrEqual(DOC_PANEL_Y);
    expect(FRESCO_Y).toBeGreaterThanOrEqual(DOC_PANEL_Y);
    expect(NOTE_Y + NOTE_H).toBeLessThanOrEqual(DOC_PANEL_Y + DOC_PANEL_H);
    expect(FRESCO_Y + FRESCO_H).toBeLessThanOrEqual(DOC_PANEL_Y + DOC_PANEL_H);
  });

  it('scales fonts, line height and scrollbars ×4 and keeps controls inside the panel', () => {
    expect(DOC_LABEL_SIZE).toBe(32);
    expect(DOC_CLOSE_SIZE).toBe(36);
    expect(DOC_BODY_SIZE).toBe(40);
    expect(DOC_LINE_H).toBe(48);
    expect(SCROLLBAR_W).toBe(8);

    const panelBottom = DOC_PANEL_Y + DOC_PANEL_H;
    const noteCloseY = NOTE_Y + NOTE_H - CLOSE_H;
    const frescoCloseY = FRESCO_Y + FRESCO_H - CLOSE_H;
    expect(noteCloseY + CLOSE_H).toBeLessThanOrEqual(panelBottom);
    expect(frescoCloseY + CLOSE_H).toBeLessThanOrEqual(panelBottom);
    expect(noteCloseY + CLOSE_HINT_OFFSET_Y).toBeLessThan(panelBottom);
    expect(frescoCloseY + CLOSE_HINT_OFFSET_Y).toBeLessThan(panelBottom);
    expect(NOTE_Y + NOTE_H + DOC_HINT_GAP).toBeLessThan(panelBottom);
    expect(FRESCO_Y + FRESCO_H + DOC_HINT_GAP).toBeLessThan(panelBottom);
  });

  it('DocumentScene uses the named config instead of inline layout literals', () => {
    expect(sceneSource).toContain('setDisplaySize(NOTE_W, NOTE_H)');
    expect(sceneSource).toContain('setDisplaySize(FRESCO_W, FRESCO_H)');
    expect(sceneSource).toContain('NOTE_TEXT_W');
    expect(sceneSource).toContain('SCROLLBAR_W');
    expect(sceneSource).not.toContain('const NOTE_W');
    expect(sceneSource).not.toContain('const FRESCO_W');
    expect(sceneSource).not.toMatch(/\b160\b/);
    expect(sceneSource).not.toMatch(/\b200\b/);
    expect(sceneSource).not.toMatch(/\b320\b/);
    expect(sceneSource).not.toMatch(/\b180\b/);
  });
});
