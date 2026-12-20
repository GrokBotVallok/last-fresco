import Phaser from 'phaser';
import { DIR_FRAME } from '../core/dir';
import type { RoomRuntime } from '../core/roomRuntime';
import { activeGroup, heroById } from '../core/state';
import {
  CAMERA_DEADZONE,
  CAMERA_LERP,
  EXPLORE_DEPTH,
  FLOOR_ITEM_SIZE,
  FX_OVERLAY,
  HERO_NAME_FONT_SIZE,
  INACTIVE_GROUP_ALPHA,
  MARKER_ITEM,
  MARKER_SIZE,
  ROOM_FADE_COLOR,
  ROOM_FADE_MS,
  cameraBounds,
  floorItemPosition,
  groupFocusPoint,
  heroNamePosition,
  heroPosition,
  markerRect,
  markerTextureKey,
} from '../exploreLayout';
import { sessionOf } from '../ui/registry';
import { fxPlan, transitionMs } from '../ui/settings';
import { BACKDROP, GOLD, MUTED } from '../ui/theme';
import { DrawList } from '../ui/widgets';
import { takeShot } from './shot';
import { loadWorldTilemap } from './worldTilemap';

export class ExploreScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private map: Phaser.Tilemaps.Tilemap | null = null;
  private roomId = '';
  /** Stable point the camera follows; only x/y change, so actor redraws never drop the follow. */
  private focus = { x: 0, y: 0 };
  private cameraStarted = false;
  private onResume = (): void => {
    this.redrawActors();
  };

  constructor() {
    super('Explore');
  }

  create(): void {
    // The tilemap is destroyed on shutdown, but roomId would skip rebuilding the same room.
    this.roomId = '';
    this.cameraStarted = false;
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
      this.cameraStarted = false;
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
    const session = sessionOf(this);
    let roomChanged = false;
    if (this.roomId !== roomId) {
      roomChanged = true;
      this.map?.destroy();
      this.map = null;
      this.roomId = roomId;
      const runtime = session.content.runtime.find((room) => room.id === roomId);
      this.map = loadWorldTilemap(this, roomId, runtime);
      this.applyCamera(runtime);
      this.cameras.main.fadeIn(
        transitionMs(ROOM_FADE_MS, session.settings),
        ROOM_FADE_COLOR.r,
        ROOM_FADE_COLOR.g,
        ROOM_FADE_COLOR.b,
      );
    }
    this.redrawActors(roomChanged);
  }

  private applyCamera(runtime?: { width: number; height: number }): void {
    const camera = this.cameras.main;
    const bounds = cameraBounds(runtime);
    camera.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    if (this.cameraStarted) return;
    camera.setDeadzone(CAMERA_DEADZONE, CAMERA_DEADZONE);
    // startFollow also sets roundPixels=true and lerp(CAMERA_LERP, CAMERA_LERP).
    camera.startFollow(this.focus, true, CAMERA_LERP, CAMERA_LERP);
    this.cameraStarted = true;
  }

  private updateCameraFocus(snap: boolean): void {
    const session = sessionOf(this);
    const group = activeGroup(session.state);
    if (!group) return;
    const point = groupFocusPoint(group.x, group.y);
    this.focus.x = point.x;
    this.focus.y = point.y;
    if (snap) this.cameras.main.centerOn(point.x, point.y);
  }

  private playFx(spec: { kind: 'flash' | 'fade'; durationMs?: number }): void {
    const session = sessionOf(this);
    const plan = fxPlan(spec.kind, spec.durationMs, session.settings);
    const overlay = this.add.rectangle(
      FX_OVERLAY.x,
      FX_OVERLAY.y,
      FX_OVERLAY.width,
      FX_OVERLAY.height,
      plan.color,
      plan.alpha,
    );
    overlay.setDepth(FX_OVERLAY.depth);
    this.time.delayedCall(plan.durationMs, () => overlay.destroy());
  }

  private redrawActors(snapCamera = false): void {
    this.draw.clear();
    this.updateCameraFocus(snapCamera);
    const session = sessionOf(this);
    const runtime = session.content.runtime.find((room) => room.id === this.roomId);
    if (!runtime) return;
    this.drawMarks(runtime);
    const here = session.state.floorItems[this.roomId] ?? [];
    here.forEach((item, index) => {
      const def = session.content.items.find((entry) => entry.id === item.itemId);
      const mark = markerRect(item.x, item.y);
      const itemMarker = this.draw.image(mark.x, mark.y, MARKER_ITEM);
      itemMarker.setOrigin(0, 0);
      itemMarker.setDisplaySize(MARKER_SIZE, MARKER_SIZE);
      itemMarker.setDepth(EXPLORE_DEPTH.markers);
      const pos = floorItemPosition(item.x, item.y, index);
      const icon = this.draw.image(pos.x, pos.y, 'icons', def?.icon ?? 0);
      icon.setDisplaySize(FLOOR_ITEM_SIZE, FLOOR_ITEM_SIZE);
      icon.setDepth(item.y * EXPLORE_DEPTH.tileStep + EXPLORE_DEPTH.floorItemOffset);
    });
    const groups = session.state.groups.filter((group) => group.roomId === this.roomId);
    for (const group of groups) {
      const active = group.id === session.state.activeGroupId;
      const living = group.members.filter((id) => heroById(session.state, id).alive);
      living.forEach((id, index) => {
        const def = session.content.heroes.find((entry) => entry.id === id);
        const pos = heroPosition(group.x, group.y, index, active);
        const sprite = this.draw.image(
          pos.x,
          pos.y,
          'heroes',
          (def?.spriteRow ?? 0) * 4 + DIR_FRAME[group.dir],
        );
        sprite.setOrigin(0.5, 1);
        sprite.setDepth(
          group.y * EXPLORE_DEPTH.tileStep +
            EXPLORE_DEPTH.heroOffset +
            index +
            (active ? EXPLORE_DEPTH.activeGroupBonus : 0),
        );
        if (!active) sprite.setAlpha(INACTIVE_GROUP_ALPHA);
        if (index === 0) {
          const namePos = heroNamePosition(pos.x, pos.y);
          const name = this.draw.text(namePos.x, namePos.y, session.heroName(id).split(' ')[0] ?? '', {
            size: HERO_NAME_FONT_SIZE,
            color: active ? GOLD : MUTED,
          });
          name.setOrigin(0.5, 1);
          name.setDepth(EXPLORE_DEPTH.heroName);
        }
      });
    }
  }

  private drawMarks(runtime: RoomRuntime): void {
    const session = sessionOf(this);
    const flags = session.state.flags;
    const room = session.content.rooms.find((entry) => entry.id === this.roomId);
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
      const rect = markerRect(x, y);
      const marker = this.draw.image(rect.x, rect.y, markerTextureKey(obj.type));
      marker.setOrigin(0, 0);
      marker.setDisplaySize(MARKER_SIZE, MARKER_SIZE);
      marker.setDepth(EXPLORE_DEPTH.markers);
    }
  }
}
