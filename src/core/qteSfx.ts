/**
 * Named QTE sound cues (#84, PLAN.md §8.1 п. 3).
 * Start / tick / success / fail each have a dedicated clip; captions live in
 * `public/i18n/ru.json` under `qte.caption.*`.
 */

export const QTE_SFX_START = 'sfx_qte_start';
export const QTE_SFX_TICK = 'sfx_qte_tick';
export const QTE_SFX_SUCCESS = 'sfx_qte_success';
export const QTE_SFX_FAIL = 'sfx_qte_fail';

/** How often the QTE tick cue plays while the window is running. */
export const QTE_TICK_INTERVAL_MS = 250;

export const QTE_CAPTION_START = 'qte.caption.start';
export const QTE_CAPTION_TICK = 'qte.caption.tick';
export const QTE_CAPTION_SUCCESS = 'qte.caption.success';
export const QTE_CAPTION_FAIL = 'qte.caption.fail';
export const QTE_CAPTION_PAUSED = 'qte.caption.paused';
