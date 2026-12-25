import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../../src/battle/BattleEngine';
import {
  BATTLE_LOG_FOG_CLEAR,
  BATTLE_LOG_FOG_CLEAR_PRAY,
  BATTLE_LOG_LAYERS,
  BATTLE_LOG_SEVERSKY_BRUSH,
  BATTLE_LOG_SEVERSKY_CANVAS,
  BATTLE_LOG_SEVERSKY_PAINT,
  BATTLE_LOG_SUMMON,
  CASSETTE_01_HEARD_FLAG,
  READ_FRESCO_07_FLAG,
  SEVERSKY_PHASE_FOG,
  SEVERSKY_PHASE_OPEN,
  SEVERSKY_PHASE_SUMMON,
  SEVERSKY_SUMMON_MONSTER_ID,
  summonCountAliveMinusOne,
} from '../../../src/battle/fullBattleConfig';
import type { Command } from '../../../src/battle/types';
import { flashCamera, hero, playRound, severskyBoss, wetShadowTemplate } from './helpers';

function shadows(engine: BattleEngine): string[] {
  return engine.enemyIds().filter((id) => id.startsWith(`${SEVERSKY_SUMMON_MONSTER_ID}#`));
}

describe('boss_seversky phases, summon and vulnerability (#99)', () => {
  it('starts in fog phase; attacks deal no damage even with the fresco flag', () => {
    const engine = new BattleEngine({
      rngState: 61,
      flags: { [READ_FRESCO_07_FLAG]: true },
      heroes: [hero('h', { spd: 20 })],
      enemies: [severskyBoss({ hp: 400, maxHp: 400, spd: 1 })],
      summonTemplates: { wet_shadow: wetShadowTemplate() },
    });
    expect(engine.combatant('boss_seversky').bossPhase).toBe(SEVERSKY_PHASE_FOG);
    engine.submit({ type: 'attack', targetIndex: 0 });
    expect(engine.combatant('boss_seversky').hp).toBe(400);
  });

  it('flash lifts fog, summons max(0, alive-1) shadows and checks vulnerability', () => {
    const engine = new BattleEngine({
      rngState: 67,
      flags: { [READ_FRESCO_07_FLAG]: true },
      heroes: [
        hero('a', { items: [flashCamera()], spd: 20 }),
        hero('b', { spd: 9 }),
        hero('c', { spd: 8 }),
      ],
      enemies: [severskyBoss({ hp: 400, maxHp: 400, spd: 1 })],
      summonTemplates: { wet_shadow: wetShadowTemplate() },
    });
    engine.submit({ type: 'item', itemId: 'flash_camera', targetIndex: 0 });
    engine.submit({ type: 'attack', targetIndex: 0 });
    engine.submit({ type: 'attack', targetIndex: 0 });
    expect(engine.combatant('boss_seversky').fog).toBe(false);
    expect(engine.combatant('boss_seversky').bossPhase).toBe(SEVERSKY_PHASE_SUMMON);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_FOG_CLEAR)).toBe(true);
    expect(shadows(engine)).toHaveLength(summonCountAliveMinusOne(3));
    expect(engine.logTail(20).filter((entry) => entry.key === BATTLE_LOG_SUMMON)).toHaveLength(2);
  });

  it('prayer lifts fog without damage; cassette_01_heard is the other vulnerability branch', () => {
    const engine = new BattleEngine({
      rngState: 71,
      flags: { [CASSETTE_01_HEARD_FLAG]: true },
      heroes: [hero('mark', { prayer: 5, spd: 20 })],
      enemies: [severskyBoss({ hp: 400, maxHp: 400, spd: 1 })],
      summonTemplates: { wet_shadow: wetShadowTemplate() },
    });
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.combatant('boss_seversky').hp).toBe(400);
    expect(engine.combatant('boss_seversky').fog).toBe(false);
    expect(engine.logTail(1)[0]?.key).toBe(BATTLE_LOG_FOG_CLEAR_PRAY);
    expect(engine.combatant('boss_seversky').vulnerable).toBe(true);
    expect(shadows(engine)).toHaveLength(summonCountAliveMinusOne(1));
    expect(engine.combatant('boss_seversky').bossPhase).toBe(SEVERSKY_PHASE_OPEN);
  });

  it('without fresco_07 or cassette_01_heard, layers do not yield after fog is gone', () => {
    const engine = new BattleEngine({
      rngState: 73,
      heroes: [hero('h', { items: [flashCamera()], prayer: 3, spd: 20 })],
      enemies: [severskyBoss({ hp: 400, maxHp: 400, spd: 1 })],
      summonTemplates: { wet_shadow: wetShadowTemplate() },
    });
    engine.submit({ type: 'item', itemId: 'flash_camera', targetIndex: 0 });
    engine.ack();
    engine.ack();
    engine.submit({ type: 'attack', targetIndex: 0 });
    expect(engine.combatant('boss_seversky').hp).toBe(400);
    expect(engine.logTail(1)[0]?.key).toBe(BATTLE_LOG_LAYERS);
    engine.ack();
    engine.ack();
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.combatant('boss_seversky').hp).toBe(400);
    expect(engine.logTail(1)[0]?.key).toBe(BATTLE_LOG_LAYERS);
  });

  it('phase 3 runs brush → paint → canvas once shadows are gone', () => {
    const engine = new BattleEngine({
      rngState: 79,
      flags: { [READ_FRESCO_07_FLAG]: true },
      heroes: [hero('h', { items: [flashCamera()], hp: 500, maxHp: 500, spd: 20 })],
      enemies: [severskyBoss({ hp: 5000, maxHp: 5000, atk: 1, spd: 1 })],
      summonTemplates: { wet_shadow: wetShadowTemplate() },
    });
    engine.submit({ type: 'item', itemId: 'flash_camera', targetIndex: 0 });
    expect(engine.combatant('boss_seversky').bossPhase).toBe(SEVERSKY_PHASE_OPEN);
    const inert: Command = { type: 'attack', targetIndex: 0 };
    engine.ack();
    engine.ack();
    playRound(engine, () => inert);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_SEVERSKY_BRUSH)).toBe(true);
    playRound(engine, () => inert);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_SEVERSKY_PAINT)).toBe(true);
    playRound(engine, () => inert);
    expect(engine.logTail(20).some((entry) => entry.key === BATTLE_LOG_SEVERSKY_CANVAS)).toBe(true);
  });
});
