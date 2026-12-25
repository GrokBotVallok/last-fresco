import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { Rng } from '../../src/core/Rng';
import {
  BOSS_SEVERSKY_DEAD_FLAG,
  TRUTH_COUNT_COUNTER,
  TRUTH_COUNT_THRESHOLD,
} from '../../src/core/finalConfig';
import { REPAINT_LAYER_ID, REPAINT_STATE_SHIFTED } from '../../src/core/repaintConfig';
import { CASSETTE_01_ID } from '../../src/core/cassetteConfig';
import { EventSchema, type Action, type EventDef } from '../../src/core/schemas';
import { conditionOk } from '../../src/systems/Conditions';
import { runEvent, type EventIO } from '../../src/systems/EventRunner';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

function makeIo(overrides: Partial<EventIO> = {}): EventIO {
  return {
    say: async () => undefined,
    qte: async () => true,
    openNote: async () => undefined,
    openFresco: async () => undefined,
    startBattle: async (state) => ({ outcome: 'victory', state }),
    autosave: async () => undefined,
    ending: async () => undefined,
    sync: () => undefined,
    ...overrides,
  };
}

function event(id: string, then: Action[]): EventDef {
  return EventSchema.parse({ id, trigger: 'interact', then });
}

describe('v3 conditions and actions', () => {
  it('evaluates truthAtLeast, finalChoice and cassetteHeard recursively', async () => {
    const db = await content();
    const base = createNewGame(db, 3);
    const atThreshold = {
      ...base,
      counters: { ...base.counters, [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      finalChoice: 'finish' as const,
      flags: { ...base.flags, cassette_01_heard: true },
    };
    const belowThreshold = {
      ...base,
      counters: { ...base.counters, [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD - 1 },
    };

    expect(conditionOk(atThreshold, { truthAtLeast: TRUTH_COUNT_THRESHOLD })).toBe(true);
    expect(conditionOk(belowThreshold, { truthAtLeast: TRUTH_COUNT_THRESHOLD })).toBe(false);
    expect(conditionOk(atThreshold, { finalChoice: 'finish' })).toBe(true);
    expect(conditionOk(atThreshold, { finalChoice: 'leave' })).toBe(false);
    expect(conditionOk(base, { finalChoice: 'finish' })).toBe(false);
    expect(conditionOk(atThreshold, { cassetteHeard: 'cassette_01' })).toBe(true);
    expect(conditionOk(base, { cassetteHeard: 'cassette_01' })).toBe(false);
    // Already-suffixed ids are not doubled.
    expect(conditionOk({ ...base, flags: { cassette_01_heard: true } }, { cassetteHeard: 'cassette_01_heard' })).toBe(
      true,
    );
    expect(
      conditionOk(atThreshold, {
        allOf: [
          { truthAtLeast: TRUTH_COUNT_THRESHOLD },
          { finalChoice: 'finish' },
          { anyOf: [{ cassetteHeard: 'cassette_02' }, { cassetteHeard: 'cassette_01' }] },
        ],
      }),
    ).toBe(true);
    expect(conditionOk(atThreshold, { not: { finalChoice: 'finish' } })).toBe(false);
  });

  it('sets finalChoice from an event action and delegates cassette/repaint hooks', async () => {
    const db = await content();
    const state = createNewGame(db, 5);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    const played: string[] = [];
    const repainted: Array<{ layer: string; state: string }> = [];
    const io = makeIo({
      playCassette: (id) => {
        played.push(id);
      },
      repaint: (spec) => {
        repainted.push(spec);
      },
    });
    const ready = {
      ...state,
      counters: { ...state.counters, [TRUTH_COUNT_COUNTER]: TRUTH_COUNT_THRESHOLD },
      flags: { ...state.flags, [BOSS_SEVERSKY_DEAD_FLAG]: true },
    };
    const ev = event('ev_v3_actions', [
      { setFinalChoice: { choice: 'leave' } },
      { playCassette: CASSETTE_01_ID },
      { repaint: { layer: REPAINT_LAYER_ID, state: REPAINT_STATE_SHIFTED } },
    ]);
    const next = await runEvent(
      ready,
      ev,
      {
        groupId: 'group_a',
        content: db,
        rng: Rng.fromState(state.rngState),
        god: false,
        signatureOf: () => '',
      },
      io,
    );
    expect(next.finalChoice).toBe('leave');
    expect(played).toEqual([CASSETTE_01_ID]);
    expect(repainted).toEqual([{ layer: REPAINT_LAYER_ID, state: REPAINT_STATE_SHIFTED }]);
  });
});
