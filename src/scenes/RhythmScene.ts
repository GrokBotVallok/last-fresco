import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { hasItem } from '../systems/InventorySystem';
import { RHYTHM_LAYOUT as L } from '../ui/rhythmLayout';
import { sessionOf } from '../ui/registry';
import { rhythmHudModel } from '../ui/rhythmUi';
import { GOLD, HINT_FILL, INK, MUTED, SCREEN_H, SCREEN_W, STRIP_FILL } from '../ui/theme';
import { hintById } from '../ui/tutorial';
import { HoverCursor, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, panel } from '../ui/widgets';

export class RhythmScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private hover = new HoverCursor();

  constructor() {
    super('Rhythm');
  }

  create(): void {
    this.hover.reset();
    this.cameras.main.setBackgroundColor('#0e1116');
    const session = sessionOf(this);
    const handler = (code: string) => this.onKey(code, session);
    const offRefresh = session.bus.on('ui:refresh', () => {
      if (this.scene.isActive()) this.redraw(session);
    });
    session.rhythmKey = handler;
    this.events.once('shutdown', () => {
      offRefresh();
      if (session.rhythmKey === handler) session.rhythmKey = null;
      this.hover.reset();
      this.draw.clear();
    });
    this.redraw(session);
  }

  private canPlayRecorded(session: Session): boolean {
    return hasItem(session.state, 'dictaphone', 'any') || hasItem(session.state, 'dictaphone_spare', 'any');
  }

  private onKey(code: string, session: Session): void {
    if (isCancel(code)) {
      session.cancelRhythm();
      return;
    }
    if (code === 'KeyR' && this.canPlayRecorded(session)) {
      session.playRecordedRhythm();
      return;
    }
    if (isConfirmOrInteract(code)) session.tapRhythm();
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    const hud = rhythmHudModel({
      attempt: session.rhythmAttempt,
      taps: session.rhythmTaps,
      canPlayRecorded: this.canPlayRecorded(session),
      lastMatched: session.rhythmLastMatched,
    });
    this.draw
      .text(L.title.x, L.title.y, session.text('rhythm.title'), {
        size: L.title.size,
        color: GOLD,
        align: 'center',
        width: L.title.width,
      })
      .setOrigin(0.5, 0);
    this.draw
      .text(L.body.x, L.body.y, session.text('rhythm.body'), {
        size: L.body.size,
        color: INK,
        align: 'center',
        width: L.body.width,
      })
      .setOrigin(0.5, 0);
    this.draw
      .text(L.status.x, L.status.y, session.text(hud.statusKey), {
        size: L.status.size,
        color: GOLD,
        align: 'center',
        width: L.status.width,
      })
      .setOrigin(0.5, 0);
    this.draw
      .text(L.taps.x, L.taps.y, session.text('rhythm.taps', { n: hud.tapCount, max: hud.neededBeats }), {
        size: L.taps.size,
        color: INK,
      })
      .setOrigin(0.5, 0);
    this.draw
      .text(L.attempts.x, L.attempts.y, session.text('rhythm.attempts', { n: hud.attemptsLeft }), {
        size: L.attempts.size,
        color: MUTED,
      })
      .setOrigin(0.5, 0);
    this.draw
      .text(SCREEN_W / 2, L.actions.tapY, session.text('rhythm.tap'), {
        size: L.actions.size,
        color: INK,
        align: 'center',
        width: L.panel.width,
      })
      .setOrigin(0.5, 0);
    paintHoverChrome(
      g,
      SCREEN_W / 2 - L.actions.zoneWidth / 2,
      L.actions.tapY,
      L.actions.zoneWidth,
      L.actions.zoneHeight,
      this.hover.index === 0,
    );
    this.draw.zone(
      SCREEN_W / 2 - L.actions.zoneWidth / 2,
      L.actions.tapY,
      L.actions.zoneWidth,
      L.actions.zoneHeight,
      () => session.tapRhythm(),
      this.hover.bind(0, () => this.redraw(session)),
    );
    if (hud.recordedAvailable) {
      this.draw
        .text(SCREEN_W / 2, L.actions.recordedY, session.text('rhythm.recorded'), {
          size: L.actions.size,
          color: GOLD,
        })
        .setOrigin(0.5, 0);
      paintHoverChrome(
        g,
        SCREEN_W / 2 - L.actions.zoneWidth / 2,
        L.actions.recordedY,
        L.actions.zoneWidth,
        L.actions.zoneHeight,
        this.hover.index === 1,
      );
      this.draw.zone(
        SCREEN_W / 2 - L.actions.zoneWidth / 2,
        L.actions.recordedY,
        L.actions.zoneWidth,
        L.actions.zoneHeight,
        () => session.playRecordedRhythm(),
        this.hover.bind(1, () => this.redraw(session)),
      );
    }
    this.draw
      .text(SCREEN_W / 2, L.actions.cancelY, session.text('rhythm.cancel'), {
        size: L.actions.size,
        color: MUTED,
      })
      .setOrigin(0.5, 0);
    paintHoverChrome(
      g,
      SCREEN_W / 2 - L.actions.zoneWidth / 2,
      L.actions.cancelY,
      L.actions.zoneWidth,
      L.actions.zoneHeight,
      this.hover.index === 2,
    );
    this.draw.zone(
      SCREEN_W / 2 - L.actions.zoneWidth / 2,
      L.actions.cancelY,
      L.actions.zoneWidth,
      L.actions.zoneHeight,
      () => session.cancelRhythm(),
      this.hover.bind(2, () => this.redraw(session)),
    );
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('rhythm')) session.ackHint(hint.id);
  }
}
