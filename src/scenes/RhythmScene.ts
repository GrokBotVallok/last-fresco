import Phaser from 'phaser';
import { RHYTHM_PUMP_PATTERN_MS } from '../core/rhythmConfig';
import type { Session } from '../core/Session';
import { hasItem } from '../systems/InventorySystem';
import {
  RHYTHM_LAYOUT as L,
  TRACK_HIT_MARK,
  TRACK_MISS_MARK,
  TRACK_OVERFLOW_MARK,
} from '../ui/rhythmLayout';
import { sessionOf } from '../ui/registry';
import {
  RHYTHM_BEAT_COUNT,
  rhythmHudModel,
  rhythmMarkerX,
  rhythmTrackModel,
  type RhythmTrackModel,
} from '../ui/rhythmUi';
import {
  DANGER,
  DANGER_FILL,
  GOLD,
  GOLD_LINE_FILL,
  GOOD,
  GOOD_FILL,
  HINT_FILL,
  INK,
  LINE_FILL,
  MUTED,
  MUTED_FILL,
  SCREEN_H,
  SCREEN_W,
  STRIP_FILL,
  UNKNOWN_LINE_FILL,
} from '../ui/theme';
import { hintById } from '../ui/tutorial';
import { HoverCursor, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, panel } from '../ui/widgets';

/** U+2212 minus for the signed millisecond delta (docs/DESIGN-T7-rhythm.md §5). */
const MINUS = '\u2212';

/** Signed delta caption: `+120`, `−40`, `0` (the `мс` suffix comes from i18n). */
function formatDelta(ms: number): string {
  const rounded = Math.round(ms);
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `${MINUS}${Math.abs(rounded)}`;
  return '0';
}

export class RhythmScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private hover = new HoverCursor();
  /**
   * Display-only tap buffer (T7 #133): `Session` clears `rhythmTaps` on the 4th tap,
   * so the track keeps its own timestamps. The same `Date.now()` value is handed to
   * `tapRhythm`, so the drawn track matches the compare exactly; no rule changes.
   */
  private trackTaps: number[] = [];

  constructor() {
    super('Rhythm');
  }

  create(): void {
    this.hover.reset();
    this.trackTaps = [];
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

  /** Manual tap: mirror the timestamp for the track, then delegate the rules to `Session`. */
  private tap(session: Session): void {
    if (session.mode !== 'rhythm' || session.rhythmAttempt.solved) return;
    const at = Date.now();
    if (this.trackTaps.length >= RHYTHM_BEAT_COUNT) this.trackTaps = [];
    this.trackTaps.push(at);
    session.tapRhythm(at);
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
    if (isConfirmOrInteract(code)) this.tap(session);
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
    const revealed = session.rhythmLastMatched !== null;
    const locked = hud.attemptsLeft === 0 && !hud.solved;
    const track = rhythmTrackModel({
      taps: this.trackTaps,
      patternMs: RHYTHM_PUMP_PATTERN_MS,
      toleranceMs: hud.toleranceMs,
      capacityMs: L.track.capacityMs,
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
    this.drawTrack(g, session, track, hud.toleranceMs, revealed, locked);
    const statusColor = hud.solved
      ? GOOD
      : hud.statusKey === 'rhythm.miss'
        ? DANGER
        : hud.statusKey === 'rhythm.locked'
          ? MUTED
          : GOLD;
    this.draw
      .text(L.status.x, L.status.y, session.text(hud.statusKey), {
        size: L.status.size,
        color: statusColor,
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
    this.drawActions(g, session, hud.recordedAvailable);
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('rhythm')) session.ackHint(hint.id);
  }

  /** Draws the three-interval track: fills first, then labels/markers/Δ on top (§3.2). */
  private drawTrack(
    g: Phaser.GameObjects.Graphics,
    session: Session,
    model: RhythmTrackModel,
    toleranceMs: number,
    revealed: boolean,
    locked: boolean,
  ): void {
    const t = L.track;
    const barOffsetY = (t.bandHeight - t.barHeight) / 2;
    const rowTop = (index: number): number => t.y + t.rowOffsetY + index * t.rowStepY;

    model.rows.forEach((row) => {
      const rowY = rowTop(row.index);
      const barY = rowY + barOffsetY;
      const width = Math.min(row.valueMs ?? 0, t.capacityMs);
      if (revealed) {
        // Tolerance band: outline only, never a translucent fill (§3.2).
        g.lineStyle(t.originTick.width, LINE_FILL, 0.35);
        g.strokeRect(t.railX + row.targetMs - toleranceMs, rowY, toleranceMs * 2, t.bandHeight);
      }
      if (width > 0) {
        const fillColor = locked
          ? MUTED_FILL
          : row.verdict === 'hit'
            ? GOOD_FILL
            : row.verdict === 'miss'
              ? DANGER_FILL
              : null;
        if (revealed && fillColor !== null) {
          g.fillStyle(fillColor, 1);
          g.fillRect(t.railX, barY, width, t.barHeight);
        } else if (!revealed) {
          g.lineStyle(t.originTick.width, UNKNOWN_LINE_FILL, 1);
          g.strokeRect(t.railX, barY, width, t.barHeight);
        }
      }
      // Norm marks draw after the input fill so a hit never hides them (§3.2 order).
      if (model.originLit) {
        g.fillStyle(GOLD_LINE_FILL, 1);
        g.fillRect(t.originTick.x, rowY, t.originTick.width, t.originTick.height);
      }
      if (revealed) {
        g.fillStyle(GOLD_LINE_FILL, 1);
        g.fillRect(t.railX + row.targetMs, rowY, t.target.tickWidth, t.bandHeight);
      }
    });

    model.rows.forEach((row) => {
      const rowY = rowTop(row.index);
      const centerY = rowY + t.bandHeight / 2;
      this.draw
        .text(t.label.x, centerY, session.text('rhythm.track.interval', { n: row.index + 1 }), {
          size: t.label.size,
          color: MUTED,
          align: 'left',
          width: t.label.width,
        })
        .setOrigin(0, 0.5);
      if (!revealed) return;
      // Target caption sits above the row so it never meets the verdict marker.
      this.draw
        .text(t.railX + row.targetMs, rowY - t.target.offsetY, session.text('rhythm.track.target', { ms: row.targetMs }), {
          size: t.target.size,
          color: GOLD,
        })
        .setOrigin(0.5, 1);
      if (row.verdict === 'pending') return;
      const width = Math.min(row.valueMs ?? 0, t.capacityMs);
      const mark = row.verdict === 'hit' ? TRACK_HIT_MARK : TRACK_MISS_MARK;
      const markX = rhythmMarkerX(t.railX + width, t.delta.x, t.marker.reserve, t.marker.gap);
      this.draw
        .text(markX, centerY, row.clamped ? `${TRACK_OVERFLOW_MARK}${mark}` : mark, {
          size: t.delta.size,
          color: INK,
        })
        .setOrigin(0, 0.5);
      if (row.deltaMs !== null) {
        this.draw
          .text(t.delta.x, centerY, session.text('rhythm.track.delta', { ms: formatDelta(row.deltaMs) }), {
            size: t.delta.size,
            color: INK,
            align: 'left',
            width: t.delta.width,
          })
          .setOrigin(0, 0.5);
      }
    });

    // Empty track before the first reveal (Q3): the tolerance legend shows only after it.
    if (!revealed) return;
    this.draw
      .text(t.legend.x, t.legend.y, session.text('rhythm.track.legend', { tolerance: toleranceMs }), {
        size: t.legend.size,
        color: MUTED,
        align: 'left',
        width: t.legend.width,
      })
      .setOrigin(0, 0);
  }

  /** Three actions on one row (§3.3); `recorded` shows only with the dictaphone. */
  private drawActions(g: Phaser.GameObjects.Graphics, session: Session, recordedAvailable: boolean): void {
    const a = L.actions;
    a.slots.forEach((slot, index) => {
      if (slot.id === 'recorded' && !recordedAvailable) return;
      const centerX = a.firstX + index * a.stepX;
      const zoneX = centerX - a.zoneOffsetX;
      const zoneY = a.y - a.zoneOffsetY;
      const color = slot.id === 'tap' ? INK : slot.id === 'recorded' ? GOLD : MUTED;
      this.draw
        .text(centerX, a.y, session.text(slot.label), {
          size: a.size,
          color,
          align: 'center',
          width: a.width,
        })
        .setOrigin(0.5, 0);
      paintHoverChrome(g, zoneX, zoneY, a.zoneWidth, a.zoneHeight, this.hover.index === index);
      this.draw.zone(
        zoneX,
        zoneY,
        a.zoneWidth,
        a.zoneHeight,
        () => {
          if (slot.id === 'tap') this.tap(session);
          else if (slot.id === 'recorded') session.playRecordedRhythm();
          else session.cancelRhythm();
        },
        this.hover.bind(index, () => this.redraw(session)),
      );
    });
  }
}
