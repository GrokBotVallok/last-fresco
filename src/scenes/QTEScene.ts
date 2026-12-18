import Phaser from 'phaser';
import type { QteSpec } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { hintById } from '../ui/tutorial';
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
    this.cameras.main.setBackgroundColor('#0e1116');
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
    g.fillStyle(0x0e1116, 0.4);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    const panelW = SCREEN_W - 160;
    const panelX = (SCREEN_W - panelW) / 2;
    panel(g, panelX, 78, panelW, 116);
    const titleKey = `qte.${spec.id}`;
    const title = session.text(titleKey);
    this.draw.text(panelX + 16, 88, title === titleKey ? session.text('qte.plaster_title') : title, {
      size: 14,
      color: GOLD,
      width: panelW - 32,
    });
    this.draw.text(panelX + 16, 108, session.text('qte.instruction', { key: session.text('qte.keys') }), {
      size: 8,
      color: INK,
      width: panelW - 32,
    });
    this.barGfx = this.add.graphics();
    const keys = this.draw.text(panelX + 16, 170, `[${session.text('qte.keys')}]`, { size: 10, color: GOLD });
    keys.setDepth(5);
    const press = this.draw.text(SCREEN_W / 2, 170, session.text('touch.qte'), { size: 10, color: GOLD });
    press.setOrigin(0.5, 0);
    this.draw.zone(panelX + panelW / 2 - 70, 166, 140, 22, () => {
      if (!this.finished) this.finish(true);
    });
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('qte')) {
      this.draw.text(panelX + 16, 183, hint.text, { size: 8, color: INK, width: panelW - 32 });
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
    const panelW = SCREEN_W - 160;
    const panelX = (SCREEN_W - panelW) / 2;
    bar(g, panelX + 16, 132, panelW - 60, 10, ratio, left < spec.windowMs * 0.3 ? 0xd9433a : 0xd9b36a);
    if (!this.timerText) {
      this.timerText = this.draw.text(SCREEN_W - panelX - 16, 130, '', { size: 8, color: INK });
      this.timerText.setOrigin(1, 0);
    }
    const sec = (left / 1000).toFixed(1).replace('.', ',');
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
    this.banner = this.draw.text(SCREEN_W / 2, 152, session.text(ok ? 'qte.success' : 'qte.failure'), {
      size: 16,
      color: ok ? GOLD : DANGER,
    });
    this.banner.setOrigin(0.5, 0);
    this.time.delayedCall(250, () => {
      if (generation !== this.generation) return;
      session.completeQte(ok);
    });
  }
}
