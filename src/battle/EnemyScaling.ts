/**
 * Enemy scaling by the number of living heroes in the active group (02 §5.1).
 * `n` is clamped to 1..3. HP and ATK are rounded up with `ceil`; DEF and SPD
 * are never scaled.
 */
export function groupSizeIndex(groupSize: number): 1 | 2 | 3 {
  if (!Number.isFinite(groupSize)) return 1;
  const n = Math.trunc(groupSize);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

const NORMAL_HP_PERCENT = [60, 85, 100] as const;
const BOSS_HP_PERCENT = [35, 70, 100] as const;
const ATK_PERCENT = [75, 90, 100] as const;

export function scaleHp(hp: number, groupSize: number, boss = false): number {
  const n = groupSizeIndex(groupSize);
  const table = boss ? BOSS_HP_PERCENT : NORMAL_HP_PERCENT;
  return Math.ceil((hp * table[n - 1]) / 100);
}

export function scaleAtk(atk: number, groupSize: number): number {
  const n = groupSizeIndex(groupSize);
  return Math.ceil((atk * ATK_PERCENT[n - 1]) / 100);
}

/** Returns a copy of the enemy definition with scaled HP and ATK; DEF/SPD stay untouched. */
export function scaleByGroupSize<T extends { hp: number; atk: number; boss?: boolean }>(
  enemy: T,
  groupSize: number,
): T {
  return {
    ...enemy,
    hp: scaleHp(enemy.hp, groupSize, enemy.boss === true),
    atk: scaleAtk(enemy.atk, groupSize),
  };
}

export const scaleEnemyHp = scaleHp;
export const scaleEnemyAtk = scaleAtk;
