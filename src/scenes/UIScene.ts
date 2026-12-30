import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { activeGroup, heroById } from '../core/state';
import { SCREEN_W } from '../core/constants';
import { audioOf, inputOf, sessionMaybe, sessionOf } from '../ui/registry';
import { isLowHp, lowHpWarningVisible } from '../ui/hud';
import { heroPortraitFrame, portraitScaredFromMode } from '../ui/portraits';
import { revealText, textSpeedCps } from '../ui/settings';
import { HUD_LAYOUT, UI_TIMINGS } from '../ui/hudLayout';
import {
  SUBTITLE_LAYOUT,
  SUBTITLE_TEXT_WIDTH,
  SUBTITLE_TIMING,
  subtitleAlpha,
  subtitleDeduped,
} from '../ui/subtitleConfig';
import {
  DANGER,
  GOLD,
  GOLD_FILL,
  GOLD_LINE_FILL,
  HINT_FILL,
  HP_FILL,
  HP_LOW_FILL,
  INK,
  MUTED,
  STRIP_FILL,
  voiceSpeakerColor,
} from '../ui/theme';
import { HoverCursor, paintHoverChrome } from '../ui/hover';
import { DrawList, bar, panel } from '../ui/widgets';
import { findInteract } from '../systems/MovementSystem';
import { showEnding } from './flow';

/** Context action hint prefix; E is the primary look/interact alias (#65). */
const INTERACT_HINT = 'E/Enter/Z';

const HIDDEN_MODES = new Set([
  'doc',
  'qte',
  'battle',
  'ending',
  'prototypeEnd',
  'menu',
  'inventory',
  'groups',
  'journal',
  'map',
  'save',
  'pause',
  'settings',
]);

export class UIScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private lastLongDraw = 0;
  private lastDialogDraw = 0;
  private lowHpVisible = true;
  private dialogDoneLine: Session['line'] = null;
  private bindings: { offRefresh: () => void; offEnding: () => void } | null = null;
  private hover = new HoverCursor();
  /** Sound subtitle shown by the explore widget (T6, `docs/SUBTITLES.md`). */
  private subtitleKey: string | null = null;
  private subtitleStartedAt = 0;
  private lastSubtitleKey = '';
  private lastSubtitleAt = 0;
  private offSubtitle: (() => void) | null = null;

  constructor() {
    super('UI');
  }

  create(): void {
    this.lastLongDraw = 0;
    this.lastDialogDraw = 0;
    this.lowHpVisible = true;
    this.dialogDoneLine = null;
    this.hover.reset();
    this.subtitleKey = null;
    this.subtitleStartedAt = 0;
    this.lastSubtitleKey = '';
    this.lastSubtitleAt = 0;
    this.bindings?.offRefresh();
    this.bindings?.offEnding();
    this.bindings = null;
    this.offSubtitle?.();
    this.offSubtitle = audioOf(this).onSubtitle?.((_clip, key) => this.onSubtitle(key)) ?? null;
    this.cameras.main.transparent = true;
    const session = sessionOf(this);
    const offRefresh = session.bus.on('ui:refresh', () => this.redraw());
    const offEnding = session.bus.on('ending', () => {
      this.time.delayedCall(0, () => showEnding(this.game));
    });
    this.bindings = { offRefresh, offEnding };
    this.events.once('shutdown', () => {
      this.bindings?.offRefresh();
      this.bindings?.offEnding();
      this.bindings = null;
      this.offSubtitle?.();
      this.offSubtitle = null;
      this.hover.reset();
      this.draw.clear();
    });
    this.redraw();
  }

  update(_time: number, delta: number): void {
    const session = sessionMaybe(this);
    if (!session) return;
    for (const code of inputOf(this).drain()) session.handleKey(code);
    session.holdMove(delta);
    session.expireToast();
    if (session.mode === 'explore') {
      const group = activeGroup(session.state);
      const hasLow = group?.members.some((id) => {
        const hero = heroById(session.state, id);
        return hero.alive && isLowHp(hero.hp, hero.maxHp);
      });
      if (hasLow) {
        const visible = lowHpWarningVisible(Date.now(), !session.settings.reduceAnimations);
        if (visible !== this.lowHpVisible) {
          this.lowHpVisible = visible;
          this.redraw();
        }
      }
    }
    if (session.mode === 'longAction' && Date.now() - this.lastLongDraw >= UI_TIMINGS.longActionRedrawMs) {
      this.lastLongDraw = Date.now();
      this.redraw();
    }
    if (session.mode === 'dialog' && session.line) {
      const cps = textSpeedCps(session.settings);
      if (cps > 0) {
        const now = Date.now();
        const shown = revealText(session.line.text, now - session.lineStartedAt, cps);
        if (shown.length >= session.line.text.length) {
          // Always paint the completed line once, even if the last tick already revealed it.
          if (this.dialogDoneLine !== session.line) {
            this.dialogDoneLine = session.line;
            this.redraw();
          }
        } else if (now - this.lastDialogDraw >= UI_TIMINGS.dialogRedrawMs) {
          this.lastDialogDraw = now;
          this.redraw();
        }
      }
    }
    this.syncSubtitle(session);
  }

  /** Records a subtitle event from the audio bus (T6). */
  private onSubtitle(key: string): void {
    const now = Date.now();
    if (subtitleDeduped(key, this.lastSubtitleKey, now - this.lastSubtitleAt)) return;
    this.subtitleKey = key;
    this.subtitleStartedAt = now;
    this.lastSubtitleKey = key;
    this.lastSubtitleAt = now;
    this.redraw();
  }

  /**
   * Drops the subtitle outside `explore` (the slot is taken by the dialog, QTE
   * panel, long-action hint or a modal) and repaints while it fades or expires.
   */
  private syncSubtitle(session: Session): void {
    if (session.mode !== 'explore') {
      this.subtitleKey = null;
      return;
    }
    if (this.subtitleKey === null) return;
    const elapsed = Date.now() - this.subtitleStartedAt;
    if (elapsed >= SUBTITLE_TIMING.holdMs) {
      this.subtitleKey = null;
      this.redraw();
      return;
    }
    const fade = session.settings.reduceAnimations ? 0 : SUBTITLE_TIMING.fadeMs;
    if (fade > 0 && (elapsed < fade || SUBTITLE_TIMING.holdMs - elapsed < fade)) this.redraw();
  }

  private redraw(): void {
    const session = sessionMaybe(this);
    this.draw.clear();
    if (!session) return;
    if (HIDDEN_MODES.has(session.mode)) return;
    this.drawHud(session);
    if (session.mode === 'longAction' && session.longAction) this.drawLongAction(session);
    if (session.line) this.drawDialog(session);
    if (session.toastText && Date.now() <= session.toastUntil && session.mode === 'explore') {
      const toastLayout = HUD_LAYOUT.toast;
      const toast = this.draw.text(toastLayout.x, toastLayout.y, session.toastText, {
        size: toastLayout.size,
        color: GOLD,
        align: 'center',
        width: toastLayout.width,
      });
      toast.setOrigin(0.5, 0);
    }
    if (session.mode === 'explore') this.drawSubtitle(session);
  }

  /**
   * Draws the non-interactive subtitle plate above the HUD (T6, SUBTITLES.md §2):
   * one centred line, `HINT_FILL` fill, `GOLD_LINE_FILL` accent, `INK` text. It
   * carries no `Zone` and never takes focus or keys.
   */
  private drawSubtitle(session: Session): void {
    const key = this.subtitleKey;
    if (!session.settings.showSubtitles || key === null) return;
    const layout = SUBTITLE_LAYOUT;
    const alpha = subtitleAlpha(Date.now() - this.subtitleStartedAt, session.settings.reduceAnimations);
    const x = (SCREEN_W - layout.maxWidth) / 2;
    const g = this.draw.gfx();
    g.fillStyle(HINT_FILL, layout.alpha * alpha);
    g.fillRect(x, layout.y, layout.maxWidth, layout.height);
    g.fillStyle(GOLD_LINE_FILL, alpha);
    g.fillRect(x, layout.y, layout.accentW, layout.height);
    const line = this.draw.text(
      x + layout.accentW + layout.padX,
      layout.y + (layout.height - layout.size) / 2,
      session.text(key),
      { size: layout.size, color: INK, width: SUBTITLE_TEXT_WIDTH },
    );
    line.setDepth(10);
  }

  private livingGroups(session: Session): string[] {
    return session.state.groups
      .filter((group) => group.members.some((id) => heroById(session.state, id).alive))
      .map((group) => group.id);
  }

  private drawHud(session: Session): void {
    const group = activeGroup(session.state);
    if (!group) return;
    // The dialog overlay owns the bottom strip whenever a line is shown (#67):
    // HUD hints and I/J chips must stay inert and invisible under it, even if
    // the session mode and the dialog line update in different orders.
    const dialogOpen = session.line !== null;
    const exploreHud = session.mode === 'explore' && !dialogOpen;
    const room = session.content.rooms.find((entry) => entry.id === group.roomId);
    const topLayout = HUD_LAYOUT.topBar;
    const top = this.draw.gfx();
    top.fillStyle(STRIP_FILL, topLayout.alpha);
    top.fillRect(topLayout.x, topLayout.y, topLayout.width, topLayout.height);
    const g = this.draw.gfx();
    const activeLabel = session.text('party.active', { id: session.groupLabel(group.id) });
    const title = this.draw.text(topLayout.title.x, topLayout.title.y, activeLabel, {
      size: topLayout.title.size,
      color: GOLD,
    });
    title.setDepth(10);
    const zone = room?.zone && room.id !== 'z4_corridor' ? `${room.zone} · ` : '';
    const roomLabel = this.draw.text(
      topLayout.width - topLayout.room.right,
      topLayout.room.y,
      `${zone}${session.roomName(group.roomId)}`,
      { size: topLayout.room.size, color: INK },
    );
    roomLabel.setOrigin(1, 0);
    roomLabel.setDepth(10);

    const memberLayout = topLayout.member;
    const members = group.members.filter((id) => heroById(session.state, id).alive).slice(0, 3);
    members.forEach((id, index) => {
      const hero = heroById(session.state, id);
      const def = session.content.heroes.find((entry) => entry.id === id);
      const x = memberLayout.startX + index * memberLayout.stepX;
      const y = memberLayout.portraitY;
      const portrait = this.draw.image(
        x,
        y,
        'portraits',
        heroPortraitFrame(
          def?.spriteRow ?? 0,
          hero.hp,
          hero.maxHp,
          portraitScaredFromMode(session.mode),
        ),
      );
      portrait.setOrigin(0, 0);
      portrait.setDisplaySize(memberLayout.portraitW, memberLayout.portraitH);
      portrait.setDepth(10);
      const name = session.heroName(id).split(' ')[0] ?? id;
      const label = this.draw.text(x + memberLayout.nameOffsetX, y + memberLayout.nameOffsetY, name, {
        size: memberLayout.nameSize,
        color: INK,
      });
      label.setDepth(10);
      const ratio = hero.maxHp === 0 ? 0 : hero.hp / hero.maxHp;
      const low = isLowHp(hero.hp, hero.maxHp);
      const color = low ? HP_LOW_FILL : HP_FILL;
      bar(
        g,
        x + memberLayout.hpBarOffsetX,
        y + memberLayout.hpBarOffsetY,
        memberLayout.hpBarW,
        memberLayout.hpBarH,
        ratio,
        color,
      );
      const hp = this.draw.text(x + memberLayout.hpOffsetX, y + memberLayout.hpOffsetY, `${hero.hp}`, {
        size: memberLayout.hpSize,
        color: INK,
      });
      hp.setDepth(10);
      if (low && this.lowHpVisible) {
        // 03 §3.2: low HP is not colour-only — a blinking warning icon sits beside the number.
        const warning = this.draw.text(
          x + memberLayout.warningOffsetX,
          y + memberLayout.warningOffsetY,
          '!',
          { size: memberLayout.warningSize, color: DANGER },
        );
        warning.setOrigin(0.5, 0);
        warning.setDepth(10);
      }
    });

    const chipLayout = topLayout.switchChip;
    const groups = this.livingGroups(session);
    if (groups.length > 1 && session.state.flags.intro_vestibule_seen === true) {
      const other = groups.find((id) => id !== session.state.activeGroupId);
      if (other) {
        const chip = this.draw.text(chipLayout.x, chipLayout.y, `Tab · ${session.groupLabel(other)}`, {
          size: chipLayout.size,
          color: GOLD,
        });
        chip.setOrigin(1, 0);
        chip.setDepth(10);
        if (exploreHud) {
          paintHoverChrome(
            g,
            chip.x - chip.width - chipLayout.zonePadX,
            chip.y - chipLayout.zonePadY,
            chip.width + chipLayout.zonePadX * 2,
            chipLayout.zoneHeight,
            this.hover.index === 0,
          );
          this.draw.zone(
            chip.x - chip.width - chipLayout.zonePadX,
            chip.y - chipLayout.zonePadY,
            chip.width + chipLayout.zonePadX * 2,
            chipLayout.zoneHeight,
            () => session.handleKey('Tab'),
            this.hover.bind(0, () => this.redraw()),
          );
        }
      }
    }

    const bottomLayout = HUD_LAYOUT.bottomBar;
    panel(g, bottomLayout.x, bottomLayout.y, bottomLayout.width, bottomLayout.height, STRIP_FILL, bottomLayout.alpha);
    if (session.mode === 'longAction' && session.longAction) return;

    let hintText = '';
    if (exploreHud) {
      const found = findInteract(session.state, session.content);
      if (found?.floor) {
        const item = (session.state.floorItems[group.roomId] ?? []).find(
          (entry) => entry.x === found.floor?.x && entry.y === found.floor?.y,
        );
        hintText = `${INTERACT_HINT} — ${item ? session.itemName(item.itemId) : session.text('ui.floor')}`;
      } else if (found?.locked) {
        hintText = `${INTERACT_HINT} — ${session.text('door.locked')}`;
      } else if (found) {
        hintText = `${INTERACT_HINT} — ${session.text('ui.interact')}`;
      } else {
        hintText = `${INTERACT_HINT} — ${session.text('ui.interact')}`;
      }
    }
    if (hintText) {
      const hintLayout = bottomLayout.hint;
      const line = this.draw.text(hintLayout.x, hintLayout.y, hintText, {
        size: hintLayout.size,
        color: INK,
        width: hintLayout.width,
      });
      line.setDepth(10);
    }
    if (exploreHud) {
      const zoneLayout = bottomLayout.hintZone;
      this.draw.zone(zoneLayout.x, zoneLayout.y, zoneLayout.width, zoneLayout.height, () =>
        session.handleKey('Enter'),
      );
      const hint = session.peekHint();
      if (hint) {
        const tutorialLayout = bottomLayout.tutorial;
        const line = this.draw.text(tutorialLayout.x, tutorialLayout.y, hint.text, {
          size: tutorialLayout.size,
          color: GOLD,
          width: tutorialLayout.width,
        });
        line.setDepth(10);
        session.ackHint(hint.id);
      }
      const invLayout = bottomLayout.inventoryChip;
      const invChip = this.draw.text(invLayout.x, invLayout.y, `I ${session.text('ui.inventory')}`, {
        size: invLayout.size,
        color: MUTED,
        width: invLayout.width,
      });
      invChip.setDepth(10);
      const invZone = invLayout.zone;
      paintHoverChrome(g, invZone.x, invZone.y, invZone.width, invZone.height, this.hover.index === 1);
      this.draw.zone(
        invZone.x,
        invZone.y,
        invZone.width,
        invZone.height,
        () => session.handleKey('KeyI'),
        this.hover.bind(1, () => this.redraw()),
      );
      const journalLayout = bottomLayout.journalChip;
      const journalChip = this.draw.text(journalLayout.x, journalLayout.y, `J ${session.text('ui.journal')}`, {
        size: journalLayout.size,
        color: MUTED,
        width: journalLayout.width,
      });
      journalChip.setDepth(10);
      const journalZone = journalLayout.zone;
      paintHoverChrome(g, journalZone.x, journalZone.y, journalZone.width, journalZone.height, this.hover.index === 2);
      this.draw.zone(
        journalZone.x,
        journalZone.y,
        journalZone.width,
        journalZone.height,
        () => session.handleKey('KeyJ'),
        this.hover.bind(2, () => this.redraw()),
      );
    }
  }

  private drawLongAction(session: Session): void {
    const runtime = session.longAction;
    if (!runtime) return;
    const g = this.draw.gfx();
    const actionLayout = HUD_LAYOUT.longAction;
    const labelKey = runtime.spec.labelKey ?? `long_action.${runtime.spec.id}`;
    this.draw.text(actionLayout.label.x, actionLayout.label.y, session.text(labelKey), {
      size: actionLayout.label.size,
      color: GOLD,
      width: actionLayout.label.width,
    });
    const ratio = runtime.durationMs <= 0 ? 1 : Math.max(0, Math.min(1, runtime.remainingMs / runtime.durationMs));
    bar(
      g,
      actionLayout.bar.x,
      actionLayout.bar.y,
      actionLayout.bar.width,
      actionLayout.bar.height,
      ratio,
      GOLD_FILL,
    );
    const sec = (Math.max(0, runtime.remainingMs) / 1000).toFixed(1).replace('.', ',');
    const time = this.draw.text(
      actionLayout.time.x,
      actionLayout.time.y,
      session.text('qte.time_left', { sec }),
      { size: actionLayout.time.size, color: INK },
    );
    time.setDepth(10);
    const cancel = this.draw.text(
      actionLayout.cancel.x,
      actionLayout.cancel.y,
      session.text('long_action.cancel'),
      { size: actionLayout.cancel.size, color: MUTED },
    );
    cancel.setDepth(10);
    if (runtime.interruptOnEncounter) {
      const warn = this.draw.text(
        actionLayout.warning.x,
        actionLayout.warning.y,
        session.text('long_action.may_interrupt'),
        { size: actionLayout.warning.size, color: DANGER },
      );
      warn.setDepth(10);
    }
    const hint = session.peekHint();
    if (hint) {
      const hintLayout = actionLayout.hint;
      panel(
        g,
        hintLayout.panelX,
        hintLayout.panelY,
        hintLayout.panelWidth,
        hintLayout.panelHeight,
        HINT_FILL,
        actionLayout.alpha,
      );
      this.draw
        .text(hintLayout.textX, hintLayout.textY, hint.text, {
          size: hintLayout.size,
          color: GOLD,
          width: hintLayout.textWidth,
        })
        .setDepth(10);
      session.ackHint(hint.id);
    }
  }

  private drawDialog(session: Session): void {
    if (!session.line) return;
    const g = this.draw.gfx();
    const dialogLayout = HUD_LAYOUT.dialog;
    panel(
      g,
      dialogLayout.x,
      dialogLayout.y,
      dialogLayout.width,
      dialogLayout.height,
      STRIP_FILL,
      dialogLayout.alpha,
    );
    const line = session.line;
    let textX = dialogLayout.textX;
    if (line.portraitId) {
      const def = session.content.heroes.find((entry) => entry.id === line.portraitId);
      if (def && this.textures.exists('portraits')) {
        const portraitLayout = dialogLayout.portrait;
        const speaker = session.state.heroes.find((hero) => hero.id === def.id);
        const portrait = this.draw.image(
          portraitLayout.x,
          portraitLayout.y,
          'portraits',
          heroPortraitFrame(
            def.spriteRow,
            speaker?.hp ?? 0,
            speaker?.maxHp ?? 0,
            portraitScaredFromMode(session.mode),
          ),
        );
        portrait.setOrigin(0, 0);
        portrait.setDisplaySize(portraitLayout.width, portraitLayout.height);
      }
      textX = dialogLayout.textWithPortraitX;
    }
    const cps = textSpeedCps(session.settings);
    const shown = revealText(line.text, Date.now() - session.lineStartedAt, cps);
    const bodyWidth = dialogLayout.right - textX - dialogLayout.rightPadding;
    if (line.speaker) {
      this.draw.text(textX, dialogLayout.speakerY, line.speaker, {
        size: dialogLayout.speakerSize,
        color: voiceSpeakerColor(line.voiceKind),
      });
      this.draw.text(textX, dialogLayout.bodyY, shown, {
        size: dialogLayout.bodySize,
        color: INK,
        width: bodyWidth,
      });
    } else {
      this.draw.text(textX, dialogLayout.bodyNoSpeakerY, shown, {
        size: dialogLayout.bodySize,
        color: INK,
        width: bodyWidth,
      });
    }
    const next = this.draw.text(
      dialogLayout.right - dialogLayout.next.right,
      dialogLayout.next.y,
      session.text('ui.next'),
      { size: dialogLayout.next.size, color: MUTED },
    );
    next.setOrigin(1, 0);
    const zoneLayout = dialogLayout.zone;
    this.draw.zone(zoneLayout.x, zoneLayout.y, zoneLayout.width, zoneLayout.height, () => session.advance());
  }
}
