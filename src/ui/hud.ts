/** HUD low-HP helpers (03 §3.2): colour 13 bar, icon warning, blink <= 1 per 1.2 s. */

export const LOW_HP_RATIO = 0.3;
export const LOW_HP_BLINK_MS = 1200;

export function isLowHp(hp: number, maxHp: number): boolean {
  if (maxHp <= 0) return false;
  return hp / maxHp < LOW_HP_RATIO;
}

/**
 * Low-HP warning icon visibility. Toggling no faster than once per 1.2 s
 * (visible on even intervals) keeps the blink calm; reduced animations keep
 * the icon permanently visible instead of pulsing.
 */
export function lowHpWarningVisible(nowMs: number, animate = true): boolean {
  if (!animate) return true;
  return Math.floor(nowMs / LOW_HP_BLINK_MS) % 2 === 0;
}
