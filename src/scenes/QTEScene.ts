import Phaser from 'phaser';
import type { QteSpec } from '../core/Session';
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
} from '../core/qteSfx';
import { audioOf, sessionOf } from '../ui/registry';
import { hintById } from '../ui/tutorial';
import {
  createQteClock,
  pauseQteClock,
  qteClockPaused,
  qteElapsedMs,
  qteFocusLost,
  qteRemainingMs,
  resumeQteClock,
  startQteClock,
  type QteClock,
} from '../ui/qteClock';
import { MS_PER_SECOND, QTE_COLORS, QTE_LAYOUT as L } from '../ui/qteLayout';
import { VISUAL_QTE_BAR_LOW_RATIO } from '../ui/visualThresholds';
import { DANGER, GOLD, INK, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, bar, panel } from '../ui/widgets';

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export class QTEScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private barGfx: Phaser.GameObjects.Graphics | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private banner: Phaser.GameObjects.Text | null = null;
  private spec: QteSpec | null = null;
  private clock: QteClock = createQteClock();
  private finished = false;
  private startCuePlayed = false;
  private lastTickIndex = -1;
  private captionKey = QTE_CAPTION_START;
  /** Bumped on every create so a completion timer from the previous QTE cannot resolve the next one. */
  private generation = 0;
  private onVisibility = (): void => {
    this.syncFocusPause();
  };
  private onBlur = (): void => {
    this.syncFocusPause();
  };
  private onFocus = (): void => {
    this.syncFocusPause();
  };

  constructor() {
    super('QTE');
  }

  create(): void {
    this.generation += 1;
    this.cameras.main.setBackgroundColor(QTE_COLORS.backdropCss);
    this.barGfx?.destroy();
    this.timerText?.destroy();
    this.captionText?.destroy();
    this.banner?.destroy();
    this.barGfx = null;
    this.timerText = null;
    this.captionText = null;
    this.banner = null;
    this.spec = null;
    this.clock = createQteClock();
    this.finished = false;
    this.startCuePlayed = false;
    this.lastTickIndex = -1;
    this.captionKey = QTE_CAPTION_START;
    this.unbindFocus();
    const session = sessionOf(this);
    const spec = session.qteSpec;
    if (!spec) {
      session.qteKey = null;
      this.scene.stop();
      return;
    }
    this.spec = spec;
    session.qteKey = (code) => {
      if (this.finished) return;
      if (qteClockPaused(this.clock)) return;
      if (spec.keys.includes(code)) this.finish(true);
      else this.finish(false);
    };
    this.bindFocus();
    this.events.once('shutdown', () => {
      session.qteKey = null;
      this.unbindFocus();
      this.barGfx?.destroy();
      this.barGfx = null;
      this.draw.clear();
    });
    const g = this.draw.gfx();
    g.fillStyle(QTE_COLORS.backdrop, L.overlayAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    const panelW = SCREEN_W - L.panel.horizontalInset;
    const panelX = (SCREEN_W - panelW) / 2;
    const contentW = panelW - L.panel.paddingX * 2;
    panel(g, panelX, L.panel.y, panelW, L.panel.height);
    const titleKey = `qte.${spec.id}`;
    const title = session.text(titleKey);
    this.draw.text(panelX + L.panel.paddingX, L.title.y, title === titleKey ? session.text('qte.plaster_title') : title, {
      size: L.title.size,
      color: GOLD,
      width: contentW,
    });
    this.draw.text(panelX + L.panel.paddingX, L.instruction.y, session.text('qte.instruction', { key: session.text('qte.keys') }), {
      size: L.instruction.size,
      color: INK,
      width: contentW,
    });
    this.barGfx = this.add.graphics();
    const keys = this.draw.text(panelX + L.keys.xOffset, L.keys.y, `[${session.text('qte.keys')}]`, {
      size: L.keys.size,
      color: GOLD,
    });
    keys.setDepth(L.keys.depth);
    const press = this.draw.text(L.press.x, L.press.y, session.text('touch.qte'), {
      size: L.press.size,
      color: GOLD,
    });
    press.setOrigin(0.5, 0);
    this.draw.zone(panelX + panelW / 2 - L.press.zoneOffsetX, L.press.zoneY, L.press.zoneWidth, L.press.zoneHeight, () => {
      if (!this.finished && !qteClockPaused(this.clock)) this.finish(true);
    });
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('qte')) {
      this.draw.text(panelX + L.panel.paddingX, L.hint.y, hint.text, {
        size: L.hint.size,
        color: INK,
        width: contentW,
      });
      session.ackHint(hint.id);
    }
  }

  update(): void {
    const spec = this.spec;
    const gfx = this.barGfx;
    if (!spec || !gfx || this.finished) return;
    this.syncFocusPause();
    const now = nowMs();
    this.clock = startQteClock(this.clock, now);
    if (!this.startCuePlayed) {
      this.startCuePlayed = true;
      this.captionKey = QTE_CAPTION_START;
      audioOf(this).play(QTE_SFX_START);
    }
    const paused = qteClockPaused(this.clock);
    const left = qteRemainingMs(this.clock, now, spec.windowMs);
    const ratio = spec.windowMs <= 0 ? 0 : left / spec.windowMs;
    const session = sessionOf(this);
    const g = gfx;
    g.clear();
    const panelW = SCREEN_W - L.panel.horizontalInset;
    const panelX = (SCREEN_W - panelW) / 2;
    bar(
      g,
      panelX + L.panel.paddingX,
      L.bar.y,
      panelW - L.bar.rightInset,
      L.bar.height,
      ratio,
      left < spec.windowMs * VISUAL_QTE_BAR_LOW_RATIO ? QTE_COLORS.lowBar : QTE_COLORS.bar,
    );
    if (!this.timerText) {
      this.timerText = this.draw.text(SCREEN_W - panelX - L.timer.rightInset, L.timer.y, '', {
        size: L.timer.size,
        color: INK,
      });
      this.timerText.setOrigin(1, 0);
    }
    const sec = (left / MS_PER_SECOND).toFixed(1).replace('.', ',');
    this.timerText.setText(session.text('qte.time_left', { sec }));
    if (!paused) {
      const tickIndex = Math.floor(qteElapsedMs(this.clock, now) / QTE_TICK_INTERVAL_MS);
      if (tickIndex > this.lastTickIndex && tickIndex > 0) {
        this.lastTickIndex = tickIndex;
        this.captionKey = QTE_CAPTION_TICK;
        audioOf(this).play(QTE_SFX_TICK);
      }
    } else {
      this.captionKey = QTE_CAPTION_PAUSED;
    }
    if (!this.captionText) {
      this.captionText = this.draw.text(SCREEN_W / 2, L.caption.y, '', {
        size: L.caption.size,
        color: INK,
      });
      this.captionText.setOrigin(0.5, 0);
    }
    this.captionText.setText(this.captionValue());
    if (!paused && left <= 0 && this.clock.startedAt >= 0) this.finish(false);
  }

  /**
   * Caption text for the current QTE state. Subtitles off hides the sound cues
   * (T6, SUBTITLES.md §2) but keeps the paused-state notice, which is not a sound.
   */
  private captionValue(): string {
    const session = sessionOf(this);
    if (!session.settings.showSubtitles && this.captionKey !== QTE_CAPTION_PAUSED) return '';
    return session.text(this.captionKey);
  }

  private finish(ok: boolean): void {
    if (this.finished) return;
    this.finished = true;
    const generation = this.generation;
    const session = sessionOf(this);
    this.captionKey = ok ? QTE_CAPTION_SUCCESS : QTE_CAPTION_FAIL;
    audioOf(this).play(ok ? QTE_SFX_SUCCESS : QTE_SFX_FAIL);
    if (this.banner) this.banner.destroy();
    this.banner = this.draw.text(L.banner.x, L.banner.y, session.text(ok ? 'qte.success' : 'qte.failure'), {
      size: L.banner.size,
      color: ok ? GOLD : DANGER,
    });
    this.banner.setOrigin(0.5, 0);
    if (this.captionText) this.captionText.setText(this.captionValue());
    this.time.delayedCall(L.completionDelayMs, () => {
      if (generation !== this.generation) return;
      session.completeQte(ok);
    });
  }

  private bindFocus(): void {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.onBlur);
      window.addEventListener('focus', this.onFocus);
    }
  }

  private unbindFocus(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.onBlur);
      window.removeEventListener('focus', this.onFocus);
    }
  }

  private syncFocusPause(): void {
    if (this.finished || !this.spec) return;
    const hidden = typeof document !== 'undefined' ? document.visibilityState : undefined;
    const focused = typeof document !== 'undefined' ? document.hasFocus() : undefined;
    const lost = qteFocusLost(hidden, focused);
    const now = nowMs();
    if (lost) this.clock = pauseQteClock(this.clock, now);
    else this.clock = resumeQteClock(this.clock, now);
  }
}
