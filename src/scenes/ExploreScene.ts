import Phaser from 'phaser';
import { MAP_OX, MAP_OY, TILE } from '../core/constants';
import { DIR_FRAME } from '../core/dirs';
import type { RoomRuntime } from '../core/roomRuntime';
import { activeGroup, heroById } from '../core/state';
import { sessionOf } from '../ui/registry';
import { DrawList } from '../ui/widgets';
import { GOLD, MUTED } from '../ui/theme';
import { takeShot } from './shot';

export class ExploreScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private map: Phaser.Tilemaps.Tilemap | null = null;
  private roomId = '';

  constructor() {
    super('Explore');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#100c0a');
    if (!this.scene.isActive('UI')) this.scene.launch('UI');
    this.scene.bringToTop('UI');
    const session = sessionOf(this);
    const offState = session.bus.on('state:changed', () => this.redrawActors());
    const offRoom = session.bus.on('explore:room', ({ roomId }) => this.showRoom(roomId));
    const shutdown = () => {
      offState();
      offRoom();
      this.map?.destroy();
      this.map = null;
      this.draw.clear();
    };
    this.events.once('shutdown', shutdown);
    this.events.once('destroy', shutdown);
    this.events.on('resume', () => this.redrawActors());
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
          map.createLayer('ground', tiles, MAP_OX, MAP_OY);
          map.createLayer('walls', tiles, MAP_OX, MAP_OY);
          this.map = map;
        }
      }
    }
    this.redrawActors();
  }

  private redrawActors(): void {
    this.draw.clear();
    const session = sessionOf(this);
    const runtime = session.content.runtime.find((room) => room.id === this.roomId);
    if (!runtime) return;
    this.drawMarks(session.state.flags, runtime);
    const here = session.state.floorItems.filter((item) => item.roomId === this.roomId);
    here.forEach((item, index) => {
      const def = session.content.items.find((entry) => entry.id === item.itemId);
      const icon = this.draw.image(
        MAP_OX + item.x * TILE + 8 + (index % 3) * 5,
        MAP_OY + item.y * TILE + 10,
        'icons',
        def?.icon ?? 0,
      );
      icon.setDepth(item.y * 10 + 2);
    });
    const glass = runtime.objects.find((obj) => obj.name === 'glass');
    if (glass && session.state.flags.hall_glass_cleared !== true) {
      const sprite = this.draw.image(MAP_OX + glass.x * TILE + 8, MAP_OY + glass.y * TILE + 12, 'glass');
      sprite.setDepth(glass.y * 10 + 1);
    }
    const groups = session.state.groups.filter((group) => group.roomId === this.roomId);
    for (const group of groups) {
      const active = group.id === session.state.activeGroupId;
      group.members.forEach((id, index) => {
        const hero = heroById(session.state, id);
        const def = session.content.heroes.find((entry) => entry.id === id);
        const ox = [0, 8, -8][index] ?? 0;
        const oy = [0, 2, 3][index] ?? 0;
        const x = MAP_OX + group.x * TILE + 8 + ox + (active ? 0 : 3);
        const y = MAP_OY + group.y * TILE + 16 + oy;
        const sprite = this.draw.image(x, y, 'heroes', (def?.spriteRow ?? 0) * 4 + DIR_FRAME[group.dir]);
        sprite.setOrigin(0.5, 1);
        sprite.setDepth(group.y * 10 + 5 + index + (active ? 3 : 0));
        if (!active) sprite.setAlpha(0.8);
        if (index === 0) {
          const name = this.draw.text(x, y - 26, session.heroName(hero.id).split(' ')[0] ?? '', {
            size: 10,
            color: active ? GOLD : MUTED,
          });
          name.setOrigin(0.5, 1);
          name.setDepth(400);
        }
      });
    }
  }

  private drawMarks(flags: Record<string, boolean>, runtime: RoomRuntime): void {
    const g = this.draw.gfx();
    g.setDepth(1);
    for (const obj of runtime.objects) {
      if (obj.type === 'spawn') continue;
      if (obj.untilFlag && flags[obj.untilFlag] === true) continue;
      const blocked = runtime.blocked[obj.y]?.[obj.x] === true;
      const x = obj.x;
      const y = blocked ? Math.min(runtime.height - 1, obj.y + 1) : obj.y;
      g.fillStyle(0xe2b14a, 0.9);
      g.fillRect(MAP_OX + x * TILE + 6, MAP_OY + y * TILE + 12, 4, 3);
    }
  }
}
