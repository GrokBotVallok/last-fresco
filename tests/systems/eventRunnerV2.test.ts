import { describe, expect, it, vi } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { signatureOf } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import { EventSchema, type Action, type EventDef, type GameState } from '../../src/core/schemas';
import { activeGroup, heroById } from '../../src/core/state';
import { runEvent, type EventIO, type LongActionOutcome, type LongActionSpec } from '../../src/systems/EventRunner';
import { createNewGame } from '../../src/systems/GameFactory';
import { killHero } from '../../src/systems/PartySystem';
import { content } from '../helpers';

type TestIo = EventIO & { calls: string[]; says: string[]; longSpecs: LongActionSpec[] };

function makeIo(qteOk = true, overrides: Partial<EventIO> = {}): TestIo {
  const calls: string[] = [];
  const says: string[] = [];
  const longSpecs: LongActionSpec[] = [];
  const base: EventIO = {
    say: async (_speaker, text) => {
      says.push(text);
    },
    qte: async () => {
      calls.push('qte');
      return qteOk;
    },
    openNote: async () => undefined,
    openFresco: async () => undefined,
    startBattle: async (state) => ({ outcome: 'victory', state }),
    autosave: async () => undefined,
    ending: async () => undefined,
    sync: () => undefined,
  };
  return { ...base, ...overrides, calls, says, longSpecs } as TestIo;
}

function ctx(state: GameState, db: ContentDB, groupId = 'group_a') {
  return {
    groupId,
    content: db,
    rng: Rng.fromState(state.rngState),
    god: false,
    signatureOf: (id: string) => signatureOf(db, id),
  };
}

function event(id: string, then: Action[]): EventDef {
  return EventSchema.parse({ id, trigger: 'interact', then });
}

describe('EventRunner v2 contracts', () => {
  it('runs if/else, qte.onPass/onFail and runEvent', async () => {
    const db = await content();
    const nested = event('ev_nested', [{ setFlag: 'nested_flag' }]);
    const extended: ContentDB = { ...db, events: [...db.events, nested] };
    const outer = event('ev_outer', [
      { if: { if: [{ flag: 'gate' }], then: [{ setFlag: 'then_flag' }], else: [{ setFlag: 'else_flag' }] } },
      {
        qte: {
          id: 'q',
          keys: ['Space'],
          windowMs: 100,
          onPass: [{ setFlag: 'qte_pass' }],
          onFail: [{ setFlag: 'qte_fail' }],
        },
      },
      { runEvent: { event: 'ev_nested' } },
    ]);

    const passedState: GameState = { ...createNewGame(db, 1), flags: { gate: true } };
    const passed = await runEvent(passedState, outer, ctx(passedState, extended), makeIo(true));
    expect(passed.flags.then_flag).toBe(true);
    expect(passed.flags.else_flag).toBeUndefined();
    expect(passed.flags.qte_pass).toBe(true);
    expect(passed.flags.qte_fail).toBeUndefined();
    expect(passed.flags.nested_flag).toBe(true);

    const failedInput = createNewGame(db, 1);
    const failed = await runEvent(failedInput, outer, ctx(failedInput, extended), makeIo(false));
    expect(failed.flags.else_flag).toBe(true);
    expect(failed.flags.then_flag).toBeUndefined();
    expect(failed.flags.qte_fail).toBe(true);
    expect(failed.flags.qte_pass).toBeUndefined();
    expect(failed.flags.nested_flag).toBe(true);
  });

  it('increments counters once when onceFlag is used and always without it', async () => {
    const db = await content();
    const once = event('ev_once', [{ incCounter: { name: 'truth_count', by: 1, onceFlag: 'record_x' } }]);
    let state = createNewGame(db, 1);
    state = await runEvent(state, once, ctx(state, db), makeIo());
    state = await runEvent(state, once, ctx(state, db), makeIo());
    expect(state.counters.truth_count).toBe(1);
    expect(state.flags.record_x).toBe(true);

    const every = event('ev_every', [{ incCounter: { name: 'truth_count', by: 1 } }]);
    let repeated = createNewGame(db, 1);
    repeated = await runEvent(repeated, every, ctx(repeated, db), makeIo());
    repeated = await runEvent(repeated, every, ctx(repeated, db), makeIo());
    expect(repeated.counters.truth_count).toBe(2);
  });

  it('removes items from bag/group/floor and gives items to bag/floor', async () => {
    const db = await content();

    let bagState: GameState = { ...createNewGame(db, 1), storyBag: ['key_parlor'] };
    bagState = await runEvent(bagState, event('ev_rm_bag', [{ removeItem: { item: 'key_parlor', from: 'bag' } }]), ctx(bagState, db), makeIo());
    expect(bagState.storyBag).not.toContain('key_parlor');

    let groupState = createNewGame(db, 1);
    groupState = await runEvent(
      groupState,
      event('ev_rm_group', [{ removeItem: { item: 'thermal_lamp', from: 'group' } }]),
      ctx(groupState, db),
      makeIo(),
    );
    expect(heroById(groupState, 'gleb').uniqueItem).toBeNull();

    const baseline = createNewGame(db, 1);
    const group = activeGroup(baseline);
    if (!group) throw new Error('group');
    let floorState: GameState = {
      ...baseline,
      floorItems: { [group.roomId]: [{ itemId: 'medkit', x: group.x, y: group.y }] },
    };
    floorState = await runEvent(
      floorState,
      event('ev_rm_floor', [{ removeItem: { item: 'medkit', from: 'floor' } }]),
      ctx(floorState, db),
      makeIo(),
    );
    expect(floorState.floorItems[group.roomId]).toBeUndefined();

    let giveState = createNewGame(db, 1);
    giveState = await runEvent(
      giveState,
      event('ev_give', [
        { giveItem: { item: 'medkit', to: 'bag' } },
        { giveItem: { item: 'key_parlor', to: 'floor', room: 'z1_porch', x: 2, y: 3 } },
      ]),
      ctx(giveState, db),
      makeIo(),
    );
    expect(giveState.storyBag).toContain('medkit');
    expect(giveState.floorItems.z1_porch).toContainEqual({ itemId: 'key_parlor', x: 2, y: 3 });
  });

  it('picks up floor items into bag or slots and stops the branch when nothing is picked', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const group = activeGroup(base);
    if (!group) throw new Error('group');

    let bagState: GameState = {
      ...base,
      floorItems: { [group.roomId]: [{ itemId: 'key_parlor', x: group.x, y: group.y }] },
    };
    bagState = await runEvent(
      bagState,
      event('ev_pick_story', [
        { pickupFloor: { x: group.x, y: group.y, item: 'key_parlor' } },
        { setFlag: 'continued' },
      ]),
      ctx(bagState, db),
      makeIo(),
    );
    expect(bagState.storyBag).toContain('key_parlor');
    expect(bagState.floorItems[group.roomId]).toBeUndefined();
    expect(bagState.flags.continued).toBe(true);

    let slotState: GameState = {
      ...base,
      floorItems: { [group.roomId]: [{ itemId: 'medkit', x: group.x, y: group.y }] },
    };
    slotState = await runEvent(
      slotState,
      event('ev_pick_normal', [{ pickupFloor: { x: group.x, y: group.y } }]),
      ctx(slotState, db),
      makeIo(),
    );
    expect(heroById(slotState, 'gleb').slots).toContain('medkit');
    expect(slotState.floorItems[group.roomId]).toBeUndefined();

    let emptyState = createNewGame(db, 1);
    emptyState = await runEvent(
      emptyState,
      event('ev_pick_none', [{ pickupFloor: { item: 'galoshes', x: 1, y: 1 } }, { setFlag: 'after_none' }]),
      ctx(emptyState, db),
      makeIo(),
    );
    expect(emptyState.flags.after_none).toBeUndefined();
  });

  it('uses fastDurationMs with a second living group and stops the branch when interrupted', async () => {
    const db = await content();
    const actions: Action[] = [
      {
        longAction: {
          id: 'climb_window',
          durationMs: 4000,
          fastDurationMs: 1200,
          fastIfSecondGroupInRoom: true,
          interruptOnEncounter: false,
        },
      },
      { setFlag: 'after_long' },
    ];
    const withTwo = createNewGame(db, 1);
    const interruptedIo = makeIo(true, {
      longAction: async (spec): Promise<LongActionOutcome> => {
        interruptedIo.longSpecs.push(spec);
        return 'interrupted';
      },
    });
    const interrupted = await runEvent(withTwo, event('ev_long', actions), ctx(withTwo, db), interruptedIo);
    expect(interruptedIo.longSpecs[0]?.durationMs).toBe(1200);
    expect(interrupted.flags.after_long).toBeUndefined();

    const alone: GameState = { ...createNewGame(db, 1), groups: createNewGame(db, 1).groups.filter((entry) => entry.id === 'group_a') };
    const doneIo = makeIo(true, {
      longAction: async (spec): Promise<LongActionOutcome> => {
        doneIo.longSpecs.push(spec);
        return 'done';
      },
    });
    const done = await runEvent(alone, event('ev_long', actions), ctx(alone, db), doneIo);
    expect(doneIo.longSpecs[0]?.durationMs).toBe(4000);
    expect(done.flags.after_long).toBe(true);
  });

  it('routes openMap/openSave/fx/prototypeEnd through EventIO', async () => {
    const db = await content();
    const actionEvent = event('ev_hooks', [
      { openMap: true },
      { openSave: true },
      { fx: { kind: 'flash', durationMs: 120 } },
      { prototypeEnd: true },
      { setFlag: 'after_prototype' },
    ]);
    let state = createNewGame(db, 1);
    const hooksIo = makeIo(true, {
      openMap: () => {
        hooksIo.calls.push('openMap');
      },
      openSave: () => {
        hooksIo.calls.push('openSave');
      },
      fx: (spec) => {
        hooksIo.calls.push(`fx:${spec.kind}:${spec.durationMs ?? 0}`);
      },
      prototypeEnd: () => {
        hooksIo.calls.push('prototypeEnd');
      },
    });
    state = await runEvent(state, actionEvent, ctx(state, db), hooksIo);
    expect(hooksIo.calls).toEqual(['openMap', 'openSave', 'fx:flash:120', 'prototypeEnd']);
    expect(state.flags.after_prototype).toBeUndefined();
  });

  it('evaluates hasItem scope group against ctx.groupId, and scope any against the whole party', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    // dictaphone belongs to mark, who is in group_b (inactive at start).
    const scoped = event('ev_scope', [
      {
        if: {
          if: [{ hasItem: { item: 'dictaphone', scope: 'group' } }],
          then: [{ setFlag: 'group_has' }],
          else: [{ setFlag: 'group_missing' }],
        },
      },
      {
        if: {
          if: [{ hasItem: { item: 'dictaphone', scope: 'any' } }],
          then: [{ setFlag: 'any_has' }],
        },
      },
    ]);
    const fromB = await runEvent(state, scoped, ctx(state, db, 'group_b'), makeIo());
    expect(fromB.flags.group_has).toBe(true);
    expect(fromB.flags.group_missing).toBeUndefined();
    expect(fromB.flags.any_has).toBe(true);

    const fromA = await runEvent(state, scoped, ctx(state, db, 'group_a'), makeIo());
    expect(fromA.flags.group_missing).toBe(true);
    expect(fromA.flags.group_has).toBeUndefined();
    expect(fromA.flags.any_has).toBe(true);
  });

  it('passes GroupWipe/onBecomeActive hooks to killHero and stops the event on a wipe', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    state = killHero(state, 'lera');
    state = killHero(state, 'sonya');
    const onGroupWipe = vi.fn();
    const onBecomeActive = vi.fn();
    const wipeEvent = event('ev_wipe_test', [
      { damage: { target: 'leader', amount: 999 } },
      { setFlag: 'after_damage' },
    ]);
    const next = await runEvent(
      state,
      wipeEvent,
      { ...ctx(state, db), hooks: { onGroupWipe, onBecomeActive } },
      makeIo(),
    );
    expect(next.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(next.activeGroupId).toBe('group_b');
    expect(next.flags.after_damage).toBeUndefined();
    expect(onGroupWipe).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_a', activatedGroupId: 'group_b' }),
    );
    expect(onBecomeActive).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_b', previousGroupId: 'group_a' }),
    );
  });
});
