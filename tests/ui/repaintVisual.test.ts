import { describe, expect, it } from 'vitest';
import { REPAINT_ROOM_ID, REPAINT_STATE_REVEALED, REPAINT_STATE_SHIFTED } from '../../src/core/repaintConfig';
import { createNewGame } from '../../src/systems/GameFactory';
import { revealTrueLayer, shiftLayer } from '../../src/systems/RepaintSystem';
import { DEFAULT_SETTINGS } from '../../src/ui/settings';
import { repaintVisual } from '../../src/ui/repaintVisual';
import { content } from '../helpers';

describe('repaint visual (#116)', () => {
  it('returns no overlay outside the tower top or without a shifted layer', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    expect(repaintVisual(state, 'z1_porch', DEFAULT_SETTINGS).visible).toBe(false);
    expect(repaintVisual(state, REPAINT_ROOM_ID, DEFAULT_SETTINGS).visible).toBe(false);
  });

  it('reads shifted and revealed layers without mutating GameState', async () => {
    const db = await content();
    let state = createNewGame(db, 7);
    state = shiftLayer(state, REPAINT_ROOM_ID, ['door_a', 'door_b']);
    const snapshot = JSON.stringify(state);
    const shifted = repaintVisual(state, REPAINT_ROOM_ID, DEFAULT_SETTINGS);
    expect(shifted.visible).toBe(true);
    expect(shifted.layer).toBe(REPAINT_STATE_SHIFTED);
    expect(shifted.labelKey).toBe('explore.repaint.shifted');
    expect(JSON.stringify(state)).toBe(snapshot);

    state = revealTrueLayer(state, REPAINT_ROOM_ID);
    const revealed = repaintVisual(state, REPAINT_ROOM_ID, DEFAULT_SETTINGS);
    expect(revealed.layer).toBe(REPAINT_STATE_REVEALED);
    expect(revealed.labelKey).toBe('explore.repaint.revealed');
  });

  it('reduces overlay intensity when flashes or animations are reduced', async () => {
    const db = await content();
    let state = createNewGame(db, 7);
    state = shiftLayer(state, REPAINT_ROOM_ID, ['door_a', 'door_b']);
    const full = repaintVisual(state, REPAINT_ROOM_ID, DEFAULT_SETTINGS);
    const reduced = repaintVisual(state, REPAINT_ROOM_ID, {
      ...DEFAULT_SETTINGS,
      reduceFlashes: true,
      reduceAnimations: true,
    });
    expect(reduced.overlayAlpha).toBeLessThan(full.overlayAlpha);
  });
});
