import { describe, expect, it } from 'vitest';
import {
  BOOT_ERROR_FONT_SIZE,
  BOOT_ERROR_WRAP,
  BOOT_ERROR_X,
  BOOT_ERROR_Y,
  BOOT_IMAGES,
  BOOT_PROGRESS_BORDER,
  BOOT_PROGRESS_FONT_SIZE,
  BOOT_PROGRESS_H,
  BOOT_PROGRESS_LABEL_X,
  BOOT_PROGRESS_LABEL_Y,
  BOOT_PROGRESS_W,
  BOOT_PROGRESS_X,
  BOOT_PROGRESS_Y,
  BOOT_SPRITESHEETS,
  HERO_FRAME_H,
  HERO_FRAME_W,
  ICON_FRAME_H,
  ICON_FRAME_W,
  PORTRAIT_FRAME_H,
  PORTRAIT_FRAME_SIZE,
  PORTRAIT_FRAME_W,
  bootProgressText,
  clampBootProgress,
} from '../../src/bootConfig';
import { SCREEN_H, SCREEN_SCALE, SCREEN_W, WORLD_SCALE, WORLD_TILE } from '../../src/core/constants';

describe('BootScene config contracts', () => {
  it('wires frame sizes, scales and WebP assets into the boot sheets and images', () => {
    expect(Object.keys(BOOT_SPRITESHEETS)).toEqual(['heroes', 'portraits', 'icons']);
    expect(BOOT_SPRITESHEETS.heroes.frameWidth).toBe(HERO_FRAME_W);
    expect(BOOT_SPRITESHEETS.heroes.frameHeight).toBe(HERO_FRAME_H);
    expect(HERO_FRAME_W % WORLD_SCALE).toBe(0);
    expect(HERO_FRAME_H % WORLD_SCALE).toBe(0);
    expect(PORTRAIT_FRAME_W).toBe(PORTRAIT_FRAME_SIZE);
    expect(PORTRAIT_FRAME_H).toBe(PORTRAIT_FRAME_SIZE);
    expect(PORTRAIT_FRAME_SIZE % SCREEN_SCALE).toBe(0);
    expect(BOOT_SPRITESHEETS.portraits.frameWidth).toBe(PORTRAIT_FRAME_W);
    expect(BOOT_SPRITESHEETS.portraits.frameHeight).toBe(PORTRAIT_FRAME_H);
    expect(ICON_FRAME_W).toBe(WORLD_TILE);
    expect(ICON_FRAME_H).toBe(WORLD_TILE);
    expect(BOOT_SPRITESHEETS.icons.frameWidth).toBe(ICON_FRAME_W);
    expect(BOOT_SPRITESHEETS.icons.frameHeight).toBe(ICON_FRAME_H);
    expect(BOOT_SPRITESHEETS.heroes.url).toBe('art/sprites/heroes.webp');
    expect(BOOT_SPRITESHEETS.portraits.url).toBe('art/portraits.webp');
    expect(BOOT_SPRITESHEETS.icons.url).toBe('art/icons.webp');
    expect(BOOT_IMAGES).toHaveLength(41);
    expect(BOOT_IMAGES).toEqual([
      ['wet_shadow', 'art/sprites/wet_shadow.webp'],
      ['mold_rat', 'art/sprites/mold_rat.webp'],
      ['rag_doll', 'art/sprites/rag_doll.webp'],
      ['boss_butler', 'art/sprites/boss_butler.webp'],
      ['wall_crawler', 'art/sprites/wall_crawler.webp'],
      ['garden_scarecrow', 'art/sprites/garden_scarecrow.webp'],
      ['boss_damp', 'art/sprites/boss_damp.webp'],
      ['knight_mannequin', 'art/sprites/knight_mannequin.webp'],
      ['boss_keeper', 'art/sprites/boss_keeper.webp'],
      ['boss_seversky', 'art/sprites/boss_seversky.webp'],
      ['note_01', 'art/notes/note_01.webp'],
      ['note_02', 'art/notes/note_02.webp'],
      ['note_03', 'art/notes/note_03.webp'],
      ['note_04', 'art/notes/note_04.webp'],
      ['note_05', 'art/notes/note_05.webp'],
      ['note_06', 'art/notes/note_06.webp'],
      ['note_07', 'art/notes/note_07.webp'],
      ['note_08', 'art/notes/note_08.webp'],
      ['cassette_01', 'art/notes/cassette_01.webp'],
      ['cassette_02', 'art/notes/cassette_02.webp'],
      ['fresco_01', 'art/frescoes/fresco_01.webp'],
      ['fresco_02', 'art/frescoes/fresco_02.webp'],
      ['fresco_02_revealed', 'art/frescoes/fresco_02_revealed.webp'],
      ['fresco_03', 'art/frescoes/fresco_03.webp'],
      ['fresco_04', 'art/frescoes/fresco_04.webp'],
      ['fresco_04_revealed', 'art/frescoes/fresco_04_revealed.webp'],
      ['fresco_05', 'art/frescoes/fresco_05.webp'],
      ['fresco_06', 'art/frescoes/fresco_06.webp'],
      ['fresco_07', 'art/frescoes/fresco_07.webp'],
      ['fresco_07_revealed', 'art/frescoes/fresco_07_revealed.webp'],
      ['marker_inspect', 'art/world/marker_inspect.webp'],
      ['marker_door', 'art/world/marker_door.webp'],
      ['marker_item', 'art/world/marker_item.webp'],
      ['hero_gleb_corpse', 'art/world/hero_gleb_corpse.webp'],
      ['hero_lera_corpse', 'art/world/hero_lera_corpse.webp'],
      ['hero_timur_corpse', 'art/world/hero_timur_corpse.webp'],
      ['hero_sonya_corpse', 'art/world/hero_sonya_corpse.webp'],
      ['hero_mark_corpse', 'art/world/hero_mark_corpse.webp'],
      ['blood_decal_01', 'art/world/blood_decal_01.webp'],
      ['blood_decal_02', 'art/world/blood_decal_02.webp'],
      ['blood_decal_03', 'art/world/blood_decal_03.webp'],
    ]);
    expect(BOOT_IMAGES.map(([key]) => key)).toContain('wet_shadow');
    expect(BOOT_IMAGES.map(([key]) => key)).toContain('note_01');
    for (const [key, url] of BOOT_IMAGES) {
      expect(url.endsWith('.webp'), key).toBe(true);
    }
  });

  it('clamps loader progress, formats the label and keeps boot UI inside the canvas', () => {
    expect(clampBootProgress(-1)).toBe(0);
    expect(clampBootProgress(2)).toBe(1);
    expect(clampBootProgress(Number.NaN)).toBe(0);
    expect(bootProgressText(-0.5)).toBe('Загрузка 0%');
    expect(bootProgressText(0.426)).toBe('Загрузка 43%');
    expect(bootProgressText(1)).toBe('Загрузка 100%');

    expect(BOOT_PROGRESS_X + BOOT_PROGRESS_W / 2).toBe(SCREEN_W / 2);
    expect(BOOT_PROGRESS_LABEL_X).toBe(SCREEN_W / 2);
    expect(BOOT_PROGRESS_LABEL_Y).toBeLessThan(BOOT_PROGRESS_Y);
    expect(BOOT_PROGRESS_Y + BOOT_PROGRESS_H).toBeLessThanOrEqual(SCREEN_H);
    expect(BOOT_PROGRESS_BORDER).toBeLessThan(BOOT_PROGRESS_H);
    expect(BOOT_PROGRESS_FONT_SIZE % SCREEN_SCALE).toBe(0);

    expect(BOOT_ERROR_X * 2 + BOOT_ERROR_WRAP).toBe(SCREEN_W);
    expect(BOOT_ERROR_WRAP).toBeLessThan(SCREEN_W);
    expect(BOOT_ERROR_Y + BOOT_ERROR_FONT_SIZE).toBeLessThan(SCREEN_H);
  });
});
