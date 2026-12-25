import { describe, expect, it } from 'vitest';
import { TIMER_KIND_COLLAPSE, TIMER_KIND_REPAINT_REVEAL } from '../../src/core/timersConfig';
import { GameStateSchema, type TimerState } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { startTimer, tickTimers } from '../../src/systems/TimerSystem';
import { content } from '../helpers';

const REVEAL_TIMER: TimerState = {
  id: 'repaint_reveal_z6_top',
  kind: TIMER_KIND_REPAINT_REVEAL,
  roomId: 'z6_top',
  remainingMs: 3000,
};

const COLLAPSE_TIMER: TimerState = {
  id: 'collapse_z8_hall',
  kind: TIMER_KIND_COLLAPSE,
  roomId: 'z8_hall',
  remainingMs: 1000,
};

describe('TimerSystem', () => {
  it('starts a timer and serializes it in GameState.timers', async () => {
    const db = await content();
    const state = startTimer(createNewGame(db, 1), REVEAL_TIMER);
    expect(state.timers).toEqual([REVEAL_TIMER]);
    const parsed = GameStateSchema.parse(JSON.parse(JSON.stringify(state)));
    expect(parsed.timers).toEqual([REVEAL_TIMER]);
  });

  it('ticks remaining time and expires a timer at zero', async () => {
    const db = await content();
    const state = startTimer(createNewGame(db, 2), COLLAPSE_TIMER);
    const mid = tickTimers(state, 400, { paused: false });
    expect(mid.state.timers[0]?.remainingMs).toBe(600);
    expect(mid.expired).toEqual([]);
    const done = tickTimers(mid.state, 600, { paused: false });
    expect(done.state.timers).toEqual([]);
    expect(done.expired).toEqual([{ ...COLLAPSE_TIMER, remainingMs: 0 }]);
  });

  it('does not tick while paused', async () => {
    const db = await content();
    const state = startTimer(createNewGame(db, 3), REVEAL_TIMER);
    const paused = tickTimers(state, 1000, { paused: true });
    expect(paused.state.timers[0]?.remainingMs).toBe(REVEAL_TIMER.remainingMs);
    expect(paused.expired).toEqual([]);
  });

  it('replaces a timer with the same id instead of stacking', async () => {
    const db = await content();
    let state = startTimer(createNewGame(db, 4), REVEAL_TIMER);
    state = startTimer(state, { ...REVEAL_TIMER, remainingMs: 500 });
    expect(state.timers).toHaveLength(1);
    expect(state.timers[0]?.remainingMs).toBe(500);
  });
});
