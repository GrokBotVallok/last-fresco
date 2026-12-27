import Phaser from 'phaser';
import { HERO_FRAME_H, HERO_FRAME_W } from '../bootConfig';
import { WORLD_TILE } from '../core/constants';
import { CAMERA_ZOOM_BASE, CAMERA_ZOOM_LERP, CAMERA_ZOOM_STEP } from '../core/constants';
import { bloodDecalTextureKey, corpseTextureKey, DEATH_ANIMATION } from '../core/deathConfig';
import { DIR_FRAME } from '../core/dir';
import {
  HERO_WALK_STOP_MS,
  heroIdleFrame,
  heroSheetFrame,
  heroWalkBeatIndex,
  heroWalkPoseAt,
} from '../core/heroWalkConfig';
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
  REPAINT_BANNER,
  ROOM_FADE_COLOR,
  ROOM_FADE_MS,
  bloodDecalPosition,
  cameraBounds,
  cameraVerticalOffset,
  corpsePosition,
  floorItemPosition,
  groupFocusPoint,
  heroNamePosition,
  heroPosition,
  markerRect,
  markerTextureKey,
  nextCameraZoom,
} from '../exploreLayout';
import { deathAnimationFrames, deathKey, deathsInRoom, deathSlotIndex } from '../systems/DeathSystem';
import { sessionOf } from '../ui/registry';
import { repaintFill, repaintVisual } from '../ui/repaintVisual';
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
  /** Zoom applied to the main camera; presentation state, never stored in GameState. */
  private zoom = CAMERA_ZOOM_BASE;
  /** Zoom the wheel steers towards; `update()` eases `zoom` to it. */
  private targetZoom = CAMERA_ZOOM_BASE;
  /** True while the `wheel` listener is attached to `this.input`. */
  private wheelBound = false;
  /** Last observed active-group tile; used to detect a successful step (#82). */
  private walkTile: { roomId: string; x: number; y: number } | null = null;
  /** True while the 4-beat walk cycle is running. */
  private walking = false;
  /** `performance.now()` of the current walk cycle start. */
  private walkStartedAt = 0;
  /** `performance.now()` of the last detected step. */
  private lastStepAt = 0;
  /** Last drawn walk pose, so `update()` redraws only when the beat changes. */
  private walkPose = 0;
  private onResume = (): void => {
    this.redrawActors();
  };
  private onWheel = (
    pointer: Phaser.Input.Pointer | undefined,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number,
    _deltaZ: number,
  ): void => {
    const native = pointer?.event as { preventDefault?: () => void } | undefined;
    native?.preventDefault?.();
    if (sessionOf(this).mode !== 'explore') return;
    this.targetZoom = nextCameraZoom(this.targetZoom, deltaY);
  };

  constructor() {
    super('Explore');
  }

  create(): void {
    // The tilemap is destroyed on shutdown, but roomId would skip rebuilding the same room.
    this.roomId = '';
    this.cameraStarted = false;
    this.zoom = CAMERA_ZOOM_BASE;
    this.targetZoom = CAMERA_ZOOM_BASE;
    this.unbindWheel();
    this.deathAnims.clear();
    this.resetWalk();
    this.map?.destroy();
    this.map = null;
    this.events.off('resume', this.onResume);
    this.cameras.main.setBackgroundColor(BACKDROP);
    if (!this.scene.isActive('UI')) this.scene.launch('UI');
    this.scene.bringToTop('UI');
    const session = sessionOf(this);
    this.bindWheel(session);
    const offState = session.bus.on('state:changed', () => this.redrawActors());
    const offRoom = session.bus.on('explore:room', ({ roomId }) => this.showRoom(roomId));
    const offFx = session.bus.on('fx', (spec) => this.playFx(spec));
    const offDeath = session.bus.on('death', (record) => this.startDeathAnimation(record));
    const shutdown = () => {
      offState();
      offRoom();
      offFx();
      offDeath();
      this.unbindWheel();
      this.events.off('resume', this.onResume);
      this.map?.destroy();
      this.map = null;
      this.roomId = '';
      this.cameraStarted = false;
      this.deathAnims.clear();
      this.resetWalk();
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

  /** Wheel zoom is active only while the session is in the explore mode (PLAN-NEXT §3.5). */
  private bindWheel(session: ReturnType<typeof sessionOf>): void {
    if (session.mode !== 'explore' || this.wheelBound) return;
    const input = this.input as Phaser.Input.InputPlugin | undefined;
    if (!input || typeof input.on !== 'function') return;
    input.on('wheel', this.onWheel);
    this.wheelBound = true;
  }

  private unbindWheel(): void {
    if (!this.wheelBound) return;
    const input = this.input as Phaser.Input.InputPlugin | undefined;
    if (input && typeof input.off === 'function') input.off('wheel', this.onWheel);
    this.wheelBound = false;
  }

  private applyZoom(camera: Phaser.Cameras.Scene2D.Camera, zoom: number): void {
    camera.setZoom(zoom);
    camera.setFollowOffset(0, cameraVerticalOffset(zoom, HERO_FRAME_H));
  }

  private applyCamera(runtime?: { width: number; height: number }): void {
    const camera = this.cameras.main;
    const bounds = cameraBounds(runtime);
    camera.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    this.applyZoom(camera, this.zoom);
    if (this.cameraStarted) return;
    camera.setDeadzone(CAMERA_DEADZONE, CAMERA_DEADZONE);
    // startFollow also sets roundPixels=true and lerp(CAMERA_LERP, CAMERA_LERP).
    camera.startFollow(this.focus, true, CAMERA_LERP, CAMERA_LERP);
    this.cameraStarted = true;
  }

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private resetWalk(): void {
    this.walkTile = null;
    this.walking = false;
    this.walkStartedAt = 0;
    this.lastStepAt = 0;
    this.walkPose = 0;
  }

  /** Advances the idle → stepA → idle → stepB cycle and returns to idle after a stop. */
  private tickWalk(): void {
    const now = this.nowMs();
    if (this.walking && now - this.lastStepAt >= HERO_WALK_STOP_MS) {
      this.walking = false;
      this.walkPose = 0;
      this.redrawActors();
      return;
    }
    if (!this.walking) return;
    const pose = heroWalkPoseAt(heroWalkBeatIndex(now - this.walkStartedAt), true);
    if (pose === this.walkPose) return;
    this.walkPose = pose;
    this.redrawActors();
  }

  private noteWalkStep(session: ReturnType<typeof sessionOf>): void {
    const group = activeGroup(session.state);
    if (!group) return;
    const prev = this.walkTile;
    this.walkTile = { roomId: group.roomId, x: group.x, y: group.y };
    if (!prev || prev.roomId !== group.roomId) {
      this.walking = false;
      this.walkPose = 0;
      return;
    }
    if (prev.x === group.x && prev.y === group.y) return;
    const now = this.nowMs();
    if (!this.walking) this.walkStartedAt = now;
    this.walking = true;
    this.lastStepAt = now;
    this.walkPose = heroWalkPoseAt(heroWalkBeatIndex(now - this.walkStartedAt), true);
  }

  /** Eases the applied zoom towards the wheel target and keeps the hero clear of the strips. */
  update(): void {
    this.tickWalk();
    if (this.zoom === this.targetZoom) return;
    const camera = this.cameras?.main;
    if (!camera) return;
    const session = sessionOf(this);
    const diff = this.targetZoom - this.zoom;
    if (session.settings.reduceAnimations || Math.abs(diff) <= CAMERA_ZOOM_STEP * CAMERA_ZOOM_LERP) {
      this.zoom = this.targetZoom;
    } else {
      this.zoom += diff * CAMERA_ZOOM_LERP;
    }
    this.applyZoom(camera, this.zoom);
  }

  private updateCameraFocus(snap: boolean): void {
    const session = sessionOf(this);
    const group = activeGroup(session.state);
    if (!group) return;
    const point = groupFocusPoint(group.x, group.y);
    this.focus.x = point.x;
    this.focus.y = point.y;
    if (snap) {
      const offset = cameraVerticalOffset(this.zoom, HERO_FRAME_H);
      this.cameras.main.centerOn(point.x, point.y - offset);
    }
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
    this.noteWalkStep(session);
    const runtime = session.content.runtime.find((room) => room.id === this.roomId);
    if (!runtime) return;
    this.drawMarks(runtime);
    this.drawRepaint(session);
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
        const pose = active && this.walking ? this.walkPose : 0;
        const sprite = this.draw.image(
          pos.x,
          pos.y,
          'heroes',
          heroSheetFrame(def?.spriteRow ?? 0, DIR_FRAME[group.dir], pose),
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

  /** Reads `state.repaint` and draws a deterministic wash; never writes GameState. */
  private drawRepaint(session: ReturnType<typeof sessionOf>): void {
    const visual = repaintVisual(session.state, this.roomId, session.settings);
    if (!visual.visible || !visual.labelKey) return;
    const wash = this.draw.gfx();
    wash.fillStyle(repaintFill(visual.washHex), visual.overlayAlpha);
    const runtime = session.content.runtime.find((room) => room.id === this.roomId);
    if (runtime) wash.fillRect(0, 0, runtime.width * WORLD_TILE, runtime.height * WORLD_TILE);
    wash.setDepth(EXPLORE_DEPTH.repaint);
    const banner = this.draw.text(REPAINT_BANNER.x, REPAINT_BANNER.y, session.text(visual.labelKey), {
      size: REPAINT_BANNER.size,
      color: GOLD,
    });
    banner.setScrollFactor(0);
    banner.setOrigin(0.5, 0);
    banner.setDepth(EXPLORE_DEPTH.heroName);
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
        const spriteFrame = heroIdleFrame(def?.spriteRow ?? 0, DIR_FRAME[death.dir]);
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
