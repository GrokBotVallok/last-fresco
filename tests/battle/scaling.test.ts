import { describe, expect, it } from 'vitest';
import { groupSizeIndex, scaleAtk, scaleByGroupSize, scaleHp } from '../../src/battle/EnemyScaling';

describe('EnemyScaling by active group size', () => {
  it('normal enemies: HP ceil(0.60/0.85/1.00) and ATK ceil(0.75/0.90/1.00)', () => {
    const cases = [
      { hp: 12, atk: 5, expected: [[8, 4], [11, 5], [12, 5]] },
      { hp: 8, atk: 3, expected: [[5, 3], [7, 3], [8, 3]] },
      { hp: 18, atk: 7, expected: [[11, 6], [16, 7], [18, 7]] },
    ];
    for (const entry of cases) {
      for (const n of [1, 2, 3]) {
        const [hp, atk] = entry.expected[n - 1] as [number, number];
        expect(scaleHp(entry.hp, n, false)).toBe(hp);
        expect(scaleAtk(entry.atk, n)).toBe(atk);
      }
    }
  });

  it('bosses: HP ceil(0.35/0.70/1.00) and ATK ceil(0.75/0.90/1.00)', () => {
    const hp = [35, 70, 100];
    const atk = [7, 9, 9];
    for (const n of [1, 2, 3]) {
      expect(scaleHp(100, n, true)).toBe(hp[n - 1]);
      expect(scaleAtk(9, n)).toBe(atk[n - 1]);
    }
  });

  it('scaleByGroupSize scales only HP/ATK and keeps DEF/SPD/other fields', () => {
    const boss = { id: 'boss_butler', hp: 100, atk: 9, def: 4, spd: 4, boss: true, pattern: 'butler' as const };
    const scaled = scaleByGroupSize(boss, 2);
    expect(scaled).toEqual({ ...boss, hp: 70, atk: 9 });
    expect(scaled.def).toBe(4);
    expect(scaled.spd).toBe(4);
    expect(boss.hp).toBe(100);

    const normal = { hp: 12, atk: 5 };
    expect(scaleByGroupSize(normal, 1)).toEqual({ hp: 8, atk: 4 });
  });

  it('clamps group size to 1..3', () => {
    expect(groupSizeIndex(0)).toBe(1);
    expect(groupSizeIndex(-2)).toBe(1);
    expect(groupSizeIndex(2)).toBe(2);
    expect(groupSizeIndex(9)).toBe(3);
    expect(scaleHp(100, 0, true)).toBe(35);
    expect(scaleHp(100, 9, true)).toBe(100);
  });
});
