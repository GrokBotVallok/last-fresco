import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../../src/battle/BattleEngine';
import {
  BATTLE_LOG_KEEPER_CHUNK,
  BATTLE_LOG_KEEPER_LAYERS,
  BATTLE_LOG_KEEPER_SETTLE,
  BATTLE_LOG_KEEPER_SQUEEZE,
  RESTORER_KIT_BONUS,
} from '../../../src/battle/fullBattleConfig';
import { heroAttackDamage } from '../../../src/battle/formulas';
import type { Command } from '../../../src/battle/types';
import { Rng } from '../../../src/core/Rng';
import { hero, item, keeperBoss, playRound } from './helpers';

describe('boss_keeper cycle, kit bonus and lockpicks (#98)', () => {
  it('runs chunk → squeeze → layers → settle; stun does not advance the cycle', () => {
    const engine = new BattleEngine({
      rngState: 41,
      heroes: [
        hero('h1', { hp: 500, maxHp: 500, atk: 12, spd: 10 }),
        hero('h2', { hp: 500, maxHp: 500, atk: 8, spd: 9 }),
      ],
      enemies: [keeperBoss({ hp: 5000, maxHp: 5000, atk: 1, spd: 1 })],
    });
    const inert: Command = { type: 'attack', targetIndex: 0 };
    playRound(engine, () => inert);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_KEEPER_CHUNK)).toBe(true);
    playRound(engine, () => inert);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_KEEPER_SQUEEZE)).toBe(true);
    playRound(engine, () => inert);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_KEEPER_LAYERS)).toBe(true);
    playRound(engine, () => inert);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_KEEPER_SETTLE)).toBe(true);
    expect(engine.bossActIndex).toBe(0);
    engine.combatant('boss_keeper').stunned = true;
    playRound(engine, () => inert);
    expect(engine.bossActIndex).toBe(0);
  });

  it('applies restorer_kit +4 without opening seams; lockpicks do not work', () => {
    const kit = item('restorer_kit', { passive: { kitWeakBonus: RESTORER_KIT_BONUS, opensSeams: true } });
    const lockpicks = item('lockpicks', { kind: 'lockDown', lockAmount: 4, power: 4 });
    const seed = 43;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('timur', { atk: 11, items: [kit, lockpicks], spd: 20 })],
      enemies: [keeperBoss({ hp: 400, maxHp: 400, spd: 1 })],
    });
    engine.submit({ type: 'attack', targetIndex: 0 });
    const expected = heroAttackDamage(11, 5, new Rng(seed), { kitBonus: RESTORER_KIT_BONUS });
    expect(engine.combatant('boss_keeper').hp).toBe(400 - expected.damage);
    expect(engine.combatant('boss_keeper').seamsUntilRound).toBe(0);
    engine.ack();
    engine.ack();
    engine.submit({ type: 'item', itemId: 'lockpicks', targetIndex: 0 });
    expect(engine.logTail(1)[0]?.key).toBe('battle.thick_skin');
    expect(engine.combatant('boss_keeper').lockDown).toBeUndefined();
  });

  it('prayer damages and can stun the keeper', () => {
    const engine = new BattleEngine({
      rngState: 47,
      truthCount: 2,
      heroes: [hero('mark', { prayer: 4, spd: 20 })],
      enemies: [keeperBoss({ hp: 400, maxHp: 400, spd: 1 })],
    });
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.combatant('boss_keeper').hp).toBeLessThan(400);
    expect(engine.logTail(3).some((entry) => entry.key === 'battle.pray')).toBe(true);
  });
});
