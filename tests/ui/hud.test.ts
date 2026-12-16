import { describe, expect, it } from 'vitest';
import { isLowHp, LOW_HP_BLINK_MS, lowHpWarningVisible } from '../../src/ui/hud';

describe('low HP HUD helpers', () => {
  it('detects HP below 30% of max', () => {
    expect(isLowHp(13, 44)).toBe(true);
    expect(isLowHp(14, 44)).toBe(false);
    expect(isLowHp(0, 44)).toBe(true);
    expect(isLowHp(0, 0)).toBe(false);
  });

  it('blinks the warning icon no faster than once per 1.2 s and stays static with reduced animations', () => {
    expect(LOW_HP_BLINK_MS).toBe(1200);
    expect(lowHpWarningVisible(0)).toBe(true);
    expect(lowHpWarningVisible(LOW_HP_BLINK_MS - 1)).toBe(true);
    expect(lowHpWarningVisible(LOW_HP_BLINK_MS)).toBe(false);
    expect(lowHpWarningVisible(LOW_HP_BLINK_MS * 2)).toBe(true);
    expect(lowHpWarningVisible(LOW_HP_BLINK_MS, false)).toBe(true);
  });
});
