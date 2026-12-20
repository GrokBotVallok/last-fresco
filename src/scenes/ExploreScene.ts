import Phaser from 'phaser';
import { HERO_FRAME_H, HERO_FRAME_W } from '../bootConfig';
import { HERO_SHEET_COLUMNS } from '../core/constants';
import { bloodDecalTextureKey, corpseTextureKey, DEATH_ANIMATION } from '../core/deathConfig';
import { DIR_FRAME } from '../core/dir';
import type { RoomRuntime } from '../core/roomRuntime';
import type { DeathRecord } from '../core/schemas';
import { activeGroup, heroById } from '../core/state';
import {
  BLOOD_DECAL_SIZE,
  CAMERA_DEADZONE,
  CAMERA_LERP,
  CORPSE_H,
  CORPSE_W,
  EXPLORE_DEPTH,
  FLOOR_ITEM_SIZE,
  FX_OVERLAY,
  HERO_NAME_FONT_SIZE,
  INACTIVE_GROUP_ALPHA,
  MARKER_ITEM,
  MARKER_SIZE,
  ROOM_FADE_COLOR,
  ROOM_FADE_MS,
  bloodDecalPosition,
  cameraBounds,
  corpsePosition,
  floorItemPosition,
  groupFocusPoint,
  heroNamePosition,
  heroPosition,
  markerRect,
  markerTextureKey,
} from '../exploreLayout';
import { deathAnimationFrames, deathKey, deathsInRoom, deathSlotIndex } from '../systems/DeathSystem';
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
  /** In-flight 5–6 frame death animations keyed by `deathKey`. */
  private deathAnims = new Map<string, { record: DeathRecord; frame: number }>();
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
    this.deathAnims.clear();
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
    const offDeath = session.bus.on('death', (record) => this.startDeathAnimation(record));
    const shutdown = () => {
      offState();
      offRoom();
      offFx();
      offDeath();
      this.events.off('resume', this.onResume);
      this.map?.destroy();
      this.map = null;
      this.roomId = '';
      this.cameraStarted = false;
      this.deathAnims.clear();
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
      this.deathAnims.clear();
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
    this.drawDeaths(session);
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
          (def?.spriteRow ?? 0) * HERO_SHEET_COLUMNS + DIR_FRAME[group.dir],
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

  /** Starts the 5–6 frame death animation on the room tile where the hero fell. */
  private startDeathAnimation(record: DeathRecord): void {
    if (record.roomId !== this.roomId) return;
    const key = deathKey(record);
    this.deathAnims.set(key, { record, frame: 0 });
    this.redrawActors();
    this.scheduleDeathFrame(key, 0);
  }

  private scheduleDeathFrame(key: string, frame: number): void {
    this.time.delayedCall(DEATH_ANIMATION.frameMs, () => {
      const current = this.deathAnims.get(key);
      if (!current || current.frame !== frame) return;
      if (frame + 1 >= DEATH_ANIMATION.frames) this.deathAnims.delete(key);
      else current.frame = frame + 1;
      this.redrawActors();
      if (this.deathAnims.has(key)) this.scheduleDeathFrame(key, frame + 1);
    });
  }

  /** Blood decals and corpses of fallen heroes in the current room (#32). */
  private drawDeaths(session: ReturnType<typeof sessionOf>): void {
    const deaths = deathsInRoom(session.state, this.roomId);
    for (const death of deaths) {
      const slot = deathSlotIndex(deaths, death);
      const decalPos = bloodDecalPosition(death.x, death.y);
      const decal = this.draw.image(decalPos.x, decalPos.y, bloodDecalTextureKey(death.decal));
      decal.setOrigin(0.5, 1);
      decal.setDisplaySize(BLOOD_DECAL_SIZE, BLOOD_DECAL_SIZE);
      decal.setDepth(death.y * EXPLORE_DEPTH.tileStep + EXPLORE_DEPTH.decalOffset);

      const pos = corpsePosition(death.x, death.y, slot);
      const depth = death.y * EXPLORE_DEPTH.tileStep + EXPLORE_DEPTH.corpseOffset + slot;
      const anim = this.deathAnims.get(deathKey(death));
      if (anim) {
        const def = session.content.heroes.find((entry) => entry.id === death.heroId);
        const spriteFrame = (def?.spriteRow ?? 0) * HERO_SHEET_COLUMNS + DIR_FRAME[death.dir];
        const frame = deathAnimationFrames(death.heroId, spriteFrame)[anim.frame];
        if (!frame) continue;
        const sprite = this.draw.image(pos.x, pos.y, frame.texture, frame.frame);
        sprite.setOrigin(0.5, 1);
        const corpse = frame.kind === 'corpse';
        sprite.setDisplaySize(corpse ? CORPSE_W : HERO_FRAME_W, corpse ? CORPSE_H : HERO_FRAME_H);
        sprite.setAlpha(frame.alpha);
        sprite.setAngle(frame.angleDeg);
        sprite.setDepth(depth);
        continue;
      }
      const corpse = this.draw.image(pos.x, pos.y, corpseTextureKey(death.heroId));
      corpse.setOrigin(0.5, 1);
      corpse.setDisplaySize(CORPSE_W, CORPSE_H);
      corpse.setDepth(depth);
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
