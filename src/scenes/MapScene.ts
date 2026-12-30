import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { MAP_LAYOUT as L } from '../ui/modalLayout';
import { audioOf, sessionOf } from '../ui/registry';
import {
  BACKDROP,
  GOLD,
  GOLD_LINE_FILL,
  HINT_FILL,
  INK,
  LINE_FILL,
  MUTED,
  ROOM_LINE_FILL,
  SCREEN_H,
  SCREEN_W,
  SELECTED_FILL,
  STRIP_FILL,
  UNKNOWN_LINE_FILL,
} from '../ui/theme';
import {
  LIE_DASH,
  LIE_LINE_FILL,
  TRUTH_LINE_FILL,
  lieOffset,
  mapModel,
  type MapRoomVerdict,
  visitedRoomIds,
} from '../ui/views';
import { HoverCursor, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, panel, toastOverlay } from '../ui/widgets';

/** Room box in screen space, with its display verdict (DESIGN.md §2.3). */
interface RoomBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  verdict: MapRoomVerdict;
}

/**
 * Phaser Graphics has no dash primitive, so a false link is drawn as a run of short
 * segments (pattern from `LIE_DASH`); the gap carries the shape, not only the colour.
 */
function dashes(
  g: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length <= 0) return;
  const ux = dx / length;
  const uy = dy / length;
  const step = LIE_DASH.dash + LIE_DASH.gap;
  for (let start = 0; start < length; start += step) {
    const end = Math.min(start + LIE_DASH.dash, length);
    g.lineBetween(x1 + ux * start, y1 + uy * start, x1 + ux * end, y1 + uy * end);
  }
}

export class MapScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private hover = new HoverCursor();
  /** Rooms already shown as lies; kept in the scene so the truth highlight fires once (§2.3). */
  private readonly lieSeen = new Set<string>();
  private readonly revealShown = new Set<string>();

  constructor() {
    super('Map');
  }

  create(): void {
    this.hover.reset();
    this.cameras.main.setBackgroundColor(BACKDROP);
    const session = sessionOf(this);
    const handler = (code: string) => {
      if (isCancel(code) || code === 'KeyM') {
        audioOf(this).play('sfx_ui_deny');
        session.closeScreen();
      }
    };
    const offRefresh = session.bus.on('ui:refresh', () => {
      if (this.scene.isActive()) this.redraw(session);
    });
    session.menuKey = handler;
    this.events.once('shutdown', () => {
      offRefresh();
      if (session.menuKey === handler) session.menuKey = null;
      this.hover.reset();
      this.draw.clear();
    });
    this.redraw(session);
  }

  /** Rooms whose lie was just corrected: seen as a lie before, visited now, not shown yet. */
  private revealedRooms(session: Session): Set<string> {
    const revealed = new Set<string>();
    for (const roomId of visitedRoomIds(session.state)) {
      if (this.lieSeen.has(roomId) && !this.revealShown.has(roomId)) {
        revealed.add(roomId);
        this.revealShown.add(roomId);
      }
    }
    return revealed;
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    const title = this.draw.text(L.title.x, L.title.y, session.text('map.title'), {
      size: L.title.size,
      color: GOLD,
    });
    title.setOrigin(0.5, 0);
    const model = mapModel(session.state, session.content, session.i18n, this.revealedRooms(session));
    for (const room of model.rooms) {
      if (room.verdict === 'lie') this.lieSeen.add(room.id);
    }
    const area = L.area;
    const scale = Math.min(area.width / model.width, area.height / model.height);
    const ox = area.x + (area.width - model.width * scale) / 2;
    const oy = area.y + (area.height - model.height * scale) / 2;
    const px = (v: number) => ox + v * scale;
    const py = (v: number) => oy + v * scale;

    // Room boxes: an unvisited room is drawn at false coordinates (§2.3).
    const boxes = new Map<string, RoomBox>();
    for (const room of model.rooms) {
      let x = px(room.x);
      let y = py(room.y);
      if (room.verdict === 'lie') {
        const offset = lieOffset(room.id);
        x += offset.nx * L.lie.maxShiftX;
        y += offset.ny * L.lie.maxShiftY;
      }
      const w = room.w * scale;
      const h = room.h * scale;
      boxes.set(room.id, { x, y, w, h, cx: x + w / 2, cy: y + h / 2, verdict: room.verdict });
    }

    // Links: false (dashed) while a room is a lie, gold-highlighted once when revealed.
    const drawn = new Set<string>();
    for (const room of model.rooms) {
      const from = boxes.get(room.id);
      if (!from) continue;
      for (const linkId of room.links) {
        if (linkId === room.id) continue;
        const to = boxes.get(linkId);
        if (!to) continue;
        const key = room.id < linkId ? `${room.id}|${linkId}` : `${linkId}|${room.id}`;
        if (drawn.has(key)) continue;
        drawn.add(key);
        if (from.verdict === 'lie' || to.verdict === 'lie') {
          g.lineStyle(L.lie.lineWidth, LIE_LINE_FILL, L.lie.alpha);
          dashes(g, from.cx, from.cy, to.cx, to.cy);
          continue;
        }
        if (from.verdict === 'revealed' || to.verdict === 'revealed') {
          g.lineStyle(L.truth.lineWidth, TRUTH_LINE_FILL, L.truth.alpha);
        } else {
          g.lineStyle(L.links.width, LINE_FILL, L.links.alpha);
        }
        g.lineBetween(from.cx, from.cy, to.cx, to.cy);
      }
    }

    for (const room of model.rooms) {
      const r = boxes.get(room.id);
      if (!r) continue;
      if (room.verdict === 'lie') {
        g.lineStyle(L.lie.lineWidth, LIE_LINE_FILL, L.room.unknownBorderAlpha);
        g.strokeRect(r.x, r.y, r.w, r.h);
        const q = this.draw.text(r.cx, r.cy, session.text('map.unknown'), {
          size: L.lie.glyphSize,
          color: MUTED,
        });
        q.setOrigin(0.5, 0.5);
        continue;
      }
      g.fillStyle(SELECTED_FILL, L.room.fillAlpha);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(
        room.current ? L.room.currentBorderWidth : L.room.borderWidth,
        room.current ? GOLD_LINE_FILL : ROOM_LINE_FILL,
        1,
      );
      g.strokeRect(r.x, r.y, r.w, r.h);
      const label = this.draw.text(
        r.cx,
        r.cy - L.room.labelOffsetY,
        room.label,
        {
          size: model.rooms.length > L.room.denseRoomCount ? L.room.labelSizeDense : L.room.labelSize,
          color: room.current ? GOLD : INK,
          align: 'center',
          width: Math.max(L.room.labelMinWidth, r.w - L.room.labelPadX),
        },
      );
      label.setOrigin(0.5, 0.5);
      const marker = L.marker;
      room.markers.forEach((entry, index) => {
        const mx = r.x + marker.startX + index * marker.stepX;
        const my = r.y + r.h - marker.bottomInset;
        g.fillStyle(entry.active ? GOLD_LINE_FILL : ROOM_LINE_FILL, 1);
        if (entry.active) g.fillCircle(mx, my, marker.radius);
        else g.strokeCircle(mx, my, marker.radius);
        const mark = this.draw.text(mx, my, entry.label, {
          size: marker.labelSize,
          color: entry.active ? BACKDROP : INK,
        });
        mark.setOrigin(0.5, 0.5);
      });
    }

    for (const fog of model.fog) {
      const r = {
        x: px(fog.x),
        y: py(fog.y),
        w: fog.w * scale,
        h: fog.h * scale,
      };
      g.fillStyle(STRIP_FILL, L.fog.alpha);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(L.fog.borderWidth, UNKNOWN_LINE_FILL, L.fog.borderAlpha);
      g.strokeRect(r.x, r.y, r.w, r.h);
      this.draw.text(r.x + r.w / 2, r.y + L.fog.labelOffsetY, fog.label, {
        size: L.fog.labelSize,
        color: MUTED,
        align: 'center',
        width: r.w,
      });
      const q = this.draw.text(r.x + r.w / 2, r.y + r.h / 2, session.text('map.unknown'), {
        size: L.fog.unknownSize,
        color: MUTED,
      });
      q.setOrigin(0.5, 0.5);
    }

    const legend = this.draw.text(L.legend.x, L.legend.y, session.text('map.legend'), {
      size: L.legend.size,
      color: MUTED,
      width: L.legend.width,
    });
    legend.setOrigin(0, 0);
    const close = this.draw.text(SCREEN_W - L.close.right, L.close.y, session.text('map.close'), {
      size: L.close.size,
      color: GOLD,
    });
    close.setOrigin(1, 0);
    paintHoverChrome(g, L.closeZone.x, L.closeZone.y, L.closeZone.width, L.closeZone.height, this.hover.index === 0);
    this.draw.zone(
      L.closeZone.x,
      L.closeZone.y,
      L.closeZone.width,
      L.closeZone.height,
      () => session.closeScreen(),
      this.hover.bind(0, () => this.redraw(session)),
    );
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
