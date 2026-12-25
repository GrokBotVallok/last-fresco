/**
 * Full-version QTE parameters (docs/FULL-DESIGN.md §6.3; PLAN-NEXT §3.2).
 * `QTEScene` already reads `windowMs` from the event `qteSpec`; these constants
 * are the canonical windows/damage for F4–F6 content and the future `FullSpec`.
 * Prototype `qte_plaster` / `qte_chandelier` stay in `PrototypeSpec.QTE_EXPECTED`.
 */

/** Shared QTE confirm keys (03 §4.11; prototype events). */
export const QTE_CONFIRM_KEYS = ['Space', 'Enter'] as const;

/** Z5 greenhouse glass-roof collapse (FULL-DESIGN §6.3; 02 §7.4). */
export const QTE_GLASS_ID = 'qte_glass';
export const QTE_GLASS_WINDOW_MS = 1500;
export const QTE_GLASS_FAIL_DAMAGE = 12;

/** Z6 tower falling beam; PLAN-NEXT prioritises Z6 over the doc3 Z8 mention (§9.4). */
export const QTE_BEAM_ID = 'qte_beam';
export const QTE_BEAM_WINDOW_MS = 1200;
export const QTE_BEAM_FAIL_DAMAGE = 14;

/** Fail damage always hits the active group's leader and ignores DEF (03 §4.11). */
export const QTE_FAIL_TARGET_LEADER = 'leader';

/**
 * Expected full-version QTE table for tests and the future `FullSpec.QTE_EXPECTED`.
 * Settings «Увеличенное окно QTE» still apply +50% in `Session` (2250 / 1800 ms).
 */
export const FULL_QTE_EXPECTED = {
  [QTE_GLASS_ID]: {
    keys: QTE_CONFIRM_KEYS,
    windowMs: QTE_GLASS_WINDOW_MS,
    failDamage: QTE_GLASS_FAIL_DAMAGE,
    failTarget: QTE_FAIL_TARGET_LEADER,
  },
  [QTE_BEAM_ID]: {
    keys: QTE_CONFIRM_KEYS,
    windowMs: QTE_BEAM_WINDOW_MS,
    failDamage: QTE_BEAM_FAIL_DAMAGE,
    failTarget: QTE_FAIL_TARGET_LEADER,
  },
} as const;

export type FullQteId = keyof typeof FULL_QTE_EXPECTED;
