import Phaser from 'phaser';
import type { QteSpec } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { GOLD, INK, MUTED } from '../ui/theme';
import { DrawList, bar, panel } from '../ui/widgets';

export class QTEScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private barGfx: Phaser.GameObjects.Graphics | null = null;
  private spec: QteSpec | null = null;
  private started = -1;
  private finished = false;

  constructor() {
    super('QTE');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#100c0a');
    const session = sessionOf(this);
    const spec = session.qteSpec;
    if (!spec) {
      this.scene.stop();
      return;
    }
    this.spec = spec;
    // Scene clock `now` is still 0 in create and jumps to the game timestamp on the first update.
    this.started = -1;
    this.finished = false;
    session.qteKey = (code) => {
      if (spec.keys.includes(code)) this.finish(true);
    };
    this.events.once('shutdown', () => {
      session.qteKey = null;
      this.barGfx?.destroy();
      this.draw.clear();
    });
    const g = this.draw.gfx();
    g.fillStyle(0x100c0a, 0.72);
    g.fillRect(0, 0, 480, 320);
    panel(g, 40, 78, 400, 150);
    this.draw.text(60, 96, session.text(`qte.${spec.id}`), { size: 20, color: GOLD, width: 360 });
    const key = spec.keys[0] ?? 'Space';
    this.draw.text(60, 140, session.text(`key.${key}`), { size: 16, color: INK });
    this.barGfx = this.add.graphics();
  }

  update(): void {
    const spec = this.spec;
    const gfx = this.barGfx;
    if (!spec || !gfx || this.finished) return;
    if (this.started < 0) this.started = this.time.now;
    const left = spec.windowMs - (this.time.now - this.started);
    const ratio = Math.max(0, left / spec.windowMs);
    gfx.clear();
    bar(gfx, 60, 176, 360, 10, ratio, left < spec.windowMs * 0.3 ? 0xc4503a : 0xe2b14a);
    if (left <= 0) this.finish(false);
  }

  private finish(ok: boolean): void {
    if (this.finished) return;
    this.finished = true;
    const session = sessionOf(this);
    audioOf(this).play(ok ? 'sfx_ui_confirm' : 'sfx_ui_deny');
    this.draw.text(60, 198, session.text(ok ? 'qte.ok' : 'qte.fail'), { size: 16, color: ok ? GOLD : MUTED });
    this.time.delayedCall(320, () => {
      session.completeQte(ok);
    });
  }
}
