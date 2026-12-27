import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyBattleResult } from '../../../src/battle/applyBattle';
import { playBattle } from '../../../src/battle/BattleEngine';
import { buildBattle } from '../../../src/battle/setup';
import type { Command } from '../../../src/battle/types';
import { loadContent, signatureOf, type ContentDB } from '../../../src/core/ContentLoader';
import { QTE_BEAM_FAIL_DAMAGE, QTE_BEAM_ID, QTE_BEAM_WINDOW_MS } from '../../../src/core/qteConfig';
import { REPAINT_LAYER_ID, REPAINT_ROOM_ID, REPAINT_STATE_REVEALED, REPAINT_STATE_SHIFTED } from '../../../src/core/repaintConfig';
import {
  RHYTHM_PUMP_ID,
  RHYTHM_PUMP_MAX_ATTEMPTS,
  RHYTHM_PUMP_PATTERN_MS,
  RHYTHM_PUMP_SOLVED_FLAG,
  RHYTHM_PUMP_TOLERANCE_MS,
} from '../../../src/core/rhythmConfig';
import { Rng } from '../../../src/core/Rng';
import type { GameState } from '../../../src/core/schemas';
import { activeGroup, heroById } from '../../../src/core/state';
import { eventById, runEvent, type EventIO } from '../../../src/systems/EventRunner';
import { createNewGame } from '../../../src/systems/GameFactory';
import { bagAdd } from '../../../src/systems/InventorySystem';
import { teleportGroup } from '../../../src/systems/MovementSystem';
import { killHero } from '../../../src/systems/PartySystem';
import { compareRhythm } from '../../../src/systems/RhythmPuzzleSystem';
import { validateAt } from '../../../tools/validate-content';

const publicRoot = path.resolve('public');

async function loadFullContent(): Promise<ContentDB> {
  return loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
}

function keeperPolicy(): Command {
  return { type: 'attack', targetIndex: 0 };
}

function makeIo(options: { qteOk?: boolean } = {}): EventIO & {
  qtes: { id: string; windowMs: number }[];
  battles: string[];
} {
  const qtes: { id: string; windowMs: number }[] = [];
  const battles: string[] = [];
  return {
    qtes,
    battles,
    say: async () => undefined,
    qte: async (spec) => {
      qtes.push({ id: spec.id, windowMs: spec.windowMs });
      return options.qteOk !== false;
    },
    openNote: async () => undefined,
    openFresco: async () => undefined,
    startBattle: async (state, encounterId) => {
      battles.push(encounterId);
      const config = buildBattle(state, await loadFullContent(), encounterId);
      const result = playBattle(config, keeperPolicy);
      const next = applyBattleResult(state, result, await loadFullContent(), {
        roomId: activeGroup(state)?.roomId,
      });
      return { outcome: result.outcome, state: next };
    },
    autosave: async () => undefined,
    ending: async () => undefined,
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
  return runEvent(state, eventById(content, eventId), {
    groupId: 'group_a',
    content,
    rng: Rng.fromState(state.rngState),
    god: false,
    signatureOf: (heroId) => signatureOf(content, heroId),
  }, io);
}

describe('full content Z6-Z7 (#105, #106)', () => {
  it('validates the expanded public pack and keeps the prototype snapshot green', async () => {
    const full = await validateAt('public');
    expect(full.errors).toEqual([]);
    expect(full.mode).toBe('full');
    expect(full.content.rooms.map((room) => room.id)).toEqual(
      expect.arrayContaining(['z6_stairs', 'z6_workshop', 'z6_top', 'z7_entry', 'z7_vault']),
    );
    expect(full.content.rooms.some((room) => room.id === 'z8_gallery')).toBe(false);

    const snapshot = await validateAt('content-src/prototype', 'prototype');
    expect(snapshot.errors).toEqual([]);
    expect(snapshot.content.events.some((event) => event.id === 'ev_proto_end')).toBe(true);
  });

  it('runs qte_beam at 1200 ms / 14 HP on the tower top', async () => {
    const content = await loadFullContent();
    const start = place(content, createNewGame(content, 21), 'z6_top', 'from_stairs');
    const leaderId = activeGroup(start)?.members[0];
    if (!leaderId) throw new Error('leader');
    const failIo = makeIo({ qteOk: false });
    const failed = await run(content, start, 'ev_qte_beam', failIo);
    expect(failIo.qtes).toEqual([{ id: QTE_BEAM_ID, windowMs: QTE_BEAM_WINDOW_MS }]);
    expect(heroById(failed, leaderId).hp).toBe(heroById(start, leaderId).hp - QTE_BEAM_FAIL_DAMAGE);
  });

  it('shifts and reveals the z6_top repaint layer', async () => {
    const content = await loadFullContent();
    let state = place(content, createNewGame(content, 22), 'z6_top', 'from_stairs');
    state = await run(content, state, 'ev_z6_top_first');
    expect(state.repaint[REPAINT_ROOM_ID]?.permutation.length).toBeGreaterThan(1);
    expect(state.flags.z6_top_seen).toBe(true);

    state = await run(content, state, 'ev_repaint_flash');
    expect(state.repaint[REPAINT_ROOM_ID]?.revealedUntil).toBeGreaterThan(0);
    const flash = content.events.find((event) => event.id === 'ev_repaint_flash');
    expect(JSON.stringify(flash)).toContain(REPAINT_LAYER_ID);
    expect(JSON.stringify(flash)).toContain(REPAINT_STATE_REVEALED);
    expect(JSON.stringify(content.events.find((event) => event.id === 'ev_z6_top_first'))).toContain(
      REPAINT_STATE_SHIFTED,
    );
  });

  it('solves the pump rhythm from the F2 contract and the F5 content spec', async () => {
    const spec = {
      id: RHYTHM_PUMP_ID,
      patternMs: RHYTHM_PUMP_PATTERN_MS,
      toleranceMs: RHYTHM_PUMP_TOLERANCE_MS,
      maxAttempts: RHYTHM_PUMP_MAX_ATTEMPTS,
    };
    expect(compareRhythm(spec, [...RHYTHM_PUMP_PATTERN_MS])).toBe(true);
    expect(compareRhythm(spec, [100, 100, 100])).toBe(false);

    const content = await loadFullContent();
    const start = place(content, createNewGame(content, 23), 'z5_pumproom', 'from_greenhouse');
    const solved = await run(content, start, 'ev_pump_panel');
    expect(solved.flags[RHYTHM_PUMP_SOLVED_FLAG]).toBe(true);
  });

  it('opens lock_cellar from cassette_02 and keeps coal_chute solo-safe', async () => {
    const content = await loadFullContent();
    expect(JSON.stringify(content.events.find((event) => event.id === 'ev_kitchen_hatch'))).not.toContain(
      'lockpicks',
    );
    expect(JSON.stringify(content.events.find((event) => event.id === 'ev_coal_chute'))).not.toContain('lockpicks');
    expect(content.rooms.find((room) => room.id === 'z2_kitchen')?.map).toBe('maps/z2_kitchen.tmj');

    let coded = bagAdd(createNewGame(content, 24), 'cassette_02');
    coded = { ...coded, flags: { ...coded.flags, cassette_02_heard: true } };
    coded = place(content, coded, 'z2_kitchen', 'from_corridor');
    coded = await run(content, coded, 'ev_kitchen_hatch');
    expect(coded.flags.lock_cellar_open).toBe(true);
    expect(activeGroup(coded)?.roomId).toBe('z7_entry');

    let solo = createNewGame(content, 25);
    for (const heroId of ['lera', 'sonya', 'timur', 'mark']) solo = killHero(solo, heroId);
    solo = place(content, solo, 'z2_kitchen', 'from_corridor');
    const chuteIo = makeIo();
    solo = await run(content, solo, 'ev_kitchen_hatch', chuteIo);
    expect(chuteIo.battles).toEqual(['enc_coal_chute']);
    expect(solo.flags.coal_chute_open).toBe(true);
    expect(activeGroup(solo)?.roomId).toBe('z7_entry');
    const back = content.rooms.find((room) => room.id === 'z7_entry')?.exits.find((exit) => exit.to === 'z2_kitchen');
    expect(back?.requires).toBeUndefined();
  });

  it('reads Z6-Z7 documents and hears cassette_02', async () => {
    const content = await loadFullContent();
    let state = place(content, createNewGame(content, 26), 'z6_stairs', 'from_gazebo');
    state = await run(content, state, 'ev_note_06');
    expect(state.notesFound).toContain('note_06');
    expect(state.counters.truth_count ?? 0).toBe(0);

    state = place(content, state, 'z6_workshop', 'from_stairs');
    state = await run(content, state, 'ev_fresco_05');
    expect(state.notesFound).toContain('fresco_05');
    expect(state.counters.truth_count).toBe(1);

    state = await run(content, state, 'ev_cassette_02_shelf');
    expect(state.storyBag).toContain('cassette_02');
    expect(state.flags.cassette_02_heard).toBe(true);
    expect(state.notesFound).toContain('cassette_02');

    state = place(content, state, 'z7_vault', 'from_entry');
    state = await run(content, state, 'ev_fresco_06');
    expect(state.notesFound).toContain('fresco_06');
    expect(state.counters.truth_count).toBe(1);

    state = await run(content, state, 'ev_note_07');
    expect(state.notesFound).toContain('note_07');
    expect(state.counters.truth_count).toBe(2);
  });

  it('opens the vault grate without making lockpicks mandatory and keeps Z7 doors solo-safe', async () => {
    const content = await loadFullContent();
    const vault = content.rooms.find((room) => room.id === 'z7_vault');
    expect(vault?.exits.find((exit) => exit.object === 'door_entry')?.requires).toBeUndefined();
    expect(JSON.stringify(content.events.find((event) => event.id === 'ev_z7_grate'))).toContain('crowbar');

    let solo = bagAdd(createNewGame(content, 27), 'crowbar');
    for (const heroId of ['lera', 'sonya', 'timur', 'mark']) solo = killHero(solo, heroId);
    solo = place(content, solo, 'z7_vault', 'from_entry');
    solo = await run(content, solo, 'ev_z7_grate');
    expect(solo.flags.z7_grate_open).toBe(true);
  });

  it('fights knight_mannequin and boss_keeper, then grants key_hall_1', async () => {
    const content = await loadFullContent();
    const knight = content.monsters.find((monster) => monster.id === 'knight_mannequin');
    expect(knight).toMatchObject({ hp: 36, atk: 11, def: 8, spd: 2, prayImmune: true });
    const encounter = content.encounters.find((entry) => entry.id === 'enc_z7_knight');
    expect(encounter?.enemies).toEqual([{ monsterId: 'knight_mannequin', count: 1 }]);

    const start = place(content, createNewGame(content, 28), 'z7_vault', 'from_entry');
    const io = makeIo();
    const won = await run(content, start, 'ev_boss_keeper_intro', io);
    expect(io.battles).toEqual(['enc_boss_keeper']);
    expect(won.flags.boss_keeper_dead).toBe(true);
    expect(won.storyBag).toContain('key_hall_1');
    const boss = content.monsters.find((monster) => monster.id === 'boss_keeper');
    expect(boss).toMatchObject({ pattern: 'keeper', boss: true, kitWeak: true, noFlee: true });
    const stairs = await run(content, won, 'ev_secret_stairs');
    expect(stairs.flags.boss_keeper_dead).toBe(true);
    expect(content.rooms.find((room) => room.id === 'z7_vault')?.exits.some((exit) => exit.to.startsWith('z8_'))).toBe(
      false,
    );
  });
});
