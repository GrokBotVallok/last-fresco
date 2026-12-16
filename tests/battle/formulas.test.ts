import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import {
  CRIT_CHANCE,
  effectiveDef,
  enemyAttackDamage,
  fleeChance,
  heroAttackDamage,
  prayerDamage,
  prayerStunChance,
} from '../../src/battle/formulas';

function probeVar(seed: number): number {
  return -2 + (new Rng(seed).nextU32() % 5);
}

describe('battle formulas v2', () => {
  it('hero attack: variance then crit, minimum base 2, crit floors 1.5x', () => {
    for (let seed = 1; seed <= 80; seed += 1) {
      const probe = new Rng(seed);
      const variance = -2 + (probe.nextU32() % 5);
      const crit = probe.chance(CRIT_CHANCE);
      const atk = 9;
      const def = 3;
      const kitBonus = seed % 2 === 0 ? 4 : 0;
      const dazed = seed % 3 === 0;
      const base = Math.max(2, atk + kitBonus + variance - def - (dazed ? 2 : 0));
      const expected = crit ? Math.floor(base * 1.5) : base;
      const result = heroAttackDamage(atk, def, new Rng(seed), { kitBonus, dazed });
      expect(result).toEqual({ base, damage: expected, crit });
    }
    // The minimum before crit is 2.
    for (let seed = 1; seed <= 20; seed += 1) {
      const result = heroAttackDamage(1, 50, new Rng(seed), { kitBonus: 0, dazed: true });
      expect(result.base).toBe(2);
      expect(result.damage === 2 || result.damage === 3).toBe(true);
    }
  });

  it('enemy attack: variance only, no crit, minimum 2', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const probe = new Rng(seed);
      const variance = -2 + (probe.nextU32() % 5);
      const expected = Math.max(2, 8 + variance - 4);
      expect(enemyAttackDamage(8, 4, new Rng(seed))).toBe(expected);
      expect(enemyAttackDamage(1, 100, new Rng(seed))).toBe(2);
    }
    expect(probeVar(1)).toBe(new Rng(1).int(-2, 2));
  });

  it('prayer damage and stun chance use truth_count and dictaphone bonus', () => {
    expect(prayerDamage(4, 0, 0, 0)).toBe(10);
    expect(prayerDamage(4, 3, 0, 2)).toBe(6 + 4 + 1 + 0 + 2);
    expect(prayerDamage(10, 6, 2, 1)).toBe(6 + 10 + 3 + 2 + 1);
    expect(prayerStunChance(0)).toBe(0.4);
    expect(prayerStunChance(3)).toBe(0.55);
    expect(prayerStunChance(11)).toBe(0.95);
    expect(prayerStunChance(50)).toBe(0.95);
  });

  it('flee chance clamps to 0.2..0.9', () => {
    expect(fleeChance(10, 10)).toBeCloseTo(0.5);
    expect(fleeChance(14, 10)).toBeCloseTo(0.7);
    expect(fleeChance(100, 0)).toBeCloseTo(0.9);
    expect(fleeChance(0, 100)).toBeCloseTo(0.2);
  });

  it('effectiveDef handles seams_open and lockDown windows without mutating base DEF', () => {
    const seams = { def: 4, seamsUntilRound: 2 };
    expect(effectiveDef(seams, 1)).toBe(1);
    expect(effectiveDef(seams, 2)).toBe(1);
    expect(effectiveDef(seams, 3)).toBe(4);
    expect(effectiveDef({ def: 4, seamsUntilRound: 0 }, 1)).toBe(4);
    expect(seams.def).toBe(4);

    const locked = { def: 6, lockDown: { amount: 4, untilRound: 2 } };
    expect(effectiveDef(locked, 1)).toBe(2);
    expect(effectiveDef(locked, 2)).toBe(2);
    expect(effectiveDef(locked, 3)).toBe(6);
    expect(effectiveDef({ def: 2, lockDown: { amount: 4, untilRound: 5 } }, 1)).toBe(0);
  });
});
