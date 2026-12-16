import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { signatureOf } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import { activeGroup } from '../../src/core/state';
import { playBattle } from '../../src/battle/BattleEngine';
import { applyBattleResult } from '../../src/battle/applyBattle';
import { buildBattle } from '../../src/battle/setup';
import type { Command } from '../../src/battle/types';
import { eventById, runEvent, type EventIO } from '../../src/systems/EventRunner';
import { resolveEnding } from '../../src/systems/EndingSystem';
import { setFlag } from '../../src/systems/FlagSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { switchGroup } from '../../src/systems/PartySystem';
import { validateContent } from '../../src/systems/ContentValidate';
import { content, interactExit, walkTo } from '../helpers';

function scriptIo(): EventIO {
  return {
    say: async () => undefined,
    qte: async () => true,
    openNote: async () => undefined,
    openFresco: async () => undefined,
    startBattle: async (state) => ({ outcome: 'victory', state }),
    autosave: async () => undefined,
    ending: async () => undefined,
    sync: () => undefined,
  };
}

function ctx(state: ReturnType<typeof createNewGame>, db: Awaited<ReturnType<typeof content>>) {
  const group = activeGroup(state);
  if (!group) throw new Error('group');
  return {
    groupId: group.id,
    content: db,
    rng: Rng.fromState(state.rngState),
    god: false,
    signatureOf: (id: string) => signatureOf(db, id),
  };
}

describe('content', () => {
  it('validates the shipped files', async () => {
    const db = await content();
    const errors = validateContent(db, { fileExists: (file) => existsSync(path.resolve('public', file)) });
    expect(errors).toEqual([]);
  });

  it('plays the critical path and falls back to ending_0', async () => {
    const db = await content();
    let state = createNewGame(db, 11);
    const io = scriptIo();
    state = await runEvent(state, eventById(db, 'ev_glass'), ctx(state, db), io);
    expect(state.flags.hall_glass_cleared).toBe(true);
    expect(state.notesFound).toContain('note_vera');
    state = await runEvent(state, eventById(db, 'ev_burnt_door'), ctx(state, db), io);
    expect(state.flags.hall_door_open).toBe(true);
    state = setFlag(state, 'intro_vestibule_seen', true);

    const toCamera = switchGroup(state, 'group_b');
    if (!toCamera.ok) throw new Error(toCamera.error);
    state = toCamera.state;
    state = walkTo(state, db, 12, 0);
    expect(activeGroup(state)?.roomId).toBe('hall');
    state = interactExit(state, db);
    expect(activeGroup(state)?.roomId).toBe('gallery');
    state = await runEvent(state, eventById(db, 'ev_fresco_gallery'), ctx(state, db), io);
    expect(state.flags.fresco_truth_seen).toBe(true);
    state = walkTo(state, db, 12, 15);
    state = interactExit(state, db);
    expect(activeGroup(state)?.roomId).toBe('hall');
    state = walkTo(state, db, 23, 10);
    state = interactExit(state, db);
    expect(activeGroup(state)?.roomId).toBe('corridor');
    state = await runEvent(state, eventById(db, 'ev_study_door'), ctx(state, db), io);
    expect(state.flags.study_door_open).toBe(true);
    const withKit = switchGroup(state, 'group_a');
    if (!withKit.ok) throw new Error(withKit.error);
    state = withKit.state;
    state = walkTo(state, db, 23, 10);
    state = interactExit(state, db);
    expect(activeGroup(state)?.roomId).toBe('corridor');
    state = walkTo(state, db, 12, 0);
    state = interactExit(state, db);
    expect(activeGroup(state)?.roomId).toBe('study');
    state = walkTo(state, db, 23, 8);
    state = interactExit(state, db);
    expect(activeGroup(state)?.roomId).toBe('atelier');

    const fight = buildBattle(state, db, ['walled'], true);
    const policy = (engine: { status: () => { kind: string; heroId?: string }; combatant: (id: string) => { hp: number; maxHp: number; prayer: number; items: { id: string; kind: string; charges?: number }[] }; heroIndex: (id: string) => number }): Command => {
      const status = engine.status();
      if (status.kind !== 'input' || !status.heroId) throw new Error(status.kind);
      const hero = engine.combatant(status.heroId);
      const kit = hero.items.find((item) => item.kind === 'heal' && (item.charges == null || item.charges > 0));
      if (hero.hp <= hero.maxHp * 0.6 && kit) return { type: 'item', itemId: kit.id, targetIndex: engine.heroIndex(status.heroId) };
      if (hero.prayer > 0 && hero.hp <= hero.maxHp * 0.85) return { type: 'pray' };
      return { type: 'attack', targetIndex: 0 };
    };
    const result = playBattle(fight, policy);
    expect(result.outcome).toBe('victory');
    state = applyBattleResult(state, result, db);
    state = setFlag(state, 'boss_defeated', true);
    expect(state.heroes.every((hero) => hero.alive)).toBe(true);
    expect(resolveEnding(db.endings, state).id).toBe('ending_0');
  });
});
