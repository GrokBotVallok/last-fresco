import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { FINAL_CHOICE_LAYOUT as L } from '../ui/finalChoiceLayout';
import { sessionOf } from '../ui/registry';
import { GOLD, HINT_FILL, INK, MUTED, SCREEN_BG, SCREEN_H, SCREEN_W, STRIP_FILL } from '../ui/theme';
import { finalChoiceViewModel } from '../ui/endingView';
import { hintById } from '../ui/tutorial';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';

export class FinalChoiceScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private hover = new HoverCursor();

  constructor() {
    super('FinalChoice');
  }

  create(): void {
    this.cursor = 0;
    this.hover.reset();
    this.cameras.main.setBackgroundColor(SCREEN_BG);
    const session = sessionOf(this);
    const handler = (code: string) => this.onKey(code, session);
    session.finalChoiceKey = handler;
    this.events.once('shutdown', () => {
      if (session.finalChoiceKey === handler) session.finalChoiceKey = null;
      this.hover.reset();
      this.draw.clear();
    });
    this.redraw(session);
  }

  private onKey(code: string, session: Session): void {
    const model = finalChoiceViewModel(session.state);
    if (isCancel(code)) {
      if (!model.cancelCloses) return;
    }
    const options = model.options;
    if (options.length === 0) return;
    const dir = menuDir(code);
    if (dir === 'up' || dir === 'down') {
      this.cursor = dir === 'up' ? (this.cursor - 1 + options.length) % options.length : (this.cursor + 1) % options.length;
    } else if (isConfirmOrInteract(code)) {
      const chosen = options[Math.min(this.cursor, options.length - 1)];
      if (chosen) session.chooseFinalChoice(chosen.id);
      return;
    }
    this.redraw(session);
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    const model = finalChoiceViewModel(session.state);
    this.draw
      .text(L.title.x, L.title.y, session.text('final_choice.title'), {
        size: L.title.size,
        color: GOLD,
        align: 'center',
        width: L.title.width,
      })
      .setOrigin(0.5, 0);
    this.draw
      .text(L.body.x, L.body.y, session.text(model.required ? 'final_choice.body' : 'final_choice.locked'), {
        size: L.body.size,
        color: INK,
        align: 'center',
        width: L.body.width,
      })
      .setOrigin(0.5, 0);
    model.options.forEach((option, index) => {
      const y = L.options.firstY + index * L.options.stepY;
      const selected = index === this.cursor;
      const hovered = this.hover.index === index;
      paintHoverChrome(
        g,
        SCREEN_W / 2 - L.options.zoneWidth / 2,
        y,
        L.options.zoneWidth,
        L.options.zoneHeight,
        hovered,
      );
      const prefix = selected && session.settings.contrastFocus ? '› ' : '';
      this.draw
        .text(SCREEN_W / 2, y, `${hoverMarker(hovered, session.settings.contrastFocus)}${prefix}${session.text(option.labelKey)}`, {
          size: L.options.size,
          color: selected ? GOLD : INK,
          align: 'center',
          width: L.options.width,
        })
        .setOrigin(0.5, 0);
      this.draw.zone(
        SCREEN_W / 2 - L.options.zoneWidth / 2,
        y,
        L.options.zoneWidth,
        L.options.zoneHeight,
        () => {
          this.cursor = index;
          session.chooseFinalChoice(option.id);
        },
        this.hover.bind(index, () => this.redraw(session)),
      );
    });
    const hint = session.peekHint();
    const hintText =
      hint && hintById(hint.id)?.modes.includes('finalChoice') ? hint.text : session.text('final_choice.hint');
    if (hint && hintById(hint.id)?.modes.includes('finalChoice')) session.ackHint(hint.id);
    this.draw
      .text(L.hint.x, L.hint.y, hintText, {
        size: L.hint.size,
        color: MUTED,
        align: 'center',
        width: L.hint.width,
      })
      .setOrigin(0.5, 0);
  }
}
