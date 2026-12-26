import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyBattleResult } from '../../../src/battle/applyBattle';
import { BattleEngine, playBattle } from '../../../src/battle/BattleEngine';
import { buildBattle } from '../../../src/battle/setup';
import type { Command } from '../../../src/battle/types';
import { loadContent, signatureOf, type ContentDB } from '../../../src/core/ContentLoader';
import { QTE_GLASS_FAIL_DAMAGE, QTE_GLASS_ID, QTE_GLASS_WINDOW_MS } from '../../../src/core/qteConfig';
import { Rng } from '../../../src/core/Rng';
import type { GameState } from '../../../src/core/schemas';
import { activeGroup, heroById } from '../../../src/core/state';
import { eventById, runEvent, type EventIO } from '../../../src/systems/EventRunner';
import { createNewGame } from '../../../src/systems/GameFactory';
import { bagAdd } from '../../../src/systems/InventorySystem';
import { teleportGroup } from '../../../src/systems/MovementSystem';
import { killHero } from '../../../src/systems/PartySystem';
import { validateAt } from '../../../tools/validate-content';

const publicRoot = path.resolve('public');

async function loadFullContent(): Promise<ContentDB> {
  return loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
}

function dampPolicy(engine: BattleEngine): Command {
  const status = engine.status();
  if (status.kind !== 'input') return { type: 'attack', targetIndex: 0 };
  if (engine.combatant('boss_damp').fog) return { type: 'pray', targetIndex: 0 };
  return { type: 'attack', targetIndex: 0 };
}

function makeIo(options: { qteOk?: boolean; damp?: boolean } = {}): EventIO & {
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
      const result = playBattle(config, options.damp ? dampPolicy : () => ({ type: 'attack', targetIndex: 0 }));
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

describe('full content Z4-Z5 (#103, #104)', () => {
  it('validates the expanded public pack in full mode and keeps the prototype snapshot green', async () => {
    const full = await validateAt('public');
    expect(full.errors).toEqual([]);
    expect(full.mode).toBe('full');
    expect(full.content.rooms.map((room) => room.id)).toEqual(
      expect.arrayContaining(['z4_corridor', 'z4_darkroom', 'z4_studio', 'z5_greenhouse', 'z5_pumproom', 'z5_gazebo']),
    );
    expect(full.content.events.some((event) => event.id === 'ev_proto_end')).toBe(false);
    expect(full.content.rooms.find((room) => room.id === 'z4_corridor')?.onEnter).toBe('ev_z4_corridor_first');

    const snapshot = await validateAt('content-src/prototype', 'prototype');
    expect(snapshot.errors).toEqual([]);
    expect(snapshot.content.events.some((event) => event.id === 'ev_proto_end')).toBe(true);
  });

  it('gives flash_camera_spare on the darkroom shelf only after Lera dies', async () => {
    const content = await loadFullContent();
    const alive = place(content, createNewGame(content, 11), 'z4_darkroom', 'from_corridor');
    const aliveIo = makeIo();
    const skipped = await runEvent(alive, eventById(content, 'ev_camera_spare_shelf'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(alive.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, aliveIo);
    expect(skipped.storyBag).not.toContain('flash_camera_spare');

    const dead = place(content, killHero(createNewGame(content, 11), 'lera'), 'z4_darkroom', 'from_corridor');
    const taken = await runEvent(dead, eventById(content, 'ev_camera_spare_shelf'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(dead.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, makeIo());
    expect(taken.storyBag).toContain('flash_camera_spare');
    expect(taken.flags.flash_camera_spare_taken).toBe(true);
  });

  it('keeps the stationary dictaphone_spare in z4_studio and hears cassette_01', async () => {
    const content = await loadFullContent();
    let state = place(content, createNewGame(content, 12), 'z4_studio', 'from_corridor');
    const spare = content.items.find((item) => item.id === 'dictaphone_spare');
    expect(spare?.battleEffect).toMatchObject({ type: 'dictaphone', prayerBonus: 1, studioOnly: 'z4_studio' });
    expect(content.rooms.find((room) => room.id === 'z4_studio')?.interactables).toEqual(
      expect.arrayContaining([expect.objectContaining({ object: 'dictaphone_spare', event: 'ev_dictaphone_spare' })]),
    );

    state = await runEvent(state, eventById(content, 'ev_cassette_shelf'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(state.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, makeIo());
    expect(state.storyBag).toContain('cassette_01');

    state = await runEvent(state, eventById(content, 'ev_dictaphone_spare'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(state.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, makeIo());
    expect(state.storyBag).toContain('dictaphone_spare');
    expect(state.flags.cassette_01_heard).toBe(true);
    expect(state.notesFound).toContain('cassette_01');
    expect(state.counters.truth_count).toBe(1);
  });

  it('runs qte_glass at 1500 ms / 12 HP and the mandatory garden_scarecrow fight', async () => {
    const content = await loadFullContent();
    const start = place(content, createNewGame(content, 13), 'z5_greenhouse', 'from_garden');
    const leaderId = activeGroup(start)?.members[0];
    if (!leaderId) throw new Error('leader');
    const failIo = makeIo({ qteOk: false });
    const failed = await runEvent(start, eventById(content, 'ev_qte_glass'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(start.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, failIo);
    expect(failIo.qtes).toEqual([{ id: QTE_GLASS_ID, windowMs: QTE_GLASS_WINDOW_MS }]);
    expect(heroById(failed, leaderId).hp).toBe(heroById(start, leaderId).hp - QTE_GLASS_FAIL_DAMAGE);

    const fightIo = makeIo();
    const fought = await runEvent(start, eventById(content, 'ev_scarecrow_fight'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(start.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, fightIo);
    expect(fightIo.battles).toEqual(['enc_z5_scarecrow']);
    expect(fought.flags.z5_scarecrow_done).toBe(true);
    const encounter = content.encounters.find((entry) => entry.id === 'enc_z5_scarecrow');
    expect(encounter).toMatchObject({ kind: 'scripted', noFlee: true });
    const battle = buildBattle(start, content, 'enc_z5_scarecrow');
    expect(battle.enemies).toHaveLength(3);
    expect(battle.enemies.every((enemy) => enemy.defId === 'garden_scarecrow')).toBe(true);
    expect(battle.noFlee).toBe(true);
  });

  it('opens Z5 without lockpicks: glass for a solo hero, crowbar when two heroes live', async () => {
    const content = await loadFullContent();
    const garden = content.rooms.find((room) => room.id === 'z4_corridor')?.exits.find((exit) => exit.object === 'door_garden');
    expect(garden?.requires?.flag).toBe('lock_garden_open');
    expect(JSON.stringify(content.events.find((event) => event.id === 'ev_lock_garden'))).not.toContain('lockpicks');

    let solo = createNewGame(content, 14);
    for (const heroId of ['lera', 'sonya', 'timur', 'mark']) solo = killHero(solo, heroId);
    solo = place(content, solo, 'z4_corridor', 'from_east_hall');
    const glassIo = makeIo();
    solo = await runEvent(solo, eventById(content, 'ev_greenhouse_glass'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(solo.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, glassIo);
    expect(solo.flags.lock_garden_open).toBe(true);
    expect(glassIo.battles).toContain('enc_z5_scarecrow');
    expect(activeGroup(solo)?.roomId).toBe('z5_greenhouse');

    let pair = bagAdd(place(content, createNewGame(content, 15), 'z4_corridor', 'from_east_hall'), 'crowbar');
    pair = await runEvent(pair, eventById(content, 'ev_lock_garden'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(pair.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, makeIo());
    expect(pair.flags.lock_garden_open).toBe(true);
  });

  it('defeats boss_damp in the gazebo and grants key_tower', async () => {
    const content = await loadFullContent();
    const start = place(content, createNewGame(content, 16), 'z5_gazebo', 'from_pump');
    const io = makeIo({ damp: true });
    const won = await runEvent(start, eventById(content, 'ev_boss_damp_intro'), {
      groupId: 'group_a',
      content,
      rng: Rng.fromState(start.rngState),
      god: false,
      signatureOf: (heroId) => signatureOf(content, heroId),
    }, io);
    expect(io.battles).toEqual(['enc_boss_damp']);
    expect(won.flags.boss_damp_dead).toBe(true);
    expect(won.storyBag).toContain('key_tower');
    const boss = content.monsters.find((monster) => monster.id === 'boss_damp');
    expect(boss).toMatchObject({ pattern: 'damp', boss: true, fog: true, noFlee: true });
  });
});
