import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../../src/battle/BattleEngine';
import {
  BATTLE_LOG_DAMP_GRIP,
  BATTLE_LOG_DAMP_INHALE,
  BATTLE_LOG_DAMP_WIND,
  BATTLE_LOG_FOG_BLOCK,
  BATTLE_LOG_FOG_CLEAR,
  BATTLE_LOG_FOG_CLEAR_PRAY,
} from '../../../src/battle/fullBattleConfig';
import type { Command } from '../../../src/battle/types';
import {
  advance,
  dampBoss,
  flashCamera,
  flashSpare,
  findFlashSeed,
  hero,
  item,
  playRound,
} from './helpers';

describe('boss_damp fog and three-step cycle (#97)', () => {
  it('starts fogged: attacks, lockpicks and prayer damage do not land and spend no attack RNG', () => {
    const seed = 19;
    const lockpicks = item('lockpicks', { kind: 'lockDown', lockAmount: 4, power: 4 });
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [lockpicks], prayer: 3, spd: 20 })],
      enemies: [dampBoss({ hp: 400, maxHp: 400, spd: 1 })],
    });
    expect(engine.combatant('boss_damp').fog).toBe(true);
    engine.submit({ type: 'attack', targetIndex: 0 });
    expect(engine.rngState()).toBe(seed);
    expect(engine.combatant('boss_damp').hp).toBe(400);
    expect(engine.logTail(1)[0]?.key).toBe(BATTLE_LOG_FOG_BLOCK);
  });

  it('flash_camera lifts fog with no RNG; fog does not return', () => {
    const seed = 21;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('lera', { items: [flashCamera()], spd: 20 })],
      enemies: [dampBoss({ hp: 400, maxHp: 400, spd: 1 })],
    });
    engine.submit({ type: 'item', itemId: 'flash_camera', targetIndex: 0 });
    expect(engine.rngState()).toBe(seed);
    expect(engine.combatant('boss_damp').fog).toBe(false);
    expect(engine.logTail(1)[0]?.key).toBe(BATTLE_LOG_FOG_CLEAR);
    engine.ack();
    engine.ack();
    engine.submit({ type: 'attack', targetIndex: 0 });
    expect(engine.combatant('boss_damp').fog).toBe(false);
    expect(engine.combatant('boss_damp').hp).toBeLessThan(400);
  });

  it('prayer lifts fog without dealing damage or drawing prayer RNG', () => {
    const seed = 23;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('mark', { prayer: 4, spd: 20 })],
      enemies: [dampBoss({ hp: 400, maxHp: 400, spd: 1 })],
    });
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.rngState()).toBe(seed);
    expect(engine.combatant('mark').prayer).toBe(3);
    expect(engine.combatant('boss_damp').hp).toBe(400);
    expect(engine.combatant('boss_damp').fog).toBe(false);
    expect(engine.logTail(1)[0]?.key).toBe(BATTLE_LOG_FOG_CLEAR_PRAY);
  });

  it('runs wind → grip → inhale; stunned does not advance the cycle', () => {
    const engine = new BattleEngine({
      rngState: 29,
      heroes: [
        hero('h1', { hp: 500, maxHp: 500, atk: 12, spd: 10 }),
        hero('h2', { hp: 500, maxHp: 500, atk: 8, spd: 9 }),
      ],
      enemies: [dampBoss({ hp: 5000, maxHp: 5000, atk: 1, spd: 1, fog: false })],
    });
    const inert: Command = { type: 'attack', targetIndex: 0 };
    playRound(engine, () => inert);
    expect(engine.bossActIndex).toBe(1);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_DAMP_WIND)).toBe(true);
    playRound(engine, () => inert);
    expect(engine.bossActIndex).toBe(2);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_DAMP_GRIP)).toBe(true);
    playRound(engine, () => inert);
    expect(engine.bossActIndex).toBe(0);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_DAMP_INHALE)).toBe(true);

    engine.combatant('boss_damp').stunned = true;
    playRound(engine, () => inert);
    expect(engine.bossActIndex).toBe(0);
  });

  it('refuses flee without drawing RNG', () => {
    const seed = 31;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h')],
      enemies: [dampBoss({ fog: false })],
    });
    engine.submit({ type: 'flee' });
    expect(engine.rngState()).toBe(seed);
    expect(engine.logTail(1)[0]?.key).toBe('battle.noflee');
  });

  it('spare flash uses one chance draw when lifting fog', () => {
    const seed = findFlashSeed(true);
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [flashSpare()], spd: 20 })],
      enemies: [dampBoss({ hp: 400, maxHp: 400, spd: 1 })],
    });
    engine.submit({ type: 'item', itemId: 'flash_camera_spare', targetIndex: 0 });
    expect(engine.rngState()).toBe(advance(seed, 1));
    expect(engine.combatant('boss_damp').fog).toBe(false);
  });
});
