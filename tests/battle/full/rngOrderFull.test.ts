import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../../src/battle/BattleEngine';
import { FLASH_CAMERA_SPARE_ITEM_ID } from '../../../src/battle/fullBattleConfig';
import type { Command } from '../../../src/battle/types';
import {
  advance,
  dampBoss,
  digest,
  findFlashSeed,
  flashSpare,
  hero,
  keeperBoss,
  playRound,
  severskyBoss,
  wetShadowTemplate,
} from './helpers';
import { READ_FRESCO_07_FLAG } from '../../../src/battle/fullBattleConfig';

describe('full-version battle RNG order and seed determinism (#102)', () => {
  it('damp: fogged attack draws nothing; after clear, wind is pick+variance and grip/inhale are variance/zero', () => {
    const seed = 83;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [
        hero('h1', { hp: 500, maxHp: 500, spd: 10 }),
        hero('h2', { hp: 500, maxHp: 500, spd: 9 }),
      ],
      enemies: [dampBoss({ hp: 5000, maxHp: 5000, atk: 1, spd: 1, fog: false })],
    });
    const attack: Command = { type: 'attack', targetIndex: 0 };
    playRound(engine, () => attack);
    // two hero attacks (variance+crit each) + wind pick + wind variance
    expect(engine.rngState()).toBe(advance(seed, 6));
    playRound(engine, () => attack);
    // two hero attacks + grip variance (max ATK, no pick)
    expect(engine.rngState()).toBe(advance(seed, 11));
    playRound(engine, () => attack);
    // two hero attacks + inhale zero
    expect(engine.rngState()).toBe(advance(seed, 15));
  });

  it('keeper: chunk pick+variance, squeeze variance, layers/settle zero', () => {
    const seed = 89;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [
        hero('h1', { hp: 500, maxHp: 500, spd: 10 }),
        hero('h2', { hp: 500, maxHp: 500, spd: 9 }),
      ],
      enemies: [keeperBoss({ hp: 5000, maxHp: 5000, atk: 1, spd: 1 })],
    });
    const attack: Command = { type: 'attack', targetIndex: 0 };
    playRound(engine, () => attack);
    expect(engine.rngState()).toBe(advance(seed, 6));
    playRound(engine, () => attack);
    expect(engine.rngState()).toBe(advance(seed, 11));
    playRound(engine, () => attack);
    expect(engine.rngState()).toBe(advance(seed, 15));
    playRound(engine, () => attack);
    expect(engine.rngState()).toBe(advance(seed, 19));
  });

  it('spare flash always consumes exactly one chance draw', () => {
    const seed = findFlashSeed(true);
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [flashSpare()], spd: 20 })],
      enemies: [dampBoss({ hp: 400, maxHp: 400, spd: 1 })],
    });
    engine.submit({ type: 'item', itemId: FLASH_CAMERA_SPARE_ITEM_ID, targetIndex: 0 });
    expect(engine.rngState()).toBe(advance(seed, 1));
  });

  it('replays damp, keeper and seversky fights bit-exactly for the same seed and commands', () => {
    const damp = (seed: number) => ({
      rngState: seed,
      heroes: [hero('h', { hp: 80, maxHp: 80, items: [] })],
      enemies: [dampBoss({ hp: 40, maxHp: 40, fog: false })],
    });
    const keeper = (seed: number) => ({
      rngState: seed,
      heroes: [hero('h', { hp: 80, maxHp: 80 })],
      enemies: [keeperBoss({ hp: 40, maxHp: 40 })],
    });
    const seversky = (seed: number) => ({
      rngState: seed,
      flags: { [READ_FRESCO_07_FLAG]: true },
      heroes: [hero('h', { hp: 80, maxHp: 80 })],
      enemies: [severskyBoss({ hp: 40, maxHp: 40, fog: false })],
      summonTemplates: { wet_shadow: wetShadowTemplate() },
    });
    const attack = (): Command => ({ type: 'attack', targetIndex: 0 });
    expect(digest(damp(101), attack)).toBe(digest(damp(101), attack));
    expect(digest(damp(102), attack)).not.toBe(digest(damp(101), attack));
    expect(digest(keeper(101), attack)).toBe(digest(keeper(101), attack));
    expect(digest(seversky(101), attack)).toBe(digest(seversky(101), attack));
  });
});
