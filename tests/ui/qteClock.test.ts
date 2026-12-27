import { describe, expect, it } from 'vitest';
import {
  QTE_CAPTION_FAIL,
  QTE_CAPTION_PAUSED,
  QTE_CAPTION_START,
  QTE_CAPTION_SUCCESS,
  QTE_CAPTION_TICK,
  QTE_SFX_FAIL,
  QTE_SFX_START,
  QTE_SFX_SUCCESS,
  QTE_SFX_TICK,
  QTE_TICK_INTERVAL_MS,
} from '../../src/core/qteSfx';
import {
  createQteClock,
  pauseQteClock,
  qteClockPaused,
  qteElapsedMs,
  qteFocusLost,
  qteRemainingMs,
  resumeQteClock,
  startQteClock,
} from '../../src/ui/qteClock';
import {
  VISUAL_LOW_HP_BLINK_MS,
  VISUAL_LOW_HP_RATIO,
  VISUAL_QTE_BAR_LOW_RATIO,
} from '../../src/ui/visualThresholds';
import { AUDIO_NAMES } from '../../src/ui/audio';

describe('QTE focus pause and E6 thresholds (#84)', () => {
  it('pauses elapsed time on blur/hidden and resumes with the remaining window', () => {
    let clock = startQteClock(createQteClock(), 1000);
    expect(qteElapsedMs(clock, 1300)).toBe(300);
    clock = pauseQteClock(clock, 1300);
    expect(qteClockPaused(clock)).toBe(true);
    expect(qteElapsedMs(clock, 1800)).toBe(300);
    expect(qteRemainingMs(clock, 1800, 1500)).toBe(1200);
    clock = resumeQteClock(clock, 1800);
    expect(qteClockPaused(clock)).toBe(false);
    expect(qteElapsedMs(clock, 1900)).toBe(400);
    expect(qteFocusLost('hidden', true)).toBe(true);
    expect(qteFocusLost('visible', false)).toBe(true);
    expect(qteFocusLost('visible', true)).toBe(false);
  });

  it('declares named QTE sfx, captions and visual thresholds', () => {
    expect(AUDIO_NAMES).toEqual(expect.arrayContaining([QTE_SFX_START, QTE_SFX_TICK, QTE_SFX_SUCCESS, QTE_SFX_FAIL]));
    expect(QTE_CAPTION_START).toBe('qte.caption.start');
    expect(QTE_CAPTION_TICK).toBe('qte.caption.tick');
    expect(QTE_CAPTION_SUCCESS).toBe('qte.caption.success');
    expect(QTE_CAPTION_FAIL).toBe('qte.caption.fail');
    expect(QTE_CAPTION_PAUSED).toBe('qte.caption.paused');
    expect(QTE_TICK_INTERVAL_MS).toBe(250);
    expect(VISUAL_LOW_HP_RATIO).toBe(0.3);
    expect(VISUAL_LOW_HP_BLINK_MS).toBe(1200);
    expect(VISUAL_QTE_BAR_LOW_RATIO).toBe(0.3);
  });
});
