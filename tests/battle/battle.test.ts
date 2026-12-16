import { describe, expect, it, vi } from 'vitest';
import { applyBattleResult } from '../../src/battle/applyBattle';
import { BattleEngine, playBattle } from '../../src/battle/BattleEngine';
import { buildBattle } from '../../src/battle/setup';
import type { Command, EngineConfig } from '../../src/battle/types';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

function shadowFight(rngState: number): EngineConfig {
  return {
    rngState,
    flags: {},
    heroes: [
      { id: 'gleb', nameKey: 'hero.gleb.name', hp: 64, maxHp: 64, atk: 14, def: 6, spd: 8, prayer: 3, items: [] },
      { id: 'sonya', nameKey: 'hero.sonya.name', hp: 58, maxHp: 58, atk: 8, def: 5, spd: 11, prayer: 2, items: [] },
    ],
    enemies: [
      { id: 'wet_shadow', defId: 'wet_shadow', nameKey: 'monster.wet_shadow.name', hp: 18, maxHp: 18, atk: 8, def: 2, spd: 7, boss: false, pattern: 'basic' },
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
    const config = buildBattle(state, db, ['wet_shadow'], true, {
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
    const first = digest(shadowFight(42), attack);
    const second = digest(shadowFight(42), attack);
    expect(first).toBe(second);
    expect(digest(shadowFight(43), attack)).not.toBe(first);
    expect(first.startsWith('victory|')).toBe(true);
    expect(first).toContain('battle.die:wet_shadow');
  });

  it('lets a boss fight start immediately and refuses to flee', () => {
    const boss = {
      id: 'boss_butler',
      defId: 'boss_butler',
      nameKey: 'monster.boss_butler.name',
      hp: 92,
      maxHp: 92,
      atk: 13,
      def: 4,
      spd: 8,
      boss: true,
      pattern: 'butler' as const,
    };
    const hero = shadowFight(3).heroes[0];
    if (!hero) throw new Error('hero');
    const engine = new BattleEngine({ rngState: 3, flags: {}, heroes: [{ ...hero, hp: 64 }], enemies: [{ ...boss, hp: 40 }] });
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
      id: 'sonya',
      nameKey: 'hero.sonya.name',
      hp: 20,
      maxHp: 58,
      atk: 8,
      def: 5,
      spd: 9,
      prayer: 2,
      items: [{ id: 'medkit', kind: 'heal' as const, power: 36, consume: true }],
    };
    const engine = new BattleEngine({
      rngState: 1,
      flags: {},
      heroes: [hero],
      enemies: [{ id: 'mold_rat', defId: 'mold_rat', nameKey: 'monster.mold_rat.name', hp: 40, maxHp: 40, atk: 4, def: 0, spd: 1, boss: false, pattern: 'basic' }],
    });
    engine.submit({ type: 'pray' });
    expect(engine.combatant('sonya').prayer).toBe(1);
    expect(engine.combatant('sonya').hp).toBe(32);
    engine.ack();
    const status = engine.status();
    expect(status.kind === 'input' || status.kind === 'anim').toBe(true);
    const healed = playBattle(
      {
        rngState: 2,
        flags: {},
        heroes: [{ ...hero, hp: 10, prayer: 0 }],
        enemies: [{ id: 'mold_rat', defId: 'mold_rat', nameKey: 'monster.mold_rat.name', hp: 80, maxHp: 80, atk: 1, def: 0, spd: 1, boss: false, pattern: 'basic' }],
      },
      (engine) => {
        const status = engine.status();
        if (status.kind !== 'input') throw new Error(status.kind);
        const kit = engine.combatant(status.heroId).items.find((item) => item.kind === 'heal');
        if (kit) return { type: 'item', itemId: kit.id, targetIndex: 0 };
        return { type: 'attack', targetIndex: 0 };
      },
    );
    expect(healed.outcome).toBe('victory');
    expect(healed.heroes[0]?.hp).toBeGreaterThan(10);
    expect(healed.heroes[0]?.items).toHaveLength(0);

    const wiped = playBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [{ ...hero, hp: 5, maxHp: 5, prayer: 0, items: [], def: 0 }],
        enemies: [{ id: 'wet_shadow', defId: 'wet_shadow', nameKey: 'monster.wet_shadow.name', hp: 40, maxHp: 40, atk: 50, def: 0, spd: 1, boss: false, pattern: 'basic' }],
      },
      attack,
    );
    expect(wiped.outcome).toBe('groupWipe');
  });

  it('builds the active group into a boss fight deterministically', async () => {
    const db = await content();
    const state = createNewGame(db, 11);
    const config = buildBattle(state, db, ['boss_butler'], true);
    expect(config.heroes.map((hero) => hero.id)).toEqual(['gleb', 'lera', 'sonya']);
    const policy = (engine: BattleEngine): Command => {
      const status = engine.status();
      if (status.kind !== 'input') throw new Error(status.kind);
      const hero = engine.combatant(status.heroId);
      if (hero.prayer > 0 && hero.hp <= hero.maxHp * 0.8) return { type: 'pray' };
      return { type: 'attack', targetIndex: 0 };
    };
    const result = playBattle(config, policy);
    expect(result.outcome).toBe('victory');
    expect(playBattle(config, policy).log).toEqual(result.log);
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
      { hooks: { onGroupWipe, onBecomeActive }, roomId: 'z1_vestibule' },
    );
    expect(next.groups.map((entry) => entry.id)).toEqual(['group_b']);
    expect(next.activeGroupId).toBe('group_b');
    expect(next.counters.encounter_cooldown).toBe(20);
    expect(next.floorItems.z1_vestibule?.map((item) => item.itemId).sort()).toEqual(
      ['thermal_lamp', 'flash_camera', 'lockpicks'].sort(),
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
