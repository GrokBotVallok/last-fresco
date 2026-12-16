import Phaser from 'phaser';
import type { ContentDB } from '../core/ContentLoader';
import type { Session } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { BACKDROP, GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { mapModel, type MapPlan } from '../ui/views';
import { DrawList, isCancel, panel, toastOverlay } from '../ui/widgets';

export class MapScene extends Phaser.Scene {
  private draw = new DrawList(this);

  constructor() {
    super('Map');
  }

  create(): void {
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
      this.draw.clear();
    });
    this.redraw(session);
  }

  private planOf(session: Session): MapPlan | undefined {
    return (session.content as ContentDB & { plan?: MapPlan }).plan;
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 0.72);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 12, 10, SCREEN_W - 24, SCREEN_H - 20, 0x1c232b, 0.98);
    const title = this.draw.text(SCREEN_W / 2, 16, session.text('map.title'), { size: 14, color: GOLD });
    title.setOrigin(0.5, 0);
    const content = session.content as ContentDB & { plan?: MapPlan };
    const model = mapModel(session.state, { ...content, plan: this.planOf(session) }, session.i18n);
    const area = { x: 24, y: 34, w: SCREEN_W - 48, h: 186 };
    const scale = Math.min(area.w / model.width, area.h / model.height);
    const ox = area.x + (area.w - model.width * scale) / 2;
    const oy = area.y + (area.h - model.height * scale) / 2;
    const px = (v: number) => ox + v * scale;
    const py = (v: number) => oy + v * scale;
    const rect = (x: number, y: number, w: number, h: number) => ({
      x: px(x),
      y: py(y),
      w: w * scale,
      h: h * scale,
    });

    // Links between rooms.
    g.lineStyle(1, 0x9aa394, 0.8);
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
        g.lineStyle(1, 0x56605c, 0.9);
        g.strokeRect(r.x, r.y, r.w, r.h);
        const q = this.draw.text(r.x + r.w / 2, r.y + r.h / 2, session.text('map.unknown'), {
          size: 10,
          color: MUTED,
        });
        q.setOrigin(0.5, 0.5);
        continue;
      }
      g.fillStyle(0x2a3540, 0.9);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(room.current ? 2 : 1, room.current ? 0xd9b36a : 0xcfcbb8, 1);
      g.strokeRect(r.x, r.y, r.w, r.h);
      const label = this.draw.text(r.x + r.w / 2, r.y + r.h / 2 - 5, room.label, {
        size: 8,
        color: room.current ? GOLD : INK,
        align: 'center',
        width: Math.max(40, r.w - 4),
      });
      label.setOrigin(0.5, 0.5);
      room.markers.forEach((marker, index) => {
        const mx = r.x + 8 + index * 11;
        const my = r.y + r.h - 8;
        g.fillStyle(marker.active ? 0xd9b36a : 0xcfcbb8, 1);
        if (marker.active) g.fillCircle(mx, my, 3);
        else g.strokeCircle(mx, my, 3);
        const mark = this.draw.text(mx, my, marker.label, { size: 8, color: marker.active ? BACKDROP : INK });
        mark.setOrigin(0.5, 0.5);
      });
    }

    for (const fog of model.fog) {
      const r = rect(fog.x, fog.y, fog.w, fog.h);
      g.fillStyle(0x0e1116, 0.55);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(1, 0x56605c, 0.8);
      g.strokeRect(r.x, r.y, r.w, r.h);
      this.draw.text(r.x + r.w / 2, r.y + 6, fog.label, { size: 8, color: MUTED, align: 'center', width: r.w });
      const q = this.draw.text(r.x + r.w / 2, r.y + r.h / 2, session.text('map.unknown'), { size: 10, color: MUTED });
      q.setOrigin(0.5, 0.5);
    }

    const legend = this.draw.text(24, SCREEN_H - 36, session.text('map.legend'), {
      size: 8,
      color: MUTED,
      width: SCREEN_W - 48,
    });
    legend.setOrigin(0, 0);
    const close = this.draw.text(SCREEN_W - 24, SCREEN_H - 36, session.text('map.close'), { size: 8, color: GOLD });
    close.setOrigin(1, 0);
    this.draw.zone(SCREEN_W - 130, SCREEN_H - 40, 118, 18, () => session.closeScreen());
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
