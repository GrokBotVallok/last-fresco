import { describe, expect, it, vi } from 'vitest';
import { applyBattleResult } from '../../src/battle/applyBattle';
import { BattleEngine, playBattle } from '../../src/battle/BattleEngine';
import { buildBattle } from '../../src/battle/setup';
import type { Command, EngineConfig } from '../../src/battle/types';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

function sootFight(rngState: number): EngineConfig {
  return {
    rngState,
    flags: {},
    heroes: [
      { id: 'lev', nameKey: 'hero.lev.name', hp: 64, maxHp: 64, atk: 14, def: 6, spd: 8, prayer: 3, items: [] },
      { id: 'nina', nameKey: 'hero.nina.name', hp: 58, maxHp: 58, atk: 8, def: 5, spd: 11, prayer: 2, items: [] },
    ],
    enemies: [
      { id: 'soot', defId: 'soot', nameKey: 'monster.soot.name', hp: 18, maxHp: 18, atk: 8, def: 2, spd: 7, boss: false, ai: 'basic' },
    ],
  };
}

function attack(engine: BattleEngine): Command {
  const status = engine.status();
  if (status.kind !== 'input') throw new Error(status.kind);
  return { type: 'attack', targetIndex: 0 };
}

function digest(config: EngineConfig, policy: (engine: BattleEngine) => Command): string {
  const result = playBattle(config, policy);
  const lines = result.log.map((entry) => `${entry.key}:${entry.actorId}:${entry.targetId ?? ''}:${entry.amount ?? ''}`);
  return `${result.outcome}|${result.heroes.map((hero) => `${hero.id}:${hero.hp}:${hero.prayer}`).join(',')}|${lines.join('|')}`;
}

describe('BattleEngine', () => {
  it('carries encounter metadata from EncounterDef into EngineConfig', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    const config = buildBattle(state, db, ['soot'], true, {
      encounterId: 'enc_meta_test',
      noFlee: true,
      tutorial: true,
    });
    expect(config).toMatchObject({
      encounterId: 'enc_meta_test',
      noFlee: true,
      tutorial: true,
    });
    expect(config.enemies[0]?.boss).toBe(true);
  });

  it('replays a seeded fight exactly', () => {
    const first = digest(sootFight(42), attack);
    const second = digest(sootFight(42), attack);
    expect(first).toBe(second);
    expect(digest(sootFight(43), attack)).not.toBe(first);
    expect(first.startsWith('victory|')).toBe(true);
    expect(first).toContain('battle.die:soot');
  });

  it('retreats from the boss until the fresco is read, and will not flee afterwards', () => {
    const boss = {
      id: 'walled',
      defId: 'walled',
      nameKey: 'monster.walled.name',
      hp: 92,
      maxHp: 92,
      atk: 13,
      def: 4,
      spd: 8,
      boss: true,
      ai: 'boss' as const,
    };
    const hero = sootFight(3).heroes[0];
    if (!hero) throw new Error('hero');
    const closed = playBattle({ rngState: 3, flags: {}, heroes: [hero], enemies: [boss] }, attack);
    expect(closed.outcome).toBe('retreat');
    const engine = new BattleEngine({ rngState: 3, flags: { fresco_truth_seen: true }, heroes: [{ ...hero, hp: 64 }], enemies: [{ ...boss, hp: 40 }] });
    expect(engine.status().kind).toBe('input');
    engine.submit({ type: 'flee' });
    const anim = engine.status();
    expect(anim.kind).toBe('anim');
    if (anim.kind !== 'anim') return;
    expect(anim.anim.key).toBe('battle.noflee');
    engine.ack();
    expect(engine.status().kind).not.toBe('over');
  });

  it('prays, heals, and can wipe a group', () => {
    const hero = {
      id: 'nina',
      nameKey: 'hero.nina.name',
      hp: 20,
      maxHp: 58,
      atk: 8,
      def: 5,
      spd: 9,
      prayer: 2,
      items: [{ id: 'medkit', kind: 'heal' as const, power: 36, consume: false, charges: 2 }],
    };
    const engine = new BattleEngine({
      rngState: 1,
      flags: {},
      heroes: [hero],
      enemies: [{ id: 'draft', defId: 'draft', nameKey: 'monster.draft.name', hp: 40, maxHp: 40, atk: 4, def: 0, spd: 1, boss: false, ai: 'basic' }],
    });
    engine.submit({ type: 'pray' });
    expect(engine.combatant('nina').prayer).toBe(1);
    expect(engine.combatant('nina').hp).toBe(32);
    engine.ack();
    const status = engine.status();
    expect(status.kind === 'input' || status.kind === 'anim').toBe(true);
    const healed = playBattle(
      {
        rngState: 2,
        flags: {},
        heroes: [{ ...hero, hp: 10, prayer: 0 }],
        enemies: [{ id: 'draft', defId: 'draft', nameKey: 'monster.draft.name', hp: 80, maxHp: 80, atk: 1, def: 0, spd: 1, boss: false, ai: 'basic' }],
      },
      (engine) => {
        const status = engine.status();
        if (status.kind !== 'input') throw new Error(status.kind);
        const kit = engine.combatant(status.heroId).items.find((item) => (item.charges ?? 1) > 0);
        if (kit) return { type: 'item', itemId: kit.id, targetIndex: 0 };
        return { type: 'attack', targetIndex: 0 };
      },
    );
    expect(healed.outcome).toBe('victory');
    expect(healed.heroes[0]?.hp).toBeGreaterThan(10);
    expect(healed.heroes[0]?.items[0]?.charges).toBe(0);

    const wiped = playBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [{ ...hero, hp: 5, maxHp: 5, prayer: 0, items: [], def: 0 }],
        enemies: [{ id: 'soot', defId: 'soot', nameKey: 'monster.soot.name', hp: 40, maxHp: 40, atk: 50, def: 0, spd: 1, boss: false, ai: 'basic' }],
      },
      attack,
    );
    expect(wiped.outcome).toBe('groupWipe');
  });

  it('builds the active group into a boss that falls when the name is known', async () => {
    const db = await content();
    const state = createNewGame(db, 11);
    state.flags.fresco_truth_seen = true;
    const config = buildBattle(state, db, ['walled'], true);
    expect(config.heroes.map((hero) => hero.id)).toEqual(['lev', 'asya', 'nina']);
    const result = playBattle(config, (engine) => {
      const status = engine.status();
      if (status.kind !== 'input') throw new Error(status.kind);
      const hero = engine.combatant(status.heroId);
      const kit = hero.items.find((item) => item.kind === 'heal' && (item.charges == null || item.charges > 0));
      if (hero.hp <= hero.maxHp * 0.55 && kit) return { type: 'item', itemId: kit.id, targetIndex: engine.heroIndex(hero.id) };
      if (hero.prayer > 0 && hero.hp <= hero.maxHp * 0.8) return { type: 'pray' };
      return { type: 'attack', targetIndex: 0 };
    });
    expect(result.outcome).toBe('victory');
    expect(playBattle(config, (engine) => {
      const status = engine.status();
      if (status.kind !== 'input') throw new Error(status.kind);
      const hero = engine.combatant(status.heroId);
      const kit = hero.items.find((item) => item.kind === 'heal' && (item.charges == null || item.charges > 0));
      if (hero.hp <= hero.maxHp * 0.55 && kit) return { type: 'item', itemId: kit.id, targetIndex: engine.heroIndex(hero.id) };
      if (hero.prayer > 0 && hero.hp <= hero.maxHp * 0.8) return { type: 'pray' };
      return { type: 'attack', targetIndex: 0 };
    }).log).toEqual(result.log);
  });

  it('passes hooks and the battle room to killHero in applyBattleResult', async () => {
    const db = await content();
    const state = createNewGame(db, 11);
    const onGroupWipe = vi.fn();
    const onBecomeActive = vi.fn();
    const group = state.groups.find((entry) => entry.id === 'group_a');
    if (!group) throw new Error('group');
    const heroes = group.members.map((id) => ({
      id,
      hp: 0,
      prayer: 0,
      alive: false,
      items: [{ id: db.heroes.find((hero) => hero.id === id)?.uniqueItem ?? '' }],
    }));
    const next = applyBattleResult(
      state,
      { outcome: 'groupWipe', heroes, log: [], rngState: state.rngState },
      db,
      { hooks: { onGroupWipe, onBecomeActive }, roomId: 'gallery' },
    );
    expect(next.groups.map((entry) => entry.id)).toEqual(['group_b']);
    expect(next.activeGroupId).toBe('group_b');
    expect(next.counters.encounter_cooldown).toBe(20);
    expect(next.floorItems.gallery?.map((item) => item.itemId).sort()).toEqual(
      ['lighter', 'medkit', 'vacuum'].sort(),
    );
    expect(next.floorItems[group.roomId]).toBeUndefined();
    expect(onGroupWipe).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_a', activatedGroupId: 'group_b' }),
    );
    expect(onBecomeActive).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_b', previousGroupId: 'group_a' }),
    );
  });
});
