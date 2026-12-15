import Phaser from 'phaser';
import { resolveEnding } from '../systems/EndingSystem';
import { inputOf, sessionMaybe } from '../ui/registry';
import { GOLD, INK, MUTED } from '../ui/theme';
import { DrawList, isConfirm, panel } from '../ui/widgets';
import { showTitle } from './flow';

export class EndingScene extends Phaser.Scene {
  private draw = new DrawList(this);

  constructor() {
    super('Ending');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#100c0a');
    this.events.once('shutdown', () => this.draw.clear());
    this.redraw();
  }

  update(): void {
    for (const code of inputOf(this).drain()) {
      if (isConfirm(code) || code === 'Escape' || code === 'KeyE') this.exit();
    }
  }

  private exit(): void {
    const session = sessionMaybe(this);
    if (session) session.toTitle();
    else showTitle(this.game);
  }

  private redraw(): void {
    this.draw.clear();
    const session = sessionMaybe(this);
    const g = this.draw.gfx();
    g.fillStyle(0x100c0a, 1);
    g.fillRect(0, 0, 480, 320);
    panel(g, 24, 16, 432, 288);
    if (!session) return;
    const ending = resolveEnding(session.content.endings, session.state);
    this.draw.text(40, 28, session.text(ending.titleKey), { size: 22, color: GOLD, width: 400 });
    let y = 64;
    for (const key of ending.bodyKeys) {
      const line = this.draw.text(40, y, session.text(key), { size: 14, color: INK, width: 400 });
      y += line.height + 8;
    }
    for (const hero of session.state.heroes) {
      const mark = hero.alive ? session.text('ending.living') : session.text('ending.fallen');
      const color = hero.alive ? INK : MUTED;
      this.draw.text(40, y, `${session.heroName(hero.id)} — ${mark}`, { size: 13, color });
      y += 18;
    }
    this.draw.text(40, y + 4, session.text('ending.time', { min: Math.floor(session.state.playTimeSec / 60) }), {
      size: 12,
      color: MUTED,
    });
    const back = this.draw.text(240, 274, session.text('menu.title'), { size: 16, color: GOLD, align: 'center' });
    back.setOrigin(0.5, 0);
    this.draw.zone(120, 268, 240, 28, () => this.exit());
  }
}
