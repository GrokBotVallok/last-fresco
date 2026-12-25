/**
 * Full-version timers (docs/FULL-DESIGN.md §5.4). F0 confirmed TimerSystem is
 * required. Collapse damage/interval numbers are F3/F6 and are not invented here.
 */

export const TIMER_KIND_REPAINT_REVEAL = 'repaintReveal';
export const TIMER_KIND_COLLAPSE = 'collapse';
export const TIMER_KIND_LONG_ACTION = 'longAction';

/** Session play-time interval reused as the explore tick for `GameState.timers`. */
export const TIMER_SESSION_TICK_MS = 1000;

/**
 * Modes where timers pause (doc2 TimerSystem: battle and menus).
 * Explore and longAction keep ticking.
 */
export const TIMER_PAUSED_MODES = [
  'title',
  'battle',
  'pause',
  'settings',
  'inventory',
  'groups',
  'journal',
  'map',
  'save',
  'dialog',
  'doc',
  'qte',
  'menu',
  'ending',
  'prototypeEnd',
] as const;

export function timersPausedInMode(mode: string): boolean {
  return (TIMER_PAUSED_MODES as readonly string[]).includes(mode);
}
