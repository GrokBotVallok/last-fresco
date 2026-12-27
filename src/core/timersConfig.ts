/**
 * Full-version timers (docs/FULL-DESIGN.md §5.4). F0 confirmed TimerSystem is
 * required. Collapse damage/interval numbers were left unspecified by sources
 * and are fixed here for F6 (#107).
 */

export const TIMER_KIND_REPAINT_REVEAL = 'repaintReveal';
export const TIMER_KIND_COLLAPSE = 'collapse';
export const TIMER_KIND_LONG_ACTION = 'longAction';

/** Z8 rooms where ceiling collapses deal timed damage (FULL-DESIGN §5.4, §5.6). */
export const COLLAPSE_ROOM_IDS = ['z8_gallery', 'z8_hall'] as const;

/** Prefix for collapse timer ids (`collapse_<roomId>`). */
export const COLLAPSE_TIMER_PREFIX = 'collapse_';

/**
 * Interval between Z8 ceiling collapses. Sources require timed damage and an
 * always-open retreat; they do not give milliseconds (FULL-DESIGN §5.4, §9.3).
 */
export const COLLAPSE_INTERVAL_MS = 8000;

/**
 * HP lost by each group's leader when a collapse timer expires in that room.
 * Sources require damage over time and do not give the amount (FULL-DESIGN §5.4).
 */
export const COLLAPSE_DAMAGE = 4;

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
  'finalChoice',
  'rhythm',
] as const;

export function timersPausedInMode(mode: string): boolean {
  return (TIMER_PAUSED_MODES as readonly string[]).includes(mode);
}
