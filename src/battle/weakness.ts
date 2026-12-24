import type { BattleItem } from './types';

/** Weaknesses shown by the thermal lamp highlight (02 §1.3, §5.4). */
export type WeaknessKind = 'kit' | 'flash' | 'pray';

export interface Weakness {
  kind: WeaknessKind;
  /** Hero item ids that exploit this weakness; empty for prayer. */
  itemIds: string[];
}

export interface WeaknessTarget {
  kitWeak: boolean;
  ghost: boolean;
  boss: boolean;
  prayImmune: boolean;
}

/**
 * Fallback kit bonuses mirror `BattleEngine.kitBonus` (content `items.json`:
 * restorer_kit +4, restorer_kit_spare +2); an explicit passive value wins.
 */
const KIT_BONUS_FALLBACK: Readonly<Record<string, number>> = {
  restorer_kit: 4,
  restorer_kit_spare: 2,
};

function kitBonus(item: BattleItem): number {
  const fallback = KIT_BONUS_FALLBACK[item.id] ?? 0;
  return item.passive?.kitWeakBonus ?? fallback;
}

/** True when the acting hero's battle items include the thermal lamp passive (02 §1.3, §5.4). */
export function hasWeaknessReveal(items: readonly BattleItem[]): boolean {
  return items.some((item) => item.passive?.revealsWeakness === true);
}

/**
 * Minimal interpretation of 02 §1.3 "thermal_lamp ... подсвечивает уязвимости в UI":
 * only weaknesses the acting hero can actually exploit in this battle are reported:
 * - `kit`: target.kitWeak and a restorer kit (+4/+2) among the hero items;
 * - `flash`: target.ghost and not a boss (BattleEngine immunity), flash_camera among the hero items;
 * - `pray`: target is not prayImmune.
 * Display only: no damage, formula, log or RNG changes.
 */
export function detectWeaknesses(heroItems: readonly BattleItem[], target: WeaknessTarget): Weakness[] {
  const weaknesses: Weakness[] = [];
  if (target.kitWeak) {
    const itemIds = heroItems.filter((item) => kitBonus(item) > 0).map((item) => item.id);
    if (itemIds.length > 0) weaknesses.push({ kind: 'kit', itemIds });
  }
  if (target.ghost && !target.boss) {
    const itemIds = heroItems.filter((item) => item.kind === 'flash').map((item) => item.id);
    if (itemIds.length > 0) weaknesses.push({ kind: 'flash', itemIds });
  }
  if (!target.prayImmune) weaknesses.push({ kind: 'pray', itemIds: [] });
  return weaknesses;
}

/**
 * Weaknesses displayed in battle UI: empty when the acting hero has no item with
 * `passive.revealsWeakness === true` (thermal_lamp; thermal_lamp_spare does not).
 */
export function revealedWeaknesses(heroItems: readonly BattleItem[], target: WeaknessTarget): Weakness[] {
  return hasWeaknessReveal(heroItems) ? detectWeaknesses(heroItems, target) : [];
}
