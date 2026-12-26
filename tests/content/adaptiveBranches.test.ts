import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BattleOutcome } from '../../src/battle/types';
import { SNAPSHOT_MANIFEST_PATH, loadContent, signatureOf, type ContentDB } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import type { GameState } from '../../src/core/schemas';
import { activeGroup, heroById } from '../../src/core/state';
import { resolveEnding } from '../../src/systems/EndingSystem';
import {
  eventById,
  runEvent,
  type EventIO,
  type LongActionOutcome,
  type LongActionSpec,
} from '../../src/systems/EventRunner';
import { createNewGame } from '../../src/systems/GameFactory';
import { groupWipe, killHero, validatePartyInvariants } from '../../src/systems/PartySystem';

const publicRoot = path.resolve('public');

let cachedContent: Promise<ContentDB> | null = null;

function shippedContent(): Promise<ContentDB> {
  if (!cachedContent) {
    cachedContent = loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
  }
  return cachedContent;
}

type BattleReply = { outcome: BattleOutcome; state: GameState };
type LongActionReply = LongActionOutcome | { result: LongActionOutcome; state?: GameState };

type TestIo = EventIO & {
  calls: string[];
  says: string[];
  longSpecs: LongActionSpec[];
  battles: Array<{ encounterId: string; outcome: BattleOutcome }>;
  qtes: string[];
};

function makeIo(
  options: {
    qteOk?: boolean;
    battle?: (state: GameState, encounterId: string) => BattleReply | Promise<BattleReply>;
    longAction?: (spec: LongActionSpec, state: GameState) => LongActionReply | Promise<LongActionReply>;
  } = {},
): TestIo {
  const calls: string[] = [];
  const says: string[] = [];
  const longSpecs: LongActionSpec[] = [];
  const battles: Array<{ encounterId: string; outcome: BattleOutcome }> = [];
  const qtes: string[] = [];
  const io: TestIo = {
    calls,
    says,
    longSpecs,
    battles,
    qtes,
    say: async (_speaker, text) => {
      says.push(text);
    },
    qte: async (spec) => {
      qtes.push(spec.id);
      calls.push(`qte:${spec.id}`);
      return options.qteOk ?? true;
    },
    openNote: async (id) => {
      calls.push(`note:${id}`);
    },
    openFresco: async (id, revealed) => {
      calls.push(`fresco:${id}:${revealed}`);
    },
    startBattle: async (state, encounterId) => {
      const reply = options.battle
        ? await options.battle(state, encounterId)
        : { outcome: 'victory' as const, state };
      battles.push({ encounterId, outcome: reply.outcome });
      calls.push(`battle:${encounterId}:${reply.outcome}`);
      return reply;
    },
    autosave: async () => {
      calls.push('autosave');
    },
    ending: async () => {
      calls.push('ending');
    },
    sync: () => undefined,
    openMap: () => {
      calls.push('openMap');
    },
    openSave: () => {
      calls.push('openSave');
    },
    fx: () => undefined,
    prototypeEnd: () => {
      calls.push('prototypeEnd');
    },
    longAction: async (spec, state) => {
      longSpecs.push({ ...spec });
      calls.push(`long:${spec.id}:${spec.durationMs}`);
      if (!options.longAction) return 'done';
      return options.longAction(spec, state);
    },
  };
  return io;
}

function ctx(state: GameState, db: ContentDB, groupId?: string) {
  const id = groupId ?? activeGroup(state)?.id ?? '';
  return {
    groupId: id,
    content: db,
    rng: Rng.fromState(state.rngState),
    god: false,
    signatureOf: (heroId: string) => signatureOf(db, heroId),
  };
}

function placeGroups(state: GameState, db: ContentDB, roomId: string, spawnName?: string): GameState {
  const spawns = db.spawns[roomId];
  if (!spawns) throw new Error(`room:${roomId}`);
  const name = spawnName ?? Object.keys(spawns)[0];
  const tile = name ? spawns[name] : undefined;
  if (!tile) throw new Error(`spawn:${roomId}:${name ?? ''}`);
  return {
    ...state,
    groups: state.groups.map((group) => ({ ...group, roomId, x: tile.x, y: tile.y })),
    roomsVisited: state.roomsVisited.includes(roomId) ? state.roomsVisited : [...state.roomsVisited, roomId],
  };
}

function killHeroes(state: GameState, ids: string[]): GameState {
  let next = state;
  for (const id of ids) next = killHero(next, id);
  return next;
}

describe('adaptive prototype branches on shipped Z1-Z3 content', () => {
  it('handles the death of each of the five heroes with drops, flags and party invariants', async () => {
    const db = await shippedContent();
    expect(db.heroes.map((hero) => hero.id)).toEqual(['gleb', 'lera', 'timur', 'sonya', 'mark']);

    for (const def of db.heroes) {
      const base = createNewGame(db, 11);
      const group = base.groups.find((entry) => entry.members.includes(def.id));
      if (!group) throw new Error(`group:${def.id}`);
      const withBag: GameState = { ...base, storyBag: ['key_parlor'] };

      const next = killHero(withBag, def.id);
      const hero = heroById(next, def.id);
      expect(hero.alive, def.id).toBe(false);
      expect(hero.hp, def.id).toBe(0);
      expect(hero.uniqueItem, def.id).toBeNull();
      expect(hero.slots, def.id).toEqual([null, null]);
      expect(hero.groupId, def.id).toBe('');
      expect(next.flags[`hero_${def.id}_dead`], def.id).toBe(true);
      expect(next.storyBag, def.id).toEqual(['key_parlor']);

      const dropped = next.floorItems[group.roomId] ?? [];
      expect(dropped, def.id).toEqual(
        expect.arrayContaining([{ itemId: def.uniqueItem, x: group.x, y: group.y }]),
      );
      if (def.id === 'gleb') {
        expect(dropped).toEqual(
          expect.arrayContaining([{ itemId: 'medkit', x: group.x, y: group.y }]),
        );
      }
      expect(validatePartyInvariants(next), def.id).toEqual([]);
    }
  });

  it('never drops spare items on hero death', async () => {
    const db = await shippedContent();
    const spares = [
      ['gleb', 'thermal_lamp_spare'],
      ['sonya', 'lockpicks_spare'],
      ['timur', 'restorer_kit_spare'],
    ] as const;

    for (const [heroId, spareId] of spares) {
      const base = createNewGame(db, 12);
      const carrying: GameState = {
        ...base,
        heroes: base.heroes.map((hero) =>
          hero.id === heroId
            ? { ...hero, slots: [spareId, null] as [string | null, string | null] }
            : hero,
        ),
      };
      const next = killHero(carrying, heroId);
      expect(next.storyBag).not.toContain(spareId);
      expect(Object.values(next.floorItems).flat().some((item) => item.itemId === spareId)).toBe(false);
    }
  });

  it('grants thermal_lamp_spare, lockpicks_spare and restorer_kit_spare only after the owner dies, once', async () => {
    const db = await shippedContent();

    const deadGleb = killHero(createNewGame(db, 21), 'gleb');
    const boxIo = makeIo();
    const boxed = await runEvent(deadGleb, eventById(db, 'ev_box_equipment'), ctx(deadGleb, db, 'group_a'), boxIo);
    expect(boxed.storyBag).toContain('thermal_lamp_spare');
    expect(boxed.flags.box_spare_taken).toBe(true);
    expect(boxIo.says).toContain('ev.box_equipment.2');
    const boxAgainIo = makeIo();
    const boxedAgain = await runEvent(boxed, eventById(db, 'ev_box_equipment'), ctx(boxed, db, 'group_a'), boxAgainIo);
    expect(boxedAgain.storyBag.filter((item) => item === 'thermal_lamp_spare')).toHaveLength(1);
    expect(boxAgainIo.says).toContain('ev.box_equipment.3');

    const livingSonya = createNewGame(db, 21);
    const hookAliveIo = makeIo();
    const hookAlive = await runEvent(
      livingSonya,
      eventById(db, 'ev_z2_hook_spare'),
      ctx(livingSonya, db, 'group_a'),
      hookAliveIo,
    );
    expect(hookAlive.storyBag).not.toContain('lockpicks_spare');
    expect(hookAlive.flags.lockpicks_spare_taken).toBeUndefined();
    expect(hookAliveIo.says).toEqual(['ev.z2_hook_spare.1']);

    const deadSonya = killHero(createNewGame(db, 21), 'sonya');
    const hookIo = makeIo();
    const hooked = await runEvent(deadSonya, eventById(db, 'ev_z2_hook_spare'), ctx(deadSonya, db, 'group_a'), hookIo);
    expect(hooked.storyBag).toContain('lockpicks_spare');
    expect(hooked.flags.lockpicks_spare_taken).toBe(true);
    expect(hookIo.says).toEqual(['ev.z2_hook_spare.2']);
    const hookAgain = await runEvent(hooked, eventById(db, 'ev_z2_hook_spare'), ctx(hooked, db, 'group_a'), makeIo());
    expect(hookAgain.storyBag.filter((item) => item === 'lockpicks_spare')).toHaveLength(1);

    const livingTimur = createNewGame(db, 21);
    const restorerAliveIo = makeIo();
    const restorerAlive = await runEvent(
      livingTimur,
      eventById(db, 'ev_box_restorer_spare'),
      ctx(livingTimur, db, 'group_a'),
      restorerAliveIo,
    );
    expect(restorerAlive.storyBag).not.toContain('restorer_kit_spare');
    expect(restorerAlive.flags.restorer_kit_spare_taken).toBeUndefined();
    expect(restorerAliveIo.says).toEqual(['ev.box_restorer_spare.2']);

    const deadTimur = killHero(createNewGame(db, 21), 'timur');
    const restorerIo = makeIo();
    const restored = await runEvent(
      deadTimur,
      eventById(db, 'ev_box_restorer_spare'),
      ctx(deadTimur, db, 'group_a'),
      restorerIo,
    );
    expect(restored.storyBag).toContain('restorer_kit_spare');
    expect(restored.flags.restorer_kit_spare_taken).toBe(true);
    expect(restorerIo.says).toEqual(['ev.box_restorer_spare.1']);
    const restoredAgain = await runEvent(
      restored,
      eventById(db, 'ev_box_restorer_spare'),
      ctx(restored, db, 'group_a'),
      makeIo(),
    );
    expect(restoredAgain.storyBag.filter((item) => item === 'restorer_kit_spare')).toHaveLength(1);
  });

  it('uses spare items in their adaptive puzzle branches', async () => {
    const db = await shippedContent();

    const deadGleb: GameState = { ...killHero(createNewGame(db, 22), 'gleb'), storyBag: ['thermal_lamp_spare'] };
    const wallIo = makeIo();
    const wall = await runEvent(deadGleb, eventById(db, 'ev_kitchen_wall'), ctx(deadGleb, db, 'group_a'), wallIo);
    expect(wall.flags.z2_wall_found).toBe(true);
    expect(wallIo.longSpecs).toEqual([]);
    expect(wallIo.says).toContain('ev.kitchen_wall.thermal');

    const deadSonya: GameState = { ...killHero(createNewGame(db, 22), 'sonya'), storyBag: ['lockpicks_spare'] };
    const doorIo = makeIo();
    const opened = await runEvent(
      deadSonya,
      eventById(db, 'ev_z2_parlor_door'),
      ctx(deadSonya, db, 'group_a'),
      doorIo,
    );
    expect(doorIo.longSpecs[0]).toMatchObject({ id: 'break_lock', durationMs: 1200 });
    expect(opened.flags.lock_parlor_open).toBe(true);
    expect(opened.storyBag).toContain('lockpicks_spare');
    expect(opened.groups.find((group) => group.id === 'group_a')?.roomId).toBe('z3_parlor');

    const deadTimur: GameState = { ...killHero(createNewGame(db, 22), 'timur'), storyBag: ['restorer_kit_spare'] };
    const ropeIo = makeIo();
    const cut = await runEvent(
      deadTimur,
      eventById(db, 'ev_chandelier_rope'),
      ctx(deadTimur, db, 'group_a'),
      ropeIo,
    );
    expect(ropeIo.longSpecs[0]).toMatchObject({ id: 'cut_rope_spare', durationMs: 900 });
    expect(ropeIo.qtes).toContain('qte_chandelier');
    expect(cut.flags.z3_chandelier_down).toBe(true);
    expect(cut.storyBag).toContain('restorer_kit_spare');
    expect(ropeIo.battles).toEqual([{ encounterId: 'enc_butler', outcome: 'victory' }]);
  });

  it('stops the tutorial battle event on GroupWipe and lets the second group trigger it', async () => {
    const db = await shippedContent();
    let base = placeGroups(createNewGame(db, 23), db, 'z1_vestibule', 'entry');
    base = { ...base, flags: { ...base.flags, read_note_01: true } };

    const wipeIo = makeIo({
      battle: (state) => ({ outcome: 'groupWipe', state: groupWipe(state, 'group_a') }),
    });
    const wiped = await runEvent(
      base,
      eventById(db, 'ev_z1_corridor_door'),
      ctx(base, db, 'group_a'),
      wipeIo,
    );
    expect(wipeIo.battles).toEqual([{ encounterId: 'enc_tutorial_shadow', outcome: 'groupWipe' }]);
    expect(wiped.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(wiped.activeGroupId).toBe('group_b');
    expect(wiped.flags.tutorial_shadow_done).toBeUndefined();
    expect(wiped.flags.z1_corridor_open).toBeUndefined();
    expect(wiped.counters.encounter_cooldown).toBe(20);
    expect((wiped.floorItems.z1_vestibule ?? []).map((item) => item.itemId)).toEqual(
      expect.arrayContaining(['thermal_lamp', 'flash_camera', 'lockpicks']),
    );
    expect(validatePartyInvariants(wiped)).toEqual([]);

    const retryIo = makeIo();
    const retried = await runEvent(
      wiped,
      eventById(db, 'ev_z1_corridor_door'),
      ctx(wiped, db, 'group_b'),
      retryIo,
    );
    expect(retryIo.battles).toEqual([{ encounterId: 'enc_tutorial_shadow', outcome: 'victory' }]);
    expect(retried.flags.tutorial_shadow_done).toBe(true);
    expect(retried.flags.z1_corridor_open).toBe(true);
  });

  it('handles GroupWipe from qte_plaster failure without repeating the trap for the second group', async () => {
    const db = await shippedContent();
    let base = killHeroes(createNewGame(db, 24), ['lera', 'sonya']);
    base = placeGroups(base, db, 'z2_corridor', 'from_vestibule');
    base = {
      ...base,
      heroes: base.heroes.map((hero) => (hero.id === 'gleb' ? { ...hero, hp: 6 } : hero)),
    };

    const failIo = makeIo({ qteOk: false });
    const wiped = await runEvent(
      base,
      eventById(db, 'ev_z2_corridor_first'),
      ctx(base, db, 'group_a'),
      failIo,
    );
    expect(failIo.qtes).toEqual(['qte_plaster']);
    expect(wiped.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(wiped.activeGroupId).toBe('group_b');
    expect(wiped.flags.z2_corridor_seen).toBe(true);
    expect(wiped.flags.z2_plaster_trap_done).toBe(true);
    expect(wiped.flags.hero_gleb_dead).toBe(true);
    expect(wiped.counters.encounter_cooldown).toBe(20);
    expect((wiped.floorItems.z2_corridor ?? []).map((item) => item.itemId)).toEqual(
      expect.arrayContaining(['thermal_lamp', 'medkit']),
    );
    expect(validatePartyInvariants(wiped)).toEqual([]);

    const secondIo = makeIo({ qteOk: false });
    const second = await runEvent(
      wiped,
      eventById(db, 'ev_z2_corridor_first'),
      ctx(wiped, db, 'group_b'),
      secondIo,
    );
    expect(secondIo.qtes).toEqual([]);
    expect(secondIo.says).toEqual([]);
    expect(second.flags.z2_plaster_trap_done).toBe(true);
    expect(second.groups.map((group) => group.id)).toEqual(['group_b']);
  });

  it('handles GroupWipe from qte_chandelier failure and triggers the boss for the second group on enter', async () => {
    const db = await shippedContent();
    let base = killHeroes(createNewGame(db, 25), ['lera', 'sonya']);
    base = placeGroups(base, db, 'z3_dining', 'from_parlor');
    base = {
      ...base,
      heroes: base.heroes.map((hero) => (hero.id === 'gleb' ? { ...hero, hp: 10 } : hero)),
    };

    const failIo = makeIo({ qteOk: false });
    const wiped = await runEvent(
      base,
      eventById(db, 'ev_chandelier_qte'),
      ctx(base, db, 'group_a'),
      failIo,
    );
    expect(failIo.qtes).toEqual(['qte_chandelier']);
    expect(wiped.flags.z3_chandelier_cut).toBe(true);
    expect(wiped.flags.z3_chandelier_down).toBe(true);
    expect(wiped.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(wiped.activeGroupId).toBe('group_b');
    expect(wiped.flags.boss_butler_intro_seen).toBeUndefined();
    expect(wiped.flags.boss_butler_dead).toBeUndefined();
    expect(failIo.battles).toEqual([]);
    expect(validatePartyInvariants(wiped)).toEqual([]);

    const enterIo = makeIo();
    const entered = await runEvent(
      wiped,
      eventById(db, 'ev_z3_dining_enter'),
      ctx(wiped, db, 'group_b'),
      enterIo,
    );
    expect(entered.flags.boss_butler_intro_seen).toBe(true);
    expect(enterIo.battles).toEqual([{ encounterId: 'enc_butler', outcome: 'victory' }]);
    expect(entered.flags.boss_butler_dead).toBe(true);
    expect(entered.floorItems.z3_dining).toContainEqual({ itemId: 'galoshes', x: 19, y: 10 });
    expect(enterIo.calls).toContain('autosave');
  });

  it('handles GroupWipe on the boss, retriggers only the short intro and drops the party tools in the dining hall', async () => {
    const db = await shippedContent();
    const base = placeGroups(createNewGame(db, 26), db, 'z3_dining', 'from_parlor');
    const state: GameState = {
      ...base,
      flags: { ...base.flags, z3_chandelier_down: true },
    };

    const wipeIo = makeIo({
      battle: (current) => ({ outcome: 'groupWipe', state: groupWipe(current, 'group_a') }),
    });
    const wiped = await runEvent(
      state,
      eventById(db, 'ev_boss_butler_intro'),
      ctx(state, db, 'group_a'),
      wipeIo,
    );
    expect(wipeIo.battles).toEqual([{ encounterId: 'enc_butler', outcome: 'groupWipe' }]);
    expect(wiped.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(wiped.activeGroupId).toBe('group_b');
    expect(wiped.flags.boss_butler_intro_seen).toBe(true);
    expect(wiped.flags.boss_butler_dead).toBeUndefined();
    expect(wipeIo.calls).not.toContain('autosave');
    expect((wiped.floorItems.z3_dining ?? []).map((item) => item.itemId)).toEqual(
      expect.arrayContaining(['thermal_lamp', 'flash_camera', 'lockpicks']),
    );
    expect(validatePartyInvariants(wiped)).toEqual([]);

    const retryIo = makeIo();
    const retried = await runEvent(
      wiped,
      eventById(db, 'ev_z3_dining_enter'),
      ctx(wiped, db, 'group_b'),
      retryIo,
    );
    expect(retryIo.says).toContain('ev.boss_butler_intro.short');
    expect(retryIo.says).not.toContain('ev.boss_butler_intro.1');
    expect(retryIo.battles).toEqual([{ encounterId: 'enc_butler', outcome: 'victory' }]);
    expect(retried.flags.boss_butler_dead).toBe(true);
    expect(retried.floorItems.z3_dining).toContainEqual({ itemId: 'galoshes', x: 19, y: 10 });
    expect(retryIo.calls).toContain('autosave');
  });

  it('resolves ending_0 when group wipes leave all five heroes dead', async () => {
    const db = await shippedContent();
    let state = createNewGame(db, 27);
    state = groupWipe(state, 'group_a');
    expect(state.groups.map((group) => group.id)).toEqual(['group_b']);
    state = groupWipe(state, 'group_b');
    expect(state.groups).toEqual([]);
    expect(state.activeGroupId).toBe('');
    expect(state.heroes.every((hero) => !hero.alive)).toBe(true);
    for (const hero of db.heroes) expect(state.flags[`hero_${hero.id}_dead`]).toBe(true);
    expect(resolveEnding(db.endings, state).id).toBe('ending_0');
    expect(validatePartyInvariants(state)).toEqual([]);
  });

  it('cancels and interrupts long actions without applying following branch actions', async () => {
    const db = await shippedContent();

    const single = placeGroups(killHeroes(createNewGame(db, 28), ['timur', 'mark']), db, 'z3_east_hall', 'from_dining');
    const soloIo = makeIo();
    const crossed = await runEvent(
      single,
      eventById(db, 'ev_service_window'),
      ctx(single, db, 'group_a'),
      soloIo,
    );
    expect(soloIo.longSpecs[0]).toMatchObject({
      id: 'climb_window',
      durationMs: 4000,
      fastDurationMs: 1200,
      interruptOnEncounter: false,
    });
    expect(crossed.flags.lock_east_open).toBe(true);
    expect(crossed.flags.z3_service_window_used).toBe(true);
    expect(crossed.groups.find((group) => group.id === 'group_a')?.roomId).toBe('z4_corridor');

    const both = placeGroups(createNewGame(db, 28), db, 'z3_east_hall', 'from_dining');
    const bothIo = makeIo();
    await runEvent(both, eventById(db, 'ev_service_window'), ctx(both, db, 'group_a'), bothIo);
    expect(bothIo.longSpecs[0]?.durationMs).toBe(1200);

    const cancelIo = makeIo({ longAction: () => 'cancelled' });
    const cancelled = await runEvent(
      single,
      eventById(db, 'ev_service_window'),
      ctx(single, db, 'group_a'),
      cancelIo,
    );
    expect(cancelIo.longSpecs).toHaveLength(1);
    expect(cancelled.flags.lock_east_open).toBeUndefined();
    expect(cancelled.flags.z3_service_window_used).toBeUndefined();
    expect(cancelled.groups.find((group) => group.id === 'group_a')?.roomId).toBe('z3_east_hall');
    expect(cancelIo.says).not.toContain('ev.service_window.done');

    const deadGleb = killHero(createNewGame(db, 28), 'gleb');
    const interruptIo = makeIo({ longAction: () => 'interrupted' });
    const interrupted = await runEvent(
      deadGleb,
      eventById(db, 'ev_kitchen_wall'),
      ctx(deadGleb, db, 'group_a'),
      interruptIo,
    );
    expect(interruptIo.longSpecs[0]).toMatchObject({
      id: 'knock_wall',
      durationMs: 5000,
      interruptOnEncounter: true,
    });
    expect(interrupted.flags.z2_wall_found).toBeUndefined();
    expect(interruptIo.says).toContain('ev.kitchen_wall.remark');
    expect(interruptIo.says).not.toContain('ev.kitchen_wall.knock');

    const knifed: GameState = { ...killHero(createNewGame(db, 28), 'timur'), storyBag: ['kitchen_knife'] };
    const ropeInterruptIo = makeIo({ longAction: () => 'interrupted' });
    const ropeInterrupted = await runEvent(
      knifed,
      eventById(db, 'ev_chandelier_rope'),
      ctx(knifed, db, 'group_a'),
      ropeInterruptIo,
    );
    expect(ropeInterruptIo.longSpecs[0]).toMatchObject({
      id: 'cut_rope_knife',
      durationMs: 4000,
      interruptOnEncounter: true,
    });
    expect(ropeInterruptIo.qtes).toEqual([]);
    expect(ropeInterrupted.flags.z3_chandelier_down).toBeUndefined();
    expect(ropeInterrupted.storyBag).toContain('kitchen_knife');
  });

  it('plays adaptive branches with tutorial hints disabled (content logic never depends on ui_tut_* flags)', async () => {
    const db = await shippedContent();
    const contentText = JSON.stringify({
      events: db.events,
      rooms: db.rooms,
      encounters: db.encounters,
      heroes: db.heroes,
      items: db.items,
      monsters: db.monsters,
    });
    expect(contentText).not.toContain('ui_tut_');

    const fresh = createNewGame(db, 29);
    expect(Object.keys(fresh.flags).filter((flag) => flag.startsWith('ui_tut_'))).toEqual([]);

    const introIo = makeIo();
    let intro = await runEvent(fresh, eventById(db, 'ev_intro_porch'), ctx(fresh, db, 'group_a'), introIo);
    expect(intro.flags.intro_porch_seen).toBe(true);
    intro = await runEvent(intro, eventById(db, 'ev_enter_house'), ctx(intro, db, 'group_a'), introIo);
    expect(intro.flags.front_door_sealed).toBe(true);
    expect(intro.groups.every((group) => group.roomId === 'z1_vestibule')).toBe(true);
    intro = await runEvent(intro, eventById(db, 'ev_intro_vestibule'), ctx(intro, db, 'group_a'), introIo);
    expect(intro.flags.intro_vestibule_seen).toBe(true);
    expect(Object.keys(intro.flags).filter((flag) => flag.startsWith('ui_tut_'))).toEqual([]);

    const deadGleb = killHero(fresh, 'gleb');
    expect(Object.keys(deadGleb.flags).filter((flag) => flag.startsWith('ui_tut_'))).toEqual([]);
    const io = makeIo();
    const after = await runEvent(deadGleb, eventById(db, 'ev_box_equipment'), ctx(deadGleb, db, 'group_a'), io);
    expect(after.storyBag).toContain('thermal_lamp_spare');
    expect(Object.keys(after.flags).filter((flag) => flag.startsWith('ui_tut_'))).toEqual([]);
  });

  it('opens save points and autosaves on boss victory and before the prototype end screen', async () => {
    const db = await shippedContent();
    expect(db.rooms.find((room) => room.id === 'z1_vestibule')?.savePoint).toBe(true);
    expect(db.rooms.find((room) => room.id === 'z3_parlor')?.savePoint).toBe(true);

    const z1 = placeGroups(createNewGame(db, 30), db, 'z1_vestibule', 'entry');
    const z1Io = makeIo();
    const z1State = await runEvent(z1, eventById(db, 'ev_save_z1'), ctx(z1, db, 'group_a'), z1Io);
    expect(z1Io.calls).toEqual(['openSave']);
    expect(z1State).toEqual(z1);

    const z3 = placeGroups(createNewGame(db, 30), db, 'z3_parlor', 'from_corridor');
    const z3Io = makeIo();
    const z3State = await runEvent(z3, eventById(db, 'ev_save_z3'), ctx(z3, db, 'group_a'), z3Io);
    expect(z3Io.calls).toEqual(['openSave']);
    expect(z3State).toEqual(z3);

    const victoryBase = placeGroups(createNewGame(db, 30), db, 'z3_dining', 'from_parlor');
    const victoryIo = makeIo();
    const victory = await runEvent(
      victoryBase,
      eventById(db, 'ev_boss_butler_victory'),
      ctx(victoryBase, db, 'group_a'),
      victoryIo,
    );
    expect(victory.flags.boss_butler_dead).toBe(true);
    expect(victory.floorItems.z3_dining).toContainEqual({ itemId: 'galoshes', x: 19, y: 10 });
    expect(victoryIo.calls).toContain('autosave');

    const snapshot = await loadContent(
      async (file) => readFileSync(path.resolve('content-src/prototype', file), 'utf8'),
      SNAPSHOT_MANIFEST_PATH,
    );
    const endBase = placeGroups(createNewGame(snapshot, 30), snapshot, 'z4_corridor', 'from_window');
    const endIo = makeIo();
    const ended = await runEvent(endBase, eventById(snapshot, 'ev_proto_end'), ctx(endBase, snapshot, 'group_a'), endIo);
    expect(ended.flags.proto_end_seen).toBe(true);
    expect(endIo.calls).toEqual(['autosave', 'prototypeEnd']);
  });
});
