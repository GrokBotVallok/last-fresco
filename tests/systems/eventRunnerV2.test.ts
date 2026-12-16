import { describe, expect, it, vi } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { signatureOf } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import { EventSchema, type Action, type EventDef, type GameState } from '../../src/core/schemas';
import { activeGroup, heroById } from '../../src/core/state';
import {
  runEvent,
  type BattleStartOptions,
  type EventIO,
  type LongActionOutcome,
  type LongActionSpec,
  type SayOptions,
} from '../../src/systems/EventRunner';
import { isTileBlocked } from '../../src/core/roomRuntime';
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

  it('evaluates top-level if/elseIf/else branches', async () => {
    const db = await content();
    const branched = EventSchema.parse({
      id: 'ev_top_branch',
      trigger: 'interact',
      if: [{ flag: 'a' }],
      then: [{ setFlag: 'branch_a' }],
      elseIf: [{ if: [{ flag: 'b' }], then: [{ setFlag: 'branch_b' }] }],
      else: [{ setFlag: 'branch_else' }],
    });

    const base = createNewGame(db, 1);
    const withA: GameState = { ...base, flags: { a: true, b: true } };
    const ranA = await runEvent(withA, branched, ctx(withA, db), makeIo());
    expect(ranA.flags.branch_a).toBe(true);
    expect(ranA.flags.branch_b).toBeUndefined();

    const withB: GameState = { ...base, flags: { b: true } };
    const ranB = await runEvent(withB, branched, ctx(withB, db), makeIo());
    expect(ranB.flags.branch_b).toBe(true);
    expect(ranB.flags.branch_a).toBeUndefined();

    const ranElse = await runEvent(base, branched, ctx(base, db), makeIo());
    expect(ranElse.flags.branch_else).toBe(true);
  });

  it('skips say actions whose hero speaker is dead', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    state = killHero(state, 'lera');
    const spoken: string[] = [];
    const io = makeIo(true, {
      say: async (_speaker, text) => {
        spoken.push(text);
      },
    });
    await runEvent(
      state,
      event('ev_say_dead', [
        { say: { speaker: 'lera', text: 'dead.line' } },
        { say: { speaker: 'gleb', text: 'alive.line' } },
        { say: { speaker: '$active', text: 'active.line' } },
        { say: { speaker: 'narrator', text: 'narr.line' } },
      ]),
      ctx(state, db),
      io,
    );
    expect(spoken).toEqual(['alive.line', 'active.line', 'narr.line']);
  });

  it('applies named damage without re-targeting and heals leader/all/named targets', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    state = killHero(state, 'lera');
    const glebFull = heroById(state, 'gleb').hp;
    const sonyaFull = heroById(state, 'sonya').hp;
    state = await runEvent(
      state,
      event('ev_damage_named', [
        { damage: { target: 'lera', amount: 5 } },
        { damage: { target: 'leader', amount: 20 } },
        { damage: { target: 'sonya', amount: 15 } },
      ]),
      ctx(state, db),
      makeIo(),
    );
    expect(heroById(state, 'gleb').hp).toBe(glebFull - 20);
    expect(heroById(state, 'sonya').hp).toBe(sonyaFull - 15);

    state = await runEvent(
      state,
      event('ev_heal', [
        { heal: { target: 'leader', amount: 10 } },
        { heal: { target: 'sonya', amount: 5 } },
        { heal: { target: 'all', amount: 999 } },
      ]),
      ctx(state, db),
      makeIo(),
    );
    expect(heroById(state, 'gleb').hp).toBe(glebFull);
    expect(heroById(state, 'sonya').hp).toBe(sonyaFull);

    let godState = createNewGame(db, 1);
    const godGleb = heroById(godState, 'gleb').hp;
    godState = await runEvent(
      godState,
      event('ev_god', [{ damage: { target: 'leader', amount: 999 } }]),
      { ...ctx(godState, db), god: true },
      makeIo(),
    );
    expect(heroById(godState, 'gleb').hp).toBe(godGleb);
    expect(heroById(godState, 'gleb').alive).toBe(true);
  });

  it('gives slot items to the first living member with a free slot and never drops them to the floor', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    state = await runEvent(
      state,
      event('ev_give_slots', [
        { giveItem: { item: 'medkit', to: 'slot' } },
        { giveItem: { item: 'medkit', to: 'slot' } },
      ]),
      ctx(state, db),
      makeIo(),
    );
    expect(heroById(state, 'gleb').slots).toEqual(['medkit', 'medkit']);

    const packed: GameState = {
      ...state,
      heroes: state.heroes.map((hero) =>
        hero.groupId === 'group_a' ? { ...hero, slots: ['medkit', 'medkit'] } : hero,
      ),
    };
    const beforeFloor = packed.floorItems;
    const after = await runEvent(
      packed,
      event('ev_give_full', [{ giveItem: { item: 'galoshes', to: 'slot' } }, { setFlag: 'after_give' }]),
      ctx(packed, db),
      makeIo(),
    );
    expect(after.flags.after_give).toBe(true);
    expect(after.floorItems).toEqual(beforeFloor);
    expect(heroById(after, 'gleb').slots).toEqual(['medkit', 'medkit']);
    expect(heroById(after, 'sonya').slots).toEqual(['medkit', 'medkit']);
  });

  it('stops pickupFloor branch when a normal item cannot be picked up because slots are full', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const group = activeGroup(base);
    if (!group) throw new Error('group');
    const packed: GameState = {
      ...base,
      heroes: base.heroes.map((hero) =>
        hero.groupId === 'group_a' ? { ...hero, slots: ['medkit', 'medkit'] } : hero,
      ),
      floorItems: { [group.roomId]: [{ itemId: 'medkit', x: group.x, y: group.y }] },
    };
    const after = await runEvent(
      packed,
      event('ev_pick_full', [
        { pickupFloor: { x: group.x, y: group.y, item: 'medkit' } },
        { setFlag: 'after_full' },
      ]),
      ctx(packed, db),
      makeIo(),
    );
    expect(after.flags.after_full).toBeUndefined();
    expect(after.floorItems[group.roomId]).toEqual([{ itemId: 'medkit', x: group.x, y: group.y }]);
  });

  it('teleports active-only and all groups with otherSpawn or nearest free tiles', async () => {
    const db = await content();

    let activeOnly = createNewGame(db, 1);
    activeOnly = await runEvent(
      activeOnly,
      event('ev_tp_active', [{ teleport: { room: 'z1_vestibule', spawn: 'from_porch' } }]),
      ctx(activeOnly, db),
      makeIo(),
    );
    expect(activeOnly.groups.find((entry) => entry.id === 'group_a')).toMatchObject({
      roomId: 'z1_vestibule',
      x: 1,
      y: 1,
    });
    expect(activeOnly.groups.find((entry) => entry.id === 'group_b')).toMatchObject({ roomId: 'z1_porch' });
    expect(activeOnly.roomsVisited).toContain('z1_vestibule');

    let all = createNewGame(db, 1);
    all = await runEvent(
      all,
      event('ev_tp_all', [
        { teleport: { room: 'z1_vestibule', spawn: 'from_porch', groups: 'all', otherSpawn: 'entry' } },
      ]),
      ctx(all, db),
      makeIo(),
    );
    expect(all.groups.find((entry) => entry.id === 'group_a')).toMatchObject({
      roomId: 'z1_vestibule',
      x: 1,
      y: 1,
    });
    expect(all.groups.find((entry) => entry.id === 'group_b')).toMatchObject({
      roomId: 'z1_vestibule',
      x: 2,
      y: 1,
    });

    let near = createNewGame(db, 1);
    near = await runEvent(
      near,
      event('ev_tp_near', [{ teleport: { room: 'z1_vestibule', spawn: 'from_porch', groups: 'all' } }]),
      ctx(near, db),
      makeIo(),
    );
    const a = near.groups.find((entry) => entry.id === 'group_a');
    const b = near.groups.find((entry) => entry.id === 'group_b');
    expect(a).toMatchObject({ roomId: 'z1_vestibule', x: 1, y: 1 });
    expect(b?.roomId).toBe('z1_vestibule');
    expect(b && a && b.x === a.x && b.y === a.y).toBe(false);
  });

  it('keeps returned longAction state and stops the branch on cancelled', async () => {
    const db = await content();
    const initial = createNewGame(db, 1);
    let state = initial;
    const io = makeIo(true, {
      longAction: async (): Promise<{ result: LongActionOutcome; state: GameState }> => ({
        result: 'cancelled',
        state: { ...initial, rngState: 999 },
      }),
    });
    state = await runEvent(
      state,
      event('ev_long_cancel', [
        { longAction: { id: 'climb', durationMs: 100 } },
        { setFlag: 'after_cancel' },
      ]),
      ctx(state, db),
      io,
    );
    expect(state.flags.after_cancel).toBeUndefined();
    expect(state.rngState).toBe(999);
  });

  it('continues after victory and stops the event on battle fled/groupWipe', async () => {
    const db = await content();
    const encounter = db.encounters[0];
    if (!encounter) throw new Error('encounter');

    let victory = createNewGame(db, 1);
    victory = await runEvent(
      victory,
      event('ev_battle_v', [
        { startBattle: { encounter: encounter.id } },
        { setFlag: 'after_battle' },
      ]),
      ctx(victory, db),
      makeIo(true, { startBattle: async (current) => ({ outcome: 'victory', state: current }) }),
    );
    expect(victory.flags.after_battle).toBe(true);

    let fled = createNewGame(db, 1);
    fled = await runEvent(
      fled,
      event('ev_battle_f', [
        { startBattle: { encounter: encounter.id } },
        { setFlag: 'after_fled' },
      ]),
      ctx(fled, db),
      makeIo(true, { startBattle: async (current) => ({ outcome: 'flee', state: current }) }),
    );
    expect(fled.flags.after_fled).toBeUndefined();

    let wiped = createNewGame(db, 1);
    wiped = await runEvent(
      wiped,
      event('ev_battle_w', [
        { startBattle: { encounter: encounter.id } },
        { setFlag: 'after_wipe' },
      ]),
      ctx(wiped, db),
      makeIo(true, {
        startBattle: async (current) => {
          const groups = current.groups.filter((entry) => entry.id !== 'group_a');
          return { outcome: 'groupWipe', state: { ...current, groups, activeGroupId: groups[0]?.id ?? '' } };
        },
      }),
    );
    expect(wiped.flags.after_wipe).toBeUndefined();
  });

  it('stops the event when qte.onFail or a nested runEvent wipes the acting group', async () => {
    const db = await content();
    let base = createNewGame(db, 1);
    base = killHero(base, 'lera');
    base = killHero(base, 'sonya');

    const onGroupWipe = vi.fn();
    const afterQte = await runEvent(
      base,
      event('ev_qte_wipe', [
        {
          qte: {
            id: 'q',
            keys: ['Space'],
            windowMs: 100,
            onFail: [{ damage: { target: 'leader', amount: 999 } }],
          },
        },
        { setFlag: 'after_qte_wipe' },
      ]),
      { ...ctx(base, db), hooks: { onGroupWipe } },
      makeIo(false),
    );
    expect(afterQte.groups.map((entry) => entry.id)).toEqual(['group_b']);
    expect(afterQte.flags.after_qte_wipe).toBeUndefined();
    expect(onGroupWipe).toHaveBeenCalled();

    const nested = event('ev_nested_wipe', [
      { damage: { target: 'leader', amount: 999 } },
      { setFlag: 'nested_after' },
    ]);
    const extended: ContentDB = { ...db, events: [...db.events, nested] };
    const outer = event('ev_outer_wipe', [
      { runEvent: { event: 'ev_nested_wipe' } },
      { setFlag: 'outer_after' },
    ]);
    const afterRunEvent = await runEvent(
      base,
      outer,
      { ...ctx(base, extended), hooks: { onGroupWipe } },
      makeIo(),
    );
    expect(afterRunEvent.flags.nested_after).toBeUndefined();
    expect(afterRunEvent.flags.outer_after).toBeUndefined();
  });

  it('evaluates composite conditions, clears flags, dedupes notes and stops on ending', async () => {
    const db = await content();
    let state = createNewGame(db, 1);
    state = killHero(state, 'lera');
    const calls: string[] = [];
    const io = makeIo(true, {
      openNote: async (id) => {
        calls.push(`note:${id}`);
      },
      openFresco: async (id, revealed) => {
        calls.push(`fresco:${id}:${revealed}`);
      },
      autosave: async () => {
        calls.push('autosave');
      },
      ending: async () => {
        calls.push('ending');
      },
    });
    state = {
      ...state,
      flags: { keep: true, drop: true },
    };
    state = await runEvent(
      state,
      event('ev_misc', [
        {
          if: {
            if: [
              { heroDead: 'lera' },
              { not: { flag: 'x' } },
              { anyOf: [{ flag: 'y' }, { heroAlive: 'gleb' }] },
              { allOf: [{ flagNot: 'z' }, { groupHasFreeSlot: true }] },
            ],
            then: [{ setFlag: 'cond_ok' }],
          },
        },
        {
          if: {
            if: [{ hasItem: { item: 'thermal_lamp', scope: 'group' } }],
            then: [{ setFlag: 'has_lamp' }],
          },
        },
        { clearFlag: 'drop' },
        { addNote: 'note_a' },
        { addNote: 'note_a' },
        { addNote: 'note_b' },
        { openNote: 'note_a' },
        { openFresco: { id: 'fresco_a', revealed: true } },
        { autosave: true },
      ]),
      ctx(state, db),
      io,
    );
    expect(state.flags.cond_ok).toBe(true);
    expect(state.flags.has_lamp).toBe(true);
    expect(state.flags.drop).not.toBe(true);
    expect(state.flags.keep).toBe(true);
    expect(state.notesFound).toEqual(['note_a', 'note_b']);
    expect(calls).toEqual(['note:note_a', 'fresco:fresco_a:true', 'autosave']);

    let endingState = createNewGame(db, 1);
    endingState = await runEvent(
      endingState,
      event('ev_ending', [{ ending: true }, { setFlag: 'after_ending' }]),
      ctx(endingState, db),
      io,
    );
    expect(endingState.flags.after_ending).toBeUndefined();
    expect(calls).toContain('ending');
  });

  it('forwards EventDef autoMs/skippable to say and omits them for plain events', async () => {
    const db = await content();
    const calls: (SayOptions | undefined)[] = [];
    const sceneEvent = EventSchema.parse({
      id: 'ev_auto_scene',
      trigger: 'interact',
      autoMs: 6000,
      skippable: false,
      then: [
        { say: { speaker: 'narrator', text: 'intro.1' } },
        { say: { speaker: 'gleb', text: 'intro.2' } },
      ],
    });
    const sceneIo = makeIo(true, {
      say: async (_speaker, _text, opts) => {
        calls.push(opts);
      },
    });
    let state = createNewGame(db, 1);
    state = await runEvent(state, sceneEvent, ctx(state, db), sceneIo);
    expect(calls).toEqual([
      { autoMs: 6000, skippable: false },
      { autoMs: 6000, skippable: false },
    ]);

    const plainCalls: (SayOptions | undefined)[] = [];
    const plainIo = makeIo(true, {
      say: async (_speaker, _text, opts) => {
        plainCalls.push(opts);
      },
    });
    await runEvent(
      state,
      event('ev_plain_say', [{ say: { speaker: 'narrator', text: 'intro.1' } }]),
      ctx(state, db),
      plainIo,
    );
    expect(plainCalls).toEqual([undefined]);
  });

  it('propagates early stops from nested if/qte/runEvent branches', async () => {
    const db = await content();
    const encounter = db.encounters[0];
    if (!encounter) throw new Error('encounter');
    const cancelledIo = makeIo(true, { longAction: async (): Promise<LongActionOutcome> => 'cancelled' });

    let ifState = createNewGame(db, 1);
    ifState = await runEvent(
      ifState,
      event('ev_outer_if_cancel', [
        {
          if: {
            if: [{ flagNot: 'skip' }],
            then: [
              { longAction: { id: 'climb', durationMs: 10 } },
              { setFlag: 'if_after_cancel' },
            ],
          },
        },
        { setFlag: 'outer_after_if_cancel' },
      ]),
      ctx(ifState, db),
      cancelledIo,
    );
    expect(ifState.flags.if_after_cancel).toBeUndefined();
    expect(ifState.flags.outer_after_if_cancel).toBeUndefined();

    const nestedCancel = event('ev_nested_cancel', [
      { longAction: { id: 'climb', durationMs: 10 } },
      { setFlag: 'nested_after_cancel' },
    ]);
    const extended: ContentDB = { ...db, events: [...db.events, nestedCancel] };
    let runEventState = createNewGame(db, 1);
    runEventState = await runEvent(
      runEventState,
      event('ev_outer_nested_cancel', [
        { runEvent: { event: 'ev_nested_cancel' } },
        { setFlag: 'outer_after_nested_cancel' },
      ]),
      ctx(runEventState, extended),
      cancelledIo,
    );
    expect(runEventState.flags.nested_after_cancel).toBeUndefined();
    expect(runEventState.flags.outer_after_nested_cancel).toBeUndefined();

    let qteState = createNewGame(db, 1);
    qteState = await runEvent(
      qteState,
      event('ev_qte_pick_stop', [
        {
          qte: {
            id: 'q',
            keys: ['Space'],
            windowMs: 100,
            onFail: [{ pickupFloor: { x: 0, y: 0, item: 'missing_item' } }],
          },
        },
        { setFlag: 'outer_after_qte_pick' },
      ]),
      ctx(qteState, db),
      makeIo(false),
    );
    expect(qteState.flags.outer_after_qte_pick).toBeUndefined();

    const nestedFlee = event('ev_nested_flee', [
      { startBattle: { encounter: encounter.id } },
      { setFlag: 'nested_after_flee' },
    ]);
    const extendedFlee: ContentDB = { ...db, events: [...db.events, nestedFlee] };
    let fleeState = createNewGame(db, 1);
    fleeState = await runEvent(
      fleeState,
      event('ev_outer_flee', [
        { runEvent: { event: 'ev_nested_flee' } },
        { setFlag: 'outer_after_flee' },
      ]),
      ctx(fleeState, extendedFlee),
      makeIo(true, { startBattle: async (current) => ({ outcome: 'flee', state: current }) }),
    );
    expect(fleeState.flags.nested_after_flee).toBeUndefined();
    expect(fleeState.flags.outer_after_flee).toBeUndefined();

    let endingState = createNewGame(db, 1);
    endingState = await runEvent(
      endingState,
      event('ev_outer_ending', [
        { if: { if: [{ flagNot: 'x' }], then: [{ ending: true }] } },
        { setFlag: 'outer_after_ending' },
      ]),
      ctx(endingState, db),
      makeIo(),
    );
    expect(endingState.flags.outer_after_ending).toBeUndefined();

    let endState = createNewGame(db, 1);
    endState = await runEvent(
      endState,
      event('ev_outer_proto_end', [
        { if: { if: [{ flagNot: 'x' }], then: [{ prototypeEnd: true }] } },
        { setFlag: 'outer_after_proto' },
      ]),
      ctx(endState, db),
      makeIo(true, { prototypeEnd: () => undefined }),
    );
    expect(endState.flags.outer_after_proto).toBeUndefined();
  });

  it('passes encounterId/noFlee/tutorial/boss from EncounterDef to startBattle', async () => {
    const db = await content();
    const customEncounter = {
      id: 'enc_meta_test',
      kind: 'scripted' as const,
      rooms: ['z1_porch'],
      noFlee: true,
      tutorial: true,
      enemies: [{ monsterId: 'wet_shadow', count: 2 }],
    };
    const extended: ContentDB = { ...db, encounters: [...db.encounters, customEncounter] };
    let monstersSeen: string[] = [];
    let bossSeen = false;
    let optionsSeen: BattleStartOptions | undefined;
    const state = createNewGame(extended, 1);
    await runEvent(
      state,
      event('ev_battle_meta', [{ startBattle: { encounter: 'enc_meta_test' } }]),
      ctx(state, extended),
      makeIo(true, {
        startBattle: async (current, monsters, boss, options) => {
          monstersSeen = monsters;
          bossSeen = boss;
          optionsSeen = options;
          return { outcome: 'victory', state: current };
        },
      }),
    );
    expect(monstersSeen).toEqual(['wet_shadow', 'wet_shadow']);
    expect(bossSeen).toBe(false);
    expect(optionsSeen).toEqual({ encounterId: 'enc_meta_test', noFlee: true, tutorial: true });
  });

  it('teleports the ctx.groupId group and resolves occupied/blocked otherSpawn tiles', async () => {
    const db = await content();
    let offContext = createNewGame(db, 1);
    offContext = await runEvent(
      offContext,
      event('ev_tp_ctx_group', [{ teleport: { room: 'z1_vestibule', spawn: 'from_porch' } }]),
      ctx(offContext, db, 'group_b'),
      makeIo(),
    );
    expect(offContext.groups.find((entry) => entry.id === 'group_b')).toMatchObject({
      roomId: 'z1_vestibule',
      x: 1,
      y: 1,
    });
    expect(offContext.groups.find((entry) => entry.id === 'group_a')).toMatchObject({ roomId: 'z1_porch' });

    // otherSpawn equals the active spawn: the other group takes the nearest free tile, not a blocked one.
    const vestibuleRuntime = db.runtime.find((entry) => entry.id === 'z1_vestibule');
    if (!vestibuleRuntime) throw new Error('runtime');
    const blocked = vestibuleRuntime.blocked.map((row) => row.map(() => true));
    blocked[1]![1] = false;
    blocked[1]![2] = false;
    blocked[2]![1] = false;
    const sparseDb: ContentDB = {
      ...db,
      runtime: db.runtime.map((entry) => (entry.id === 'z1_vestibule' ? { ...entry, blocked } : entry)),
    };
    let occupied = createNewGame(sparseDb, 1);
    occupied = await runEvent(
      occupied,
      event('ev_tp_occupied', [
        { teleport: { room: 'z1_vestibule', spawn: 'from_porch', groups: 'all', otherSpawn: 'from_porch' } },
      ]),
      ctx(occupied, sparseDb),
      makeIo(),
    );
    const activeGroupPos = occupied.groups.find((entry) => entry.id === 'group_a');
    const otherGroupPos = occupied.groups.find((entry) => entry.id === 'group_b');
    expect(activeGroupPos).toMatchObject({ roomId: 'z1_vestibule', x: 1, y: 1 });
    expect(otherGroupPos?.roomId).toBe('z1_vestibule');
    expect(otherGroupPos && activeGroupPos && otherGroupPos.x === activeGroupPos.x && otherGroupPos.y === activeGroupPos.y).toBe(false);
    expect(isTileBlocked(vestibuleRuntime, occupied.flags, otherGroupPos?.x ?? -1, otherGroupPos?.y ?? -1)).toBe(false);

    // No free tile at all: explicit error instead of placing a group on a blocked/occupied tile.
    const packedBlocked = vestibuleRuntime.blocked.map(() => vestibuleRuntime.blocked[0]?.map(() => true) ?? []);
    const packedRow = packedBlocked[1];
    if (packedRow) {
      packedRow[1] = false;
    }
    const packedDb: ContentDB = {
      ...db,
      runtime: db.runtime.map((entry) =>
        entry.id === 'z1_vestibule' ? { ...entry, blocked: packedBlocked } : entry,
      ),
    };
    await expect(
      runEvent(
        createNewGame(packedDb, 1),
        event('ev_tp_no_tile', [
          { teleport: { room: 'z1_vestibule', spawn: 'from_porch', groups: 'all', otherSpawn: 'from_porch' } },
        ]),
        ctx(createNewGame(packedDb, 1), packedDb),
        makeIo(),
      ),
    ).rejects.toThrow('teleport:no_free_tile:z1_vestibule');

    // Missing runtime is reported explicitly.
    const noRuntimeDb: ContentDB = {
      ...db,
      runtime: db.runtime.filter((entry) => entry.id !== 'z1_vestibule'),
    };
    await expect(
      runEvent(
        createNewGame(noRuntimeDb, 1),
        event('ev_tp_no_runtime', [
          { teleport: { room: 'z1_vestibule', spawn: 'from_porch', groups: 'all' } },
        ]),
        ctx(createNewGame(noRuntimeDb, 1), noRuntimeDb),
        makeIo(),
      ),
    ).rejects.toThrow('room:z1_vestibule');
  });
});
