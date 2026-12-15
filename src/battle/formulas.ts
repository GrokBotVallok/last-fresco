import { Rng } from '../core/Rng';

/** Physical hit. Variance is an inclusive -2..2 drawn from the seeded RNG. */
export function physicalDamage(atk: number, def: number, rng: Rng): number {
  const variance = (rng.nextU32() % 5) - 2;
  return Math.max(1, atk - Math.floor(def / 2) + variance);
}

export function fleeChance(heroSpd: number, enemySpd: number): number {
  const chance = 0.45 + (heroSpd - enemySpd) * 0.03;
  return Math.max(0.2, Math.min(0.85, chance));
}
