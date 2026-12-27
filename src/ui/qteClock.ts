/**
 * QTE timer clock with pause on tab blur / hidden (#84, PLAN.md §8.1 п. 4).
 * Decision: pause the countdown while the tab is hidden or the window is
 * blurred; resume with the remaining time. The QTE does not fail solely
 * because focus was lost. Gameplay windows are not shortened by animation
 * settings.
 */

export interface QteClock {
  /** `performance.now()` when the QTE window started; `-1` before the first tick. */
  startedAt: number;
  /** Instant the clock was paused, or `null` while running. */
  pausedAt: number | null;
  /** Total milliseconds spent paused, excluded from elapsed time. */
  pausedAccumMs: number;
}

export function createQteClock(): QteClock {
  return { startedAt: -1, pausedAt: null, pausedAccumMs: 0 };
}

export function startQteClock(clock: QteClock, nowMs: number): QteClock {
  if (clock.startedAt >= 0) return clock;
  return { startedAt: nowMs, pausedAt: null, pausedAccumMs: 0 };
}

export function pauseQteClock(clock: QteClock, nowMs: number): QteClock {
  if (clock.startedAt < 0 || clock.pausedAt !== null) return clock;
  return { ...clock, pausedAt: nowMs };
}

export function resumeQteClock(clock: QteClock, nowMs: number): QteClock {
  if (clock.pausedAt === null) return clock;
  const pausedFor = Math.max(0, nowMs - clock.pausedAt);
  return {
    startedAt: clock.startedAt,
    pausedAt: null,
    pausedAccumMs: clock.pausedAccumMs + pausedFor,
  };
}

/** Elapsed window time excluding paused intervals. */
export function qteElapsedMs(clock: QteClock, nowMs: number): number {
  if (clock.startedAt < 0) return 0;
  const end = clock.pausedAt ?? nowMs;
  return Math.max(0, end - clock.startedAt - clock.pausedAccumMs);
}

export function qteRemainingMs(clock: QteClock, nowMs: number, windowMs: number): number {
  return Math.max(0, windowMs - qteElapsedMs(clock, nowMs));
}

export function qteClockPaused(clock: QteClock): boolean {
  return clock.pausedAt !== null;
}

/** True when the document is hidden or the window does not have focus. */
export function qteFocusLost(
  visibilityState: string | undefined,
  hasFocus: boolean | undefined,
): boolean {
  if (visibilityState === 'hidden') return true;
  if (hasFocus === false) return true;
  return false;
}
