import { describe, expect, it } from 'vitest';
import {
  BLOOD_DECAL_COUNT,
  BLOOD_DECAL_TEXTURE_KEYS,
  DEATH_ANIMATION,
  bloodDecalAssetUrl,
  bloodDecalTextureKey,
  corpseAssetUrl,
  corpseTextureKey,
} from '../../src/core/deathConfig';
import { HERO_SHEET_COLUMNS } from '../../src/core/constants';
import type { DeathRecord } from '../../src/core/schemas';
import {
  HERO_SHEET_TEXTURE,
  deathAnimationDurationMs,
  deathAnimationFrames,
  deathKey,
  deathSlotIndex,
  deathsInRoom,
  pickBloodDecal,
  spawnDeath,
  type DeathPoint,
} from '../../src/systems/DeathSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

const POINT: DeathPoint = { roomId: 'z1_porch', x: 2, y: 3, dir: 'e' };

describe('DeathSystem (#32)', () => {
  it('exposes the 6-frame death animation: 90 ms per frame, last frame is hero_<id>_corpse', () => {
    expect(DEATH_ANIMATION.frames).toBe(6);
    expect(DEATH_ANIMATION.frameMs).toBe(90);
    expect(deathAnimationDurationMs()).toBe(540);

    const frames = deathAnimationFrames('gleb', 4);
    expect(frames).toHaveLength(6);
    for (let index = 0; index < 5; index += 1) {
      const frame = frames[index]!;
      expect(frame.index).toBe(index);
      expect(frame.kind).toBe('hero');
      expect(frame.texture).toBe(HERO_SHEET_TEXTURE);
      expect(frame.frame).toBe(4);
      expect(frame.alpha).toBeLessThanOrEqual(1);
      expect(frame.alpha).toBeGreaterThanOrEqual(DEATH_ANIMATION.endAlpha);
      expect(frame.angleDeg).toBeGreaterThan(0);
      expect(frame.angleDeg).toBeLessThanOrEqual(DEATH_ANIMATION.fallAngleDeg);
    }
    expect(frames[0]!.angleDeg).toBeLessThan(frames[4]!.angleDeg);
    expect(frames[0]!.alpha).toBeGreaterThan(frames[4]!.alpha);

    const last = frames[5]!;
    expect(last).toMatchObject({
      index: 5,
      kind: 'corpse',
      texture: 'hero_gleb_corpse',
      alpha: 1,
      angleDeg: 0,
    });
    expect(last.texture).toBe(corpseTextureKey('gleb'));
    expect(last.frame).toBeUndefined();
  });

  it('maps blood decal variants 0..2 deterministically with texture keys and asset URLs', () => {
    expect(BLOOD_DECAL_COUNT).toBe(3);
    expect(BLOOD_DECAL_TEXTURE_KEYS).toEqual(['blood_decal_01', 'blood_decal_02', 'blood_decal_03']);
    expect(bloodDecalTextureKey(0)).toBe('blood_decal_01');
    expect(bloodDecalTextureKey(1)).toBe('blood_decal_02');
    expect(bloodDecalTextureKey(2)).toBe('blood_decal_03');
    expect(bloodDecalTextureKey(3)).toBe('blood_decal_01');
    expect(bloodDecalTextureKey(-1)).toBe('blood_decal_03');
    expect(bloodDecalAssetUrl('blood_decal_02')).toBe('art/world/blood_decal_02.webp');
    expect(corpseTextureKey('mark')).toBe('hero_mark_corpse');
    expect(corpseAssetUrl('mark')).toBe('art/world/hero_mark_corpse.webp');
  });

  it('picks the blood decal deterministically through Rng without changing rngState', async () => {
    const db = await content();
    const base = { ...createNewGame(db, 7), rngState: 123456 };
    const snapshot = JSON.stringify(base);

    const first = pickBloodDecal(base, 'gleb', POINT);
    const second = pickBloodDecal(base, 'gleb', POINT);
    expect(first).toBe(second);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(BLOOD_DECAL_COUNT);
    expect(base.rngState).toBe(123456);
    expect(JSON.stringify(base)).toBe(snapshot);

    const clone = { ...createNewGame(db, 7), rngState: 123456 };
    expect(pickBloodDecal(clone, 'gleb', POINT)).toBe(first);

    // Every hero/tile still lands on a shipped variant 0..2.
    for (const heroId of ['gleb', 'lera', 'timur', 'sonya', 'mark']) {
      for (const x of [0, 1, 5, 19, 29]) {
        const decal = pickBloodDecal(base, heroId, { ...POINT, x });
        expect(decal).toBeGreaterThanOrEqual(0);
        expect(decal).toBeLessThan(BLOOD_DECAL_COUNT);
      }
    }
  });

  it('spawnDeath records the tile/dir/decal once per hero and keeps the gameplay RNG untouched', async () => {
    const db = await content();
    const base = { ...createNewGame(db, 11), rngState: 987654321 };
    const before = JSON.stringify(base);
    const expectedDecal = pickBloodDecal(base, 'lera', POINT);

    const spawned = spawnDeath(base, 'lera', POINT);
    expect(JSON.stringify(base)).toBe(before);
    expect(spawned.state).not.toBe(base);
    expect(spawned.state.rngState).toBe(987654321);
    expect(spawned.record).toEqual({
      heroId: 'lera',
      roomId: 'z1_porch',
      x: 2,
      y: 3,
      dir: 'e',
      decal: expectedDecal,
    });
    expect(spawned.state.deaths).toEqual([spawned.record]);

    // Determinism: same seed + same tile yields the same decal.
    const fresh = spawnDeath({ ...createNewGame(db, 11), rngState: 987654321 }, 'lera', POINT);
    expect(fresh.record).toEqual(spawned.record);

    // Repeated call for the same hero returns the existing record without duplicating it.
    const again = spawnDeath(spawned.state, 'lera', { roomId: 'z3_dining', x: 9, y: 9, dir: 'n' });
    expect(again.record).toEqual(spawned.record);
    expect(again.state.deaths).toHaveLength(1);
    expect(deathKey(again.record)).toBe(deathKey(spawned.record));
  });

  it('filters deaths by room and assigns corpse slots for heroes sharing a tile', async () => {
    const db = await content();
    const base = createNewGame(db, 3);
    const deaths: DeathRecord[] = [
      { heroId: 'gleb', roomId: 'z1_porch', x: 2, y: 3, dir: 'e', decal: 0 },
      { heroId: 'lera', roomId: 'z1_porch', x: 2, y: 3, dir: 'e', decal: 1 },
      { heroId: 'sonya', roomId: 'z1_vestibule', x: 2, y: 3, dir: 'n', decal: 2 },
      { heroId: 'timur', roomId: 'z1_porch', x: 4, y: 5, dir: 's', decal: 0 },
    ];
    const state = { ...base, deaths };

    expect(deathsInRoom(state, 'z1_porch')).toEqual([deaths[0], deaths[1], deaths[3]]);
    expect(deathsInRoom(state, 'z1_vestibule')).toEqual([deaths[2]]);
    expect(deathsInRoom(state, 'z9_missing')).toEqual([]);
    expect(deathsInRoom({ ...base, deaths: undefined as unknown as DeathRecord[] }, 'z1_porch')).toEqual([]);

    const roomDeaths = deathsInRoom(state, 'z1_porch');
    expect(deathSlotIndex(roomDeaths, roomDeaths[0]!)).toBe(0);
    expect(deathSlotIndex(roomDeaths, roomDeaths[1]!)).toBe(1);
    expect(deathSlotIndex(roomDeaths, roomDeaths[2]!)).toBe(0);
  });

  it('keeps the hero sheet columns contract for death animation frames', () => {
    expect(HERO_SHEET_COLUMNS).toBe(12);
    const rows = 5;
    const dirs = 4;
    for (let row = 0; row < rows; row += 1) {
      for (let dir = 0; dir < dirs; dir += 1) {
        const frames = deathAnimationFrames('gleb', row * HERO_SHEET_COLUMNS + dir);
        expect(frames[0]?.frame).toBe(row * HERO_SHEET_COLUMNS + dir);
      }
    }
  });
});
