import Phaser from 'phaser';
import { SCREEN_H, SCREEN_W, TILE } from '../core/constants';
import { DIR_FRAME } from '../core/dir';
import type { RoomRuntime } from '../core/roomRuntime';
import { activeGroup, heroById } from '../core/state';
import { sessionOf } from '../ui/registry';
import { fxPlan, transitionMs } from '../ui/settings';
import { BACKDROP, GOLD, MUTED } from '../ui/theme';
import { DrawList } from '../ui/widgets';
import { takeShot } from './shot';

export class ExploreScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private map: Phaser.Tilemaps.Tilemap | null = null;
  private roomId = '';
  private onResume = (): void => {
    this.redrawActors();
  };

  constructor() {
    super('Explore');
  }

  create(): void {
    // The tilemap is destroyed on shutdown, but roomId would skip rebuilding the same room.
    this.roomId = '';
    this.map?.destroy();
    this.map = null;
    this.events.off('resume', this.onResume);
    this.cameras.main.setBackgroundColor(BACKDROP);
    if (!this.scene.isActive('UI')) this.scene.launch('UI');
    this.scene.bringToTop('UI');
    const session = sessionOf(this);
    const offState = session.bus.on('state:changed', () => this.redrawActors());
    const offRoom = session.bus.on('explore:room', ({ roomId }) => this.showRoom(roomId));
    const offFx = session.bus.on('fx', (spec) => this.playFx(spec));
    const shutdown = () => {
      offState();
      offRoom();
      offFx();
      this.events.off('resume', this.onResume);
      this.map?.destroy();
      this.map = null;
      this.roomId = '';
      this.draw.clear();
    };
    this.events.once('shutdown', shutdown);
    this.events.once('destroy', shutdown);
    this.events.on('resume', this.onResume);
    const roomId = activeGroup(session.state)?.roomId ?? session.content.manifest.startRoom;
    this.showRoom(roomId);
    const shot = takeShot();
    this.time.delayedCall(0, () => void session.bootRoom());
    if (shot === 'battle' || shot === 'fresco') {
      this.time.delayedCall(90, () => {
        if (shot === 'battle') void session.debugBattle();
        else void session.previewFresco();
      });
    }
  }

  private showRoom(roomId: string): void {
    if (this.roomId !== roomId) {
      this.map?.destroy();
      this.map = null;
      this.roomId = roomId;
      if (this.cache.tilemap.exists(roomId)) {
        const map = this.make.tilemap({ key: roomId });
        const tiles = map.addTilesetImage('mansion', 'mansion');
        if (tiles) {
          map.createLayer('ground', tiles);
          map.createLayer('walls', tiles);
          this.map = map;
        }
      }
      this.cameras.main.fadeIn(transitionMs(250, sessionOf(this).settings), 14, 17, 22);
    }
    this.redrawActors();
  }

  private playFx(spec: { kind: 'flash' | 'fade'; durationMs?: number }): void {
    const session = sessionOf(this);
    const plan = fxPlan(spec.kind, spec.durationMs, session.settings);
    const overlay = this.add.rectangle(SCREEN_W / 2, SCREEN_H / 2, SCREEN_W, SCREEN_H, plan.color, plan.alpha);
    overlay.setDepth(900);
    this.time.delayedCall(plan.durationMs, () => overlay.destroy());
  }

  private redrawActors(): void {
    this.draw.clear();
    const session = sessionOf(this);
    const runtime = session.content.runtime.find((room) => room.id === this.roomId);
    if (!runtime) return;
    this.drawMarks(runtime);
    const here = session.state.floorItems[this.roomId] ?? [];
    here.forEach((item, index) => {
      const def = session.content.items.find((entry) => entry.id === item.itemId);
      const icon = this.draw.image(
        item.x * TILE + TILE / 2 + (index % 3) * 5,
        item.y * TILE + 10,
        'icons',
        def?.icon ?? 0,
      );
      icon.setDepth(item.y * 10 + 2);
    });
    const groups = session.state.groups.filter((group) => group.roomId === this.roomId);
    for (const group of groups) {
      const active = group.id === session.state.activeGroupId;
      const living = group.members.filter((id) => heroById(session.state, id).alive);
      living.forEach((id, index) => {
        const def = session.content.heroes.find((entry) => entry.id === id);
        const ox = [0, 8, -8][index] ?? 0;
        const oy = [0, 2, 3][index] ?? 0;
        const x = group.x * TILE + TILE / 2 + ox + (active ? 0 : 3);
        const y = group.y * TILE + TILE + oy;
        const sprite = this.draw.image(
          x,
          y,
          'heroes',
          (def?.spriteRow ?? 0) * 4 + DIR_FRAME[group.dir],
        );
        sprite.setOrigin(0.5, 1);
        sprite.setDepth(group.y * 10 + 5 + index + (active ? 3 : 0));
        if (!active) sprite.setAlpha(0.8);
        if (index === 0) {
          const name = this.draw.text(x, y - 26, session.heroName(id).split(' ')[0] ?? '', {
            size: 10,
            color: active ? GOLD : MUTED,
          });
          name.setOrigin(0.5, 1);
          name.setDepth(400);
        }
      });
    }
  }

  private drawMarks(runtime: RoomRuntime): void {
    const session = sessionOf(this);
    const flags = session.state.flags;
    const room = session.content.rooms.find((entry) => entry.id === this.roomId);
    const g = this.draw.gfx();
    g.setDepth(1);
    for (const obj of runtime.objects) {
      if (obj.type === 'spawn') continue;
      if (obj.untilFlag && flags[obj.untilFlag] !== true) continue;
      const listed =
        room?.exits.some((exit) => exit.object === obj.name) ||
        room?.interactables.some((entry) => entry.object === obj.name);
      if (!listed && obj.trigger !== 'step') continue;
      const blocked = runtime.blocked[obj.y]?.[obj.x] === true;
      const x = obj.x;
      const y = blocked ? Math.min(runtime.height - 1, obj.y + 1) : obj.y;
      g.fillStyle(0xe2b14a, 0.9);
      g.fillRect(x * TILE + 6, y * TILE + 12, 4, 4);
    }
  }
}
