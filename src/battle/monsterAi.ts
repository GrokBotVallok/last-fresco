import type { Rng } from '../core/Rng';
import {
  DAMP_CYCLE_LENGTH,
  KEEPER_CYCLE_LENGTH,
  SEVERSKY_CYCLE_LENGTH,
} from './fullBattleConfig';
import type { Combatant } from './types';

/**
 * Monster target selection and the deterministic boss cycles
 * (02 §6.2, §8.2–8.3). Enemy fleeing is not part of the v2 rules.
 */
export type ButlerStep = 'tray' | 'dust' | 'raise' | 'creak';

export const BUTLER_STEPS: readonly ButlerStep[] = ['tray', 'dust', 'raise', 'creak'];

export function butlerStep(index: number): ButlerStep {
  const at = ((Math.trunc(index) % BUTLER_STEPS.length) + BUTLER_STEPS.length) % BUTLER_STEPS.length;
  return BUTLER_STEPS[at] as ButlerStep;
}

/** `boss_damp` three-step cycle (FULL-DESIGN §6.2): wind → grip → inhale. */
export type DampStep = 'wind' | 'grip' | 'inhale';
export const DAMP_STEPS: readonly DampStep[] = ['wind', 'grip', 'inhale'];

export function dampStep(index: number): DampStep {
  const at = ((Math.trunc(index) % DAMP_CYCLE_LENGTH) + DAMP_CYCLE_LENGTH) % DAMP_CYCLE_LENGTH;
  return DAMP_STEPS[at] as DampStep;
}

/** `boss_keeper` four-step cycle (FULL-DESIGN §6.2): chunk → squeeze → layers → settle. */
export type KeeperStep = 'chunk' | 'squeeze' | 'layers' | 'settle';
export const KEEPER_STEPS: readonly KeeperStep[] = ['chunk', 'squeeze', 'layers', 'settle'];

export function keeperStep(index: number): KeeperStep {
  const at = ((Math.trunc(index) % KEEPER_CYCLE_LENGTH) + KEEPER_CYCLE_LENGTH) % KEEPER_CYCLE_LENGTH;
  return KEEPER_STEPS[at] as KeeperStep;
}

/** `boss_seversky` phase-3 cycle (FULL-DESIGN §6.2): brush → paint → canvas. */
export type SeverskyStep = 'brush' | 'paint' | 'canvas';
export const SEVERSKY_STEPS: readonly SeverskyStep[] = ['brush', 'paint', 'canvas'];

export function severskyStep(index: number): SeverskyStep {
  const at =
    ((Math.trunc(index) % SEVERSKY_CYCLE_LENGTH) + SEVERSKY_CYCLE_LENGTH) % SEVERSKY_CYCLE_LENGTH;
  return SEVERSKY_STEPS[at] as SeverskyStep;
}

export function livingHeroes(heroes: Combatant[]): Combatant[] {
  return heroes.filter((hero) => hero.alive);
}

/** Basic monsters attack a random living hero; one RNG draw only when there is more than one. */
export function chooseBasicTarget(heroes: Combatant[], rng: Rng): Combatant | null {
  const living = livingHeroes(heroes);
  if (living.length === 0) return null;
  if (living.length === 1) return living[0] ?? null;
  return rng.pick(living);
}

/**
 * Butler step 0 ("Silver tray"): a random living hero, preferably not the same
 * as the previous tray target. One RNG draw when there is more than one
 * eligible target.
 */
export function chooseTrayTarget(
  heroes: Combatant[],
  lastTrayTargetId: string | null,
  rng: Rng,
): Combatant | null {
  const living = livingHeroes(heroes);
  if (living.length === 0) return null;
  const others = lastTrayTargetId ? living.filter((hero) => hero.id !== lastTrayTargetId) : living;
  const pool = others.length > 0 ? others : living;
  if (pool.length === 1) return pool[0] ?? null;
  return rng.pick(pool);
}

/**
 * Butler step 1 ("Dust in the eyes"): living hero with the highest ATK, ties
 * resolved by `group.members` order (the order of `heroes`).
 */
export function chooseDustTarget(heroes: Combatant[]): Combatant | null {
  const living = livingHeroes(heroes);
  let best: Combatant | null = null;
  for (const hero of living) {
    if (!best || hero.atk > best.atk) best = hero;
  }
  return best;
}

/**
 * Highest-ATK living hero; ties keep `group.members` order. Shared by butler
 * dust, damp grip, keeper squeeze and Seversky paint (FULL-DESIGN §6.2).
 */
export function chooseMaxAtkTarget(heroes: Combatant[]): Combatant | null {
  return chooseDustTarget(heroes);
}
