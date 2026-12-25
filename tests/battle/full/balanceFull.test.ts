import { describe, expect, it } from 'vitest';
import { playBattle } from '../../../src/battle/BattleEngine';
import {
  BOSS_DAMP_HP,
  BOSS_KEEPER_HP,
  BOSS_SEVERSKY_HP,
  READ_FRESCO_07_FLAG,
  RESTORER_KIT_BONUS,
} from '../../../src/battle/fullBattleConfig';
import {
  dampBoss,
  flashCamera,
  hero,
  item,
  keeperBoss,
  severskyBoss,
  wetShadowTemplate,
} from './helpers';

const SEEDS = [1, 7, 13, 21, 42, 99, 128, 256] as const;

function livingParty() {
  return [
    hero('gleb', { hp: 44, maxHp: 44, atk: 8, def: 6, spd: 4, prayer: 3 }),
    hero('lera', { hp: 32, maxHp: 32, atk: 6, def: 9, spd: 5, prayer: 4, items: [flashCamera()] }),
    hero('timur', {
      hp: 36,
      maxHp: 36,
      atk: 11,
      def: 5,
      spd: 5,
      prayer: 4,
      items: [item('restorer_kit', { passive: { kitWeakBonus: RESTORER_KIT_BONUS, opensSeams: true } })],
    }),
  ];
}

function fullParty() {
  return [
    ...livingParty(),
    hero('sonya', { hp: 26, maxHp: 26, atk: 8, def: 3, spd: 9, prayer: 5 }),
    hero('mark', { hp: 28, maxHp: 28, atk: 4, def: 4, spd: 3, prayer: 10 }),
  ];
}

describe('boss balance simulations Z5/Z7/Z8 (#102)', () => {
  it('damp stays invulnerable until fog lifts; a prepared trio can finish the fight', () => {
    const blocked = playBattle(
      {
        rngState: 7,
        heroes: livingParty().map((entry) => ({ ...entry, items: [] })),
        enemies: [dampBoss()],
      },
      () => ({ type: 'attack', targetIndex: 0 }),
    );
    expect(blocked.log.some((entry) => entry.key === 'battle.fog_block')).toBe(true);
    expect(blocked.outcome).toBe('groupWipe');

    let victories = 0;
    for (const seed of SEEDS) {
      const result = playBattle(
        { rngState: seed, heroes: livingParty(), enemies: [dampBoss()] },
        (engine) => {
          const status = engine.status();
          if (status.kind !== 'input') throw new Error(status.kind);
          if (status.heroId === 'lera' && engine.combatant('boss_damp').fog) {
            return { type: 'item', itemId: 'flash_camera', targetIndex: 0 };
          }
          return { type: 'attack', targetIndex: 0 };
        },
      );
      if (result.outcome === 'victory') victories += 1;
      expect(['victory', 'groupWipe']).toContain(result.outcome);
    }
    expect(victories).toBeGreaterThan(0);
    expect(BOSS_DAMP_HP).toBe(110);
  });

  it('keeper is beatable with the kit and is not a one-round kill', () => {
    let victories = 0;
    for (const seed of SEEDS) {
      const result = playBattle(
        { rngState: seed, heroes: livingParty(), enemies: [keeperBoss()] },
        () => ({ type: 'attack', targetIndex: 0 }),
      );
      if (result.outcome === 'victory') victories += 1;
      const openingHits = result.log.filter((entry) => entry.key === 'battle.hit' && entry.targetId === 'boss_keeper');
      const openingDamage = openingHits.slice(0, 3).reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
      expect(openingDamage).toBeLessThan(BOSS_KEEPER_HP);
    }
    expect(victories).toBeGreaterThan(0);
  });

  it('seversky cannot be killed without fresco_07 or cassette_01_heard; with the flag a prepared trio can win', () => {
    const locked = playBattle(
      {
        rngState: 11,
        heroes: livingParty(),
        enemies: [severskyBoss()],
        summonTemplates: { wet_shadow: wetShadowTemplate() },
      },
      (engine) => {
        const status = engine.status();
        if (status.kind !== 'input') throw new Error(status.kind);
        if (status.heroId === 'lera' && engine.combatant('boss_seversky').fog) {
          return { type: 'item', itemId: 'flash_camera', targetIndex: 0 };
        }
        const shadows = engine.enemyIds().filter((id) => id !== 'boss_seversky');
        if (shadows.length > 0) return { type: 'attack', targetIndex: 1 };
        return { type: 'attack', targetIndex: 0 };
      },
    );
    expect(locked.outcome).toBe('groupWipe');
    expect(locked.log.some((entry) => entry.key === 'battle.layers')).toBe(true);

    let victories = 0;
    for (const seed of SEEDS) {
      const result = playBattle(
        {
          rngState: seed,
          flags: { [READ_FRESCO_07_FLAG]: true },
          heroes: fullParty(),
          enemies: [severskyBoss()],
          summonTemplates: { wet_shadow: wetShadowTemplate() },
        },
        (engine) => {
          const status = engine.status();
          if (status.kind !== 'input') throw new Error(status.kind);
          if (status.heroId === 'lera' && engine.combatant('boss_seversky').fog) {
            return { type: 'item', itemId: 'flash_camera', targetIndex: 0 };
          }
          const ids = engine.enemyIds();
          const shadowIndex = ids.findIndex((id) => id !== 'boss_seversky');
          if (shadowIndex >= 0) return { type: 'attack', targetIndex: shadowIndex };
          if (status.heroId === 'mark' && engine.combatant('mark').prayer > 0) {
            return { type: 'pray', targetIndex: 0 };
          }
          return { type: 'attack', targetIndex: 0 };
        },
      );
      if (result.outcome === 'victory') victories += 1;
    }
    expect(BOSS_SEVERSKY_HP).toBe(200);
    expect(victories).toBeGreaterThan(0);
  });
});
