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
import { mapModel } from '../ui/views';
import { HoverCursor, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, panel, toastOverlay } from '../ui/widgets';

export class MapScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private hover = new HoverCursor();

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
    const model = mapModel(session.state, session.content, session.i18n);
    const area = L.area;
    const scale = Math.min(area.width / model.width, area.height / model.height);
    const ox = area.x + (area.width - model.width * scale) / 2;
    const oy = area.y + (area.height - model.height * scale) / 2;
    const px = (v: number) => ox + v * scale;
    const py = (v: number) => oy + v * scale;
    const rect = (x: number, y: number, w: number, h: number) => ({
      x: px(x),
      y: py(y),
      w: w * scale,
      h: h * scale,
    });

    // Links between rooms.
    g.lineStyle(L.links.width, LINE_FILL, L.links.alpha);
    const byId = new Map(model.rooms.map((room) => [room.id, room]));
    for (const room of model.rooms) {
      for (const linkId of room.links) {
        if (room.id >= linkId) continue;
        const target = byId.get(linkId);
        if (!target) continue;
        g.lineBetween(
          px(room.x + room.w / 2),
          py(room.y + room.h / 2),
          px(target.x + target.w / 2),
          py(target.y + target.h / 2),
        );
      }
    }

    for (const room of model.rooms) {
      const r = rect(room.x, room.y, room.w, room.h);
      if (!room.visited) {
        g.lineStyle(L.room.borderWidth, UNKNOWN_LINE_FILL, L.room.unknownBorderAlpha);
        g.strokeRect(r.x, r.y, r.w, r.h);
        const q = this.draw.text(r.x + r.w / 2, r.y + r.h / 2, session.text('map.unknown'), {
          size: L.room.unknownSize,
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
        r.x + r.w / 2,
        r.y + r.h / 2 - L.room.labelOffsetY,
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
      const r = rect(fog.x, fog.y, fog.w, fog.h);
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
