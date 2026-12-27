import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyBattleResult } from '../../../src/battle/applyBattle';
import { playBattle } from '../../../src/battle/BattleEngine';
import {
  CASSETTE_01_HEARD_FLAG,
  READ_FRESCO_07_FLAG,
  SEVERSKY_VULNERABLE_AFTER,
} from '../../../src/battle/fullBattleConfig';
import { buildBattle } from '../../../src/battle/setup';
import type { Command } from '../../../src/battle/types';
import { isVulnerableAfter } from '../../../src/battle/vulnerability';
import { loadContent, signatureOf, type ContentDB } from '../../../src/core/ContentLoader';
import {
  COLLAPSE_DAMAGE,
  COLLAPSE_INTERVAL_MS,
  TIMER_KIND_COLLAPSE,
} from '../../../src/core/timersConfig';
import { Rng } from '../../../src/core/Rng';
import type { GameState } from '../../../src/core/schemas';
import { PlanSchema } from '../../../src/core/schemas';
import { activeGroup, heroById } from '../../../src/core/state';
import {
  ENDING_1_ID,
  ENDING_2_ID,
  ENDING_3_ID,
  ENDING_3_VARIANT_FINISHED,
  ENDING_3_VARIANT_LEFT_WITH_TRUTH,
  ENDING_3_VARIANT_UNFINISHED,
  ENDING_4_ID,
  ENDING_5_ID,
  GAME_OVER_ENDING_ID,
  materializeTestSave,
  resolveEnding,
  resolveEndingText,
} from '../../../src/systems/EndingSystem';
import { eventById, runEvent, type EventIO } from '../../../src/systems/EventRunner';
import { applyFinalChoice, isFinalChoiceAvailable } from '../../../src/systems/FinalChoiceSystem';
import { createNewGame } from '../../../src/systems/GameFactory';
import { bagAdd } from '../../../src/systems/InventorySystem';
import { teleportGroup } from '../../../src/systems/MovementSystem';
import { killHero } from '../../../src/systems/PartySystem';
import { applyExpiredCollapses, startCollapseTimers, tickTimers } from '../../../src/systems/TimerSystem';
import { validateAt } from '../../../tools/validate-content';

const publicRoot = path.resolve('public');
const TRUTH_IDS = [
  'fresco_01',
  'fresco_02',
  'fresco_03',
  'fresco_04',
  'fresco_05',
  'fresco_07',
  'note_02',
  'note_04',
  'note_07',
  'note_08',
  'cassette_01',
] as const;
const ALL_DOC_IDS = [
  'note_01',
  'fresco_01',
  'note_02',
  'fresco_02',
  'note_03',
  'note_04',
  'fresco_03',
  'cassette_01',
  'note_05',
  'fresco_04',
  'note_06',
  'fresco_05',
  'cassette_02',
  'note_07',
  'fresco_06',
  'fresco_07',
  'note_08',
] as const;
const FULL_ROOM_IDS = [
  'z1_porch',
  'z1_vestibule',
  'z1_cloakroom',
  'z2_corridor',
  'z2_kitchen',
  'z2_pantry',
  'z3_parlor',
  'z3_dining',
  'z3_east_hall',
  'z4_corridor',
  'z4_darkroom',
  'z4_studio',
  'z5_greenhouse',
  'z5_pumproom',
  'z5_gazebo',
  'z6_stairs',
  'z6_workshop',
  'z6_top',
  'z7_entry',
  'z7_vault',
  'z8_gallery',
  'z8_hall',
] as const;

async function loadFullContent(): Promise<ContentDB> {
  return loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
}

function severskyPolicy(engine: {
  status: () => { kind: string; heroId?: string };
  combatant: (id: string) => { fog?: boolean };
  enemyIds: () => string[];
}): Command {
  const status = engine.status();
  if (status.kind !== 'input') return { type: 'attack', targetIndex: 0 };
  if (status.heroId === 'lera' && engine.combatant('boss_seversky').fog) {
    return { type: 'item', itemId: 'flash_camera', targetIndex: 0 };
  }
  const ids = engine.enemyIds();
  const shadowIndex = ids.findIndex((id) => id !== 'boss_seversky');
  if (shadowIndex >= 0) return { type: 'attack', targetIndex: shadowIndex };
  return { type: 'attack', targetIndex: 0 };
}

function makeIo(): EventIO & { battles: string[]; endings: number } {
  const battles: string[] = [];
  let endings = 0;
  return {
    battles,
    get endings() {
      return endings;
    },
    say: async () => undefined,
    qte: async () => true,
    openNote: async () => undefined,
    openFresco: async () => undefined,
    startBattle: async (state, encounterId) => {
      battles.push(encounterId);
      const content = await loadFullContent();
      const config = buildBattle(state, content, encounterId);
      config.god = true;
      const result = playBattle(config, severskyPolicy);
      const next = applyBattleResult(state, result, content, {
        roomId: activeGroup(state)?.roomId,
      });
      return { outcome: result.outcome, state: next };
    },
    autosave: async () => undefined,
    ending: async () => {
      endings += 1;
    },
    sync: () => undefined,
  };
}

function place(content: ContentDB, state: GameState, roomId: string, spawn: string): GameState {
  const group = activeGroup(state);
  if (!group) throw new Error('group');
  return teleportGroup(state, content, group.id, roomId, spawn);
}

async function run(
  content: ContentDB,
  state: GameState,
  eventId: string,
  io: EventIO = makeIo(),
): Promise<GameState> {
  const groupId = activeGroup(state)?.id;
  if (!groupId) throw new Error('group');
  return runEvent(state, eventById(content, eventId), {
    groupId,
    content,
    rng: Rng.fromState(state.rngState),
    god: false,
    signatureOf: (heroId) => signatureOf(content, heroId),
  }, io);
}

describe('full content Z8 and finale (#107)', () => {
  it('validates 22 rooms, 17 documents and 11 truth records, and keeps the prototype snapshot green', async () => {
    const full = await validateAt('public');
    expect(full.errors).toEqual([]);
    expect(full.mode).toBe('full');
    expect(full.content.rooms.map((room) => room.id)).toEqual([...FULL_ROOM_IDS]);
    expect(full.content.notes.map((note) => note.id).sort()).toEqual([...ALL_DOC_IDS].sort());
    expect(full.content.notes).toHaveLength(17);
    expect(full.content.notes.filter((note) => note.truth === 1).map((note) => note.id).sort()).toEqual(
      [...TRUTH_IDS].sort(),
    );
    expect(full.content.items.some((item) => item.id === 'key_hall_2')).toBe(true);
    expect(full.content.items.some((item) => item.id === 'lens_tower')).toBe(true);
    expect(full.content.monsters.some((monster) => monster.id === 'boss_seversky')).toBe(true);

    const snapshot = await validateAt('content-src/prototype', 'prototype');
    expect(snapshot.errors).toEqual([]);
    expect(snapshot.content.rooms.some((room) => room.id === 'z8_gallery')).toBe(false);
  });

  it('connects the Z7 secret stairs to z8_gallery without a break', async () => {
    const content = await loadFullContent();
    const vault = content.rooms.find((room) => room.id === 'z7_vault');
    expect(vault?.exits.some((exit) => exit.to === 'z8_gallery') || vault?.interactables.some((entry) => entry.event === 'ev_secret_stairs')).toBe(true);

    let locked = place(content, createNewGame(content, 31), 'z7_vault', 'from_entry');
    locked = await run(content, locked, 'ev_secret_stairs');
    expect(activeGroup(locked)?.roomId).toBe('z7_vault');

    let open = place(content, createNewGame(content, 32), 'z7_vault', 'from_entry');
    open = { ...open, flags: { ...open.flags, boss_keeper_dead: true } };
    open = await run(content, open, 'ev_secret_stairs');
    expect(activeGroup(open)?.roomId).toBe('z8_gallery');
    const back = content.rooms.find((room) => room.id === 'z8_gallery')?.exits.find((exit) => exit.to === 'z7_vault');
    expect(back).toBeDefined();
    expect(back?.requires).toBeUndefined();
  });

  it('hides key_hall_2 behind plaster, opens the projector niche with note_08, and reads fresco_07', async () => {
    const content = await loadFullContent();
    let state = place(content, createNewGame(content, 33), 'z8_gallery', 'from_vault');
    state = await run(content, state, 'ev_key_hall_2');
    expect(state.storyBag).toContain('key_hall_2');

    const blocked = await run(content, place(content, createNewGame(content, 34), 'z8_gallery', 'from_vault'), 'ev_projector');
    expect(blocked.notesFound).not.toContain('note_08');

    let projector = bagAdd(bagAdd(place(content, createNewGame(content, 35), 'z8_gallery', 'from_vault'), 'lens_tower'), 'cassette_01');
    projector = await run(content, projector, 'ev_projector');
    expect(projector.flags.z8_niche_open).toBe(true);
    projector = await run(content, projector, 'ev_note_08');
    expect(projector.notesFound).toContain('note_08');
    expect(projector.counters.truth_count).toBe(1);

    let fresco = place(content, createNewGame(content, 36), 'z8_hall', 'from_gallery');
    fresco = await run(content, fresco, 'ev_fresco_07');
    expect(fresco.notesFound).toContain('fresco_07');
    expect(fresco.flags.read_fresco_07).toBe(true);
    expect(fresco.counters.truth_count).toBe(1);
    expect(content.notes.find((note) => note.id === 'cassette_01')?.truth).toBe(1);
  });

  it('opens lock_hall only with both keys and keeps the gallery return open', async () => {
    const content = await loadFullContent();
    const hallExit = content.rooms.find((room) => room.id === 'z8_gallery')?.exits.find((exit) => exit.to === 'z8_hall');
    expect(hallExit?.requires?.flag).toBe('lock_hall_open');

    let missing = bagAdd(place(content, createNewGame(content, 37), 'z8_gallery', 'from_vault'), 'key_hall_1');
    missing = await run(content, missing, 'ev_lock_hall');
    expect(missing.flags.lock_hall_open).not.toBe(true);

    let both = bagAdd(bagAdd(place(content, createNewGame(content, 38), 'z8_gallery', 'from_vault'), 'key_hall_1'), 'key_hall_2');
    both = await run(content, both, 'ev_lock_hall');
    expect(both.flags.lock_hall_open).toBe(true);
    expect(both.storyBag).not.toContain('key_hall_1');
    expect(both.storyBag).not.toContain('key_hall_2');
    expect(activeGroup(both)?.roomId).toBe('z8_hall');
    const back = content.rooms.find((room) => room.id === 'z8_hall')?.exits.find((exit) => exit.to === 'z8_gallery');
    expect(back?.requires).toBeUndefined();
  });

  it('runs Z8 collapse timers that damage over time without sealing exits', async () => {
    const content = await loadFullContent();
    let state = place(content, createNewGame(content, 39), 'z8_hall', 'from_gallery');
    state = startCollapseTimers(state, 'z8_hall');
    expect(state.timers.some((timer) => timer.kind === TIMER_KIND_COLLAPSE && timer.roomId === 'z8_hall')).toBe(true);
    const leaderId = activeGroup(state)?.members[0];
    if (!leaderId) throw new Error('leader');
    const before = heroById(state, leaderId).hp;
    const ticked = tickTimers(state, COLLAPSE_INTERVAL_MS, { paused: false });
    state = applyExpiredCollapses(ticked.state, ticked.expired);
    expect(heroById(state, leaderId).hp).toBe(before - COLLAPSE_DAMAGE);
    expect(content.rooms.find((room) => room.id === 'z8_hall')?.exits.find((exit) => exit.to === 'z8_gallery')?.requires).toBeUndefined();
    expect(state.timers.some((timer) => timer.kind === TIMER_KIND_COLLAPSE)).toBe(true);
  });

  it('makes boss_seversky vulnerable through fresco_07 or cassette_01_heard and not otherwise', async () => {
    const content = await loadFullContent();
    const boss = content.monsters.find((monster) => monster.id === 'boss_seversky');
    expect(boss).toMatchObject({
      pattern: 'seversky',
      boss: true,
      noFlee: true,
      fog: true,
      hp: 200,
      atk: 14,
      def: 4,
      spd: 5,
    });
    expect(boss?.summon).toEqual({ monsterId: 'wet_shadow', count: 'aliveMinusOne' });
    expect(boss?.vulnerableAfter).toEqual([...SEVERSKY_VULNERABLE_AFTER]);
    expect(isVulnerableAfter({}, boss?.vulnerableAfter)).toBe(false);
    expect(isVulnerableAfter({ [READ_FRESCO_07_FLAG]: true }, boss?.vulnerableAfter)).toBe(true);
    expect(isVulnerableAfter({ [CASSETTE_01_HEARD_FLAG]: true }, boss?.vulnerableAfter)).toBe(true);

    const encounter = content.encounters.find((entry) => entry.id === 'enc_boss_seversky');
    expect(encounter).toMatchObject({ kind: 'boss', noFlee: true });

    const start = place(content, createNewGame(content, 40), 'z8_hall', 'from_gallery');
    const frescoFight = await run(
      content,
      { ...start, flags: { ...start.flags, read_fresco_07: true } },
      'ev_boss_seversky_intro',
      makeIo(),
    );
    expect(frescoFight.flags.boss_seversky_dead).toBe(true);

    const cassetteStart = place(content, createNewGame(content, 41), 'z8_hall', 'from_gallery');
    const cassetteFight = await run(
      content,
      { ...cassetteStart, flags: { ...cassetteStart.flags, cassette_01_heard: true } },
      'ev_boss_seversky_intro',
      makeIo(),
    );
    expect(cassetteFight.flags.boss_seversky_dead).toBe(true);
  });

  it('offers finish/leave only after the boss when truth_count >= 5', async () => {
    const content = await loadFullContent();
    let low = place(content, createNewGame(content, 42), 'z8_hall', 'from_gallery');
    low = { ...low, flags: { ...low.flags, boss_seversky_dead: true }, counters: { ...low.counters, truth_count: 4 } };
    expect(isFinalChoiceAvailable(low)).toBe(false);
    const lowIo = makeIo();
    low = await run(content, low, 'ev_final_choice', lowIo);
    expect(low.finalChoice).toBeNull();
    expect(lowIo.endings).toBe(1);

    let ready = place(content, createNewGame(content, 43), 'z8_hall', 'from_gallery');
    ready = {
      ...ready,
      flags: { ...ready.flags, boss_seversky_dead: true },
      counters: { ...ready.counters, truth_count: 5 },
    };
    expect(isFinalChoiceAvailable(ready)).toBe(true);
    const finishIo = makeIo();
    const finished = await run(content, applyFinalChoice(ready, 'finish'), 'ev_final_choice', finishIo);
    expect(finished.finalChoice).toBe('finish');
    expect(finishIo.endings).toBe(1);

    const leaveIo = makeIo();
    const left = await run(content, applyFinalChoice(ready, 'leave'), 'ev_final_choice', leaveIo);
    expect(left.finalChoice).toBe('leave');
    expect(leaveIo.endings).toBe(1);
  });

  it('resolves ending_0..ending_5, ending_3 variants, test saves and the 22-room plan', async () => {
    const content = await loadFullContent();
    expect(content.endings.map((ending) => ending.id)).toEqual([
      GAME_OVER_ENDING_ID,
      ENDING_5_ID,
      ENDING_4_ID,
      ENDING_3_ID,
      ENDING_2_ID,
      ENDING_1_ID,
    ]);

    const byId = new Map(content.testSaves.map((spec) => [spec.id, spec]));
    for (const ending of content.endings) {
      expect(content.testSaves.some((spec) => spec.endingId === ending.id)).toBe(true);
    }
    for (const spec of content.testSaves) {
      const state = materializeTestSave(content, spec);
      expect(resolveEnding(content.endings, state).id).toBe(spec.endingId);
    }

    const fiveFinish = materializeTestSave(content, byId.get('ending_5')!);
    expect(resolveEnding(content.endings, fiveFinish).id).toBe(ENDING_5_ID);
    const fourFinish = materializeTestSave(content, byId.get('ending_4')!);
    expect(resolveEnding(content.endings, fourFinish).id).toBe(ENDING_4_ID);

    const threeFinished = materializeTestSave(content, byId.get('ending_3_finished')!);
    expect(resolveEnding(content.endings, threeFinished).id).toBe(ENDING_3_ID);
    expect(resolveEndingText(threeFinished, content.endings).variant).toBe(ENDING_3_VARIANT_FINISHED);

    const leftWithTruth = materializeTestSave(content, byId.get('ending_3_left')!);
    expect(resolveEnding(content.endings, leftWithTruth).id).toBe(ENDING_3_ID);
    expect(resolveEndingText(leftWithTruth, content.endings).variant).toBe(ENDING_3_VARIANT_LEFT_WITH_TRUTH);

    const unfinished = materializeTestSave(content, byId.get('ending_3_unfinished')!);
    expect(resolveEnding(content.endings, unfinished).id).toBe(ENDING_3_ID);
    expect(resolveEndingText(unfinished, content.endings).variant).toBe(ENDING_3_VARIANT_UNFINISHED);
    expect(resolveEndingText(unfinished, content.endings).mentionFallen).toBe(false);
    const leftFour = {
      ...leftWithTruth,
      heroes: leftWithTruth.heroes.map((hero) =>
        hero.id === 'mark' ? { ...hero, alive: false, hp: 0 } : hero,
      ),
    };
    expect(resolveEndingText(leftFour, content.endings).mentionFallen).toBe(true);

    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_2')!)).id).toBe(ENDING_2_ID);
    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_1')!)).id).toBe(ENDING_1_ID);
    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_0')!)).id).toBe(
      GAME_OVER_ENDING_ID,
    );

    const plan = PlanSchema.parse(content.plan);
    expect(plan.rooms.map((room) => room.id).sort()).toEqual([...FULL_ROOM_IDS].sort());
    expect(plan.fog).toEqual([]);
    expect(plan.rooms.every((room) => room.links.length > 0)).toBe(true);
    const gallery = plan.rooms.find((room) => room.id === 'z8_gallery');
    expect(gallery?.links).toEqual(expect.arrayContaining(['z7_vault', 'z8_hall']));
  });

  it('lets a solo hero recover key_hall_2 with a spare kit after Timur dies', async () => {
    const content = await loadFullContent();
    let solo = bagAdd(createNewGame(content, 44), 'restorer_kit_spare');
    for (const heroId of ['gleb', 'lera', 'sonya', 'mark']) solo = killHero(solo, heroId);
    expect(solo.storyBag).toContain('restorer_kit_spare');
    solo = place(content, solo, 'z8_gallery', 'from_vault');
    solo = await run(content, solo, 'ev_key_hall_2');
    expect(solo.storyBag).toContain('key_hall_2');
  });
});
