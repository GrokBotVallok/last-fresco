import { Rng } from '../core/Rng';
import type { LockDownStatus } from './types';

export const CRIT_CHANCE = 0.1;
export const MIN_DAMAGE = 2;
export const PRAYER_BASE_DAMAGE = 6;
export const PRAYER_BASE_STUN_PERCENT = 40;
export const PRAYER_STUN_PER_TRUTH = 5;
export const PRAYER_STUN_MAX_PERCENT = 95;

export interface AttackOptions {
  kitBonus?: number;
  dazed?: boolean;
}

export interface HeroAttackResult {
  /** Damage before the critical multiplier, after the minimum of 2. */
  base: number;
  damage: number;
  crit: boolean;
}

/**
 * Effective enemy DEF for the current round:
 * - open butler seams force DEF to 1 while `round <= seamsUntilRound`;
 * - `lockDown` subtracts its amount (floored at 0) while `round <= untilRound`;
 * - otherwise the base DEF is used. DEF itself is never mutated.
 */
export function effectiveDef(
  target: { def: number; lockDown?: LockDownStatus; seamsUntilRound?: number },
  round: number,
): number {
  if (target.seamsUntilRound != null && target.seamsUntilRound > 0 && round <= target.seamsUntilRound) {
    return 1;
  }
  if (target.lockDown && round <= target.lockDown.untilRound) {
    return Math.max(0, target.def - target.lockDown.amount);
  }
  return target.def;
}

/** Inclusive -2..2 variance draw. */
export function rollVariance(rng: Rng): number {
  return rng.int(-2, 2);
}

/**
 * Hero attack: variance, then crit roll. `dazed` is applied by the caller and
 * cleared after the attack. Minimum base damage is 2; crit floors `base * 1.5`.
 */
export function heroAttackDamage(
  atk: number,
  defEff: number,
  rng: Rng,
  options: AttackOptions = {},
): HeroAttackResult {
  const variance = rollVariance(rng);
  const kitBonus = options.kitBonus ?? 0;
  const dazedPenalty = options.dazed ? 2 : 0;
  const base = Math.max(MIN_DAMAGE, atk + kitBonus + variance - defEff - dazedPenalty);
  const crit = rng.chance(CRIT_CHANCE);
  return { base, damage: crit ? Math.floor(base * 1.5) : base, crit };
}

/** Enemy attack: variance only, no critical hits, minimum damage 2. */
export function enemyAttackDamage(atk: number, heroDef: number, rng: Rng): number {
  const variance = rollVariance(rng);
  return Math.max(MIN_DAMAGE, atk + variance - heroDef);
}

/** Inclusive 0..2 prayer variance draw. */
export function prayerVariance(rng: Rng): number {
  return rng.int(0, 2);
}

export function prayerDamage(
  prayer: number,
  truthCount: number,
  dictaphoneBonus: number,
  variance: number,
): number {
  return (
    PRAYER_BASE_DAMAGE +
    prayer +
    Math.floor(truthCount / 2) +
    dictaphoneBonus +
    variance
  );
}

/** Probability (0..1) that a surviving prayer target is stunned. */
export function prayerStunChance(truthCount: number): number {
  const percent = Math.min(
    PRAYER_STUN_MAX_PERCENT,
    PRAYER_BASE_STUN_PERCENT + PRAYER_STUN_PER_TRUTH * truthCount,
  );
  return percent / 100;
}

/** Flee chance from average SPD of the living heroes and living enemies. */
export function fleeChance(heroSpd: number, enemySpd: number): number {
  const chance = 0.5 + 0.05 * (heroSpd - enemySpd);
  return Math.max(0.2, Math.min(0.9, chance));
}
