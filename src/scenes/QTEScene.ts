import Phaser from 'phaser';
import type { QteSpec } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { hintById } from '../ui/tutorial';
import { MS_PER_SECOND, QTE_COLORS, QTE_LAYOUT as L } from '../ui/qteLayout';
import { DANGER, GOLD, INK, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, bar, panel } from '../ui/widgets';

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export class QTEScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private barGfx: Phaser.GameObjects.Graphics | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private banner: Phaser.GameObjects.Text | null = null;
  private spec: QteSpec | null = null;
  private started = -1;
  private finished = false;
  /** Bumped on every create so a completion timer from the previous QTE cannot resolve the next one. */
  private generation = 0;

  constructor() {
    super('QTE');
  }

  create(): void {
    this.generation += 1;
    this.cameras.main.setBackgroundColor(QTE_COLORS.backdropCss);
    this.barGfx?.destroy();
    this.timerText?.destroy();
    this.banner?.destroy();
    this.barGfx = null;
    this.timerText = null;
    this.banner = null;
    this.spec = null;
    this.started = -1;
    this.finished = false;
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
      if (spec.keys.includes(code)) this.finish(true);
      else this.finish(false);
    };
    this.events.once('shutdown', () => {
      session.qteKey = null;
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
      if (!this.finished) this.finish(true);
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
    if (this.started < 0) this.started = nowMs();
    const left = Math.max(0, spec.windowMs - (nowMs() - this.started));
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
      left < spec.windowMs * L.bar.lowRatio ? QTE_COLORS.lowBar : QTE_COLORS.bar,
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
    if (left <= 0 && this.started >= 0) this.finish(false);
  }

  private finish(ok: boolean): void {
    if (this.finished) return;
    this.finished = true;
    const generation = this.generation;
    const session = sessionOf(this);
    audioOf(this).play(ok ? 'sfx_ui_confirm' : 'sfx_ui_deny');
    if (this.banner) this.banner.destroy();
    this.banner = this.draw.text(L.banner.x, L.banner.y, session.text(ok ? 'qte.success' : 'qte.failure'), {
      size: L.banner.size,
      color: ok ? GOLD : DANGER,
    });
    this.banner.setOrigin(0.5, 0);
    this.time.delayedCall(L.completionDelayMs, () => {
      if (generation !== this.generation) return;
      session.completeQte(ok);
    });
  }
}
