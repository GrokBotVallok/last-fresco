import { describe, expect, it } from 'vitest';
import {
  REPAINT_LAYER_ID,
  REPAINT_REVEAL_MS,
  REPAINT_ROOM_ID,
  REPAINT_STATE_REVEALED,
  REPAINT_STATE_SHIFTED,
} from '../../src/core/repaintConfig';
import { GameStateSchema } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import {
  applyRepaintAction,
  currentExitOrder,
  isTrueLayerRevealed,
  permuteExits,
  revealTrueLayer,
  shiftLayer,
} from '../../src/systems/RepaintSystem';
import { tickTimers } from '../../src/systems/TimerSystem';
import { content } from '../helpers';

const TRUE_EXITS = ['door_north', 'door_east', 'door_south'] as const;

describe('RepaintSystem', () => {
  it('builds a deterministic non-identity permutation from the same seed', () => {
    const first = permuteExits(TRUE_EXITS, 42, REPAINT_ROOM_ID);
    const second = permuteExits(TRUE_EXITS, 42, REPAINT_ROOM_ID);
    expect(first).toEqual(second);
    expect(first).not.toEqual([...TRUE_EXITS]);
    expect([...first].sort()).toEqual([...TRUE_EXITS].sort());
  });

  it('stores shifted permutation and restores true exits while revealed', async () => {
    const db = await content();
    let state = createNewGame(db, 42);
    state = shiftLayer(state, REPAINT_ROOM_ID, TRUE_EXITS);
    const shifted = currentExitOrder(state, REPAINT_ROOM_ID, TRUE_EXITS);
    expect(shifted).toEqual(state.repaint[REPAINT_ROOM_ID]?.permutation);
    expect(isTrueLayerRevealed(state, REPAINT_ROOM_ID)).toBe(false);

    state = revealTrueLayer(state, REPAINT_ROOM_ID);
    expect(isTrueLayerRevealed(state, REPAINT_ROOM_ID)).toBe(true);
    expect(currentExitOrder(state, REPAINT_ROOM_ID, TRUE_EXITS)).toEqual([...TRUE_EXITS]);
    expect(state.repaint[REPAINT_ROOM_ID]?.revealedUntil).toBe(REPAINT_REVEAL_MS);
  });

  it('ends the true-layer reveal when the repaint timer expires', async () => {
    const db = await content();
    let state = revealTrueLayer(shiftLayer(createNewGame(db, 7), REPAINT_ROOM_ID, TRUE_EXITS), REPAINT_ROOM_ID);
    state = tickTimers(state, REPAINT_REVEAL_MS, { paused: false }).state;
    expect(isTrueLayerRevealed(state, REPAINT_ROOM_ID)).toBe(false);
    expect(currentExitOrder(state, REPAINT_ROOM_ID, TRUE_EXITS)).toEqual(
      state.repaint[REPAINT_ROOM_ID]?.permutation,
    );
  });

  it('applies named layer/state actions and rejects unknown values', async () => {
    const db = await content();
    const start = createNewGame(db, 8);
    const shifted = applyRepaintAction(start, { layer: REPAINT_LAYER_ID, state: REPAINT_STATE_SHIFTED }, TRUE_EXITS);
    expect(shifted.repaint[REPAINT_ROOM_ID]?.permutation.length).toBe(TRUE_EXITS.length);
    const revealed = applyRepaintAction(
      shifted,
      { layer: REPAINT_LAYER_ID, state: REPAINT_STATE_REVEALED },
      TRUE_EXITS,
    );
    expect(isTrueLayerRevealed(revealed, REPAINT_ROOM_ID)).toBe(true);
    expect(applyRepaintAction(start, { layer: 'unknown', state: REPAINT_STATE_SHIFTED }, TRUE_EXITS)).toEqual(start);
    expect(applyRepaintAction(start, { layer: REPAINT_LAYER_ID, state: 'nope' }, TRUE_EXITS)).toEqual(start);
  });

  it('serializes typed repaint state without loss', async () => {
    const db = await content();
    const state = revealTrueLayer(shiftLayer(createNewGame(db, 9), REPAINT_ROOM_ID, TRUE_EXITS), REPAINT_ROOM_ID);
    const parsed = GameStateSchema.parse(JSON.parse(JSON.stringify(state)));
    expect(parsed.repaint).toEqual(state.repaint);
  });
});
