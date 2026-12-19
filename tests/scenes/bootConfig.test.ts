import { readFileSync } from 'node:fs';
import path from 'node:path';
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
import { SCREEN_SCALE, SCREEN_W, WORLD_SCALE, WORLD_TILE } from '../../src/core/constants';

const bootSource = readFileSync(path.resolve('src/scenes/BootScene.ts'), 'utf8');

describe('BootScene frame sizes under ×16/×4 density (#53)', () => {
  it('loads hero frames at 256×384 derived from the base 16×24 frame', () => {
    expect(HERO_FRAME_W).toBe(256);
    expect(HERO_FRAME_H).toBe(384);
    expect(HERO_FRAME_W).toBe(16 * WORLD_SCALE);
    expect(HERO_FRAME_H).toBe(24 * WORLD_SCALE);
    expect(BOOT_SPRITESHEETS.heroes.frameWidth).toBe(HERO_FRAME_W);
    expect(BOOT_SPRITESHEETS.heroes.frameHeight).toBe(HERO_FRAME_H);
  });

  it('loads portrait frames at 192×192 from the #33 base 48 scaled by screen ×4', () => {
    expect(PORTRAIT_FRAME_SIZE).toBe(192);
    expect(PORTRAIT_FRAME_W).toBe(192);
    expect(PORTRAIT_FRAME_H).toBe(192);
    expect(PORTRAIT_FRAME_SIZE).toBe(48 * SCREEN_SCALE);
    expect(BOOT_SPRITESHEETS.portraits.frameWidth).toBe(PORTRAIT_FRAME_W);
    expect(BOOT_SPRITESHEETS.portraits.frameHeight).toBe(PORTRAIT_FRAME_H);
  });

  it('loads icon frames on the 256×256 world grid (#59 2D sheet)', () => {
    expect(ICON_FRAME_W).toBe(256);
    expect(ICON_FRAME_H).toBe(256);
    expect(ICON_FRAME_W).toBe(WORLD_TILE);
    expect(ICON_FRAME_H).toBe(WORLD_TILE);
    expect(BOOT_SPRITESHEETS.icons.frameWidth).toBe(ICON_FRAME_W);
    expect(BOOT_SPRITESHEETS.icons.frameHeight).toBe(ICON_FRAME_H);
  });

  it('slices the 1024×1920 hero sheet into 4 direction columns and 5 hero rows', () => {
    const heroSheetW = 1024;
    const heroSheetH = 1920;
    expect(heroSheetW % HERO_FRAME_W).toBe(0);
    expect(heroSheetH % HERO_FRAME_H).toBe(0);
    expect(heroSheetW / HERO_FRAME_W).toBe(4);
    expect(heroSheetH / HERO_FRAME_H).toBe(5);
  });

  it('registers all three spritesheets with distinct keys and WebP urls', () => {
    const keys = Object.keys(BOOT_SPRITESHEETS);
    expect(keys).toEqual(['heroes', 'portraits', 'icons']);
    expect(BOOT_SPRITESHEETS.heroes.url).toBe('art/sprites/heroes.webp');
    expect(BOOT_SPRITESHEETS.portraits.url).toBe('art/portraits.webp');
    expect(BOOT_SPRITESHEETS.icons.url).toBe('art/icons.webp');
  });

  it('lists every single boot image as WebP', () => {
    expect(BOOT_IMAGES).toHaveLength(10);
    const keys = BOOT_IMAGES.map(([key]) => key);
    expect(keys).toContain('wet_shadow');
    expect(keys).toContain('note_01');
    expect(keys).toContain('fresco_02_revealed');
    for (const [key, url] of BOOT_IMAGES) {
      expect(url.endsWith('.webp'), key).toBe(true);
    }
  });
});

describe('BootScene loading progress ×4 (#63)', () => {
  it('places a centered 240×8 base progress bar scaled by SCREEN_SCALE', () => {
    expect(BOOT_PROGRESS_W).toBe(240 * SCREEN_SCALE);
    expect(BOOT_PROGRESS_H).toBe(8 * SCREEN_SCALE);
    expect(BOOT_PROGRESS_BORDER).toBe(SCREEN_SCALE);
    expect(BOOT_PROGRESS_FONT_SIZE).toBe(12 * SCREEN_SCALE);
    expect(BOOT_PROGRESS_X).toBe(120 * SCREEN_SCALE);
    expect(BOOT_PROGRESS_Y).toBe(132 * SCREEN_SCALE);
    expect(BOOT_PROGRESS_X + BOOT_PROGRESS_W / 2).toBe(SCREEN_W / 2);
    expect(BOOT_PROGRESS_LABEL_X).toBe(SCREEN_W / 2);
    expect(BOOT_PROGRESS_LABEL_Y).toBeLessThan(BOOT_PROGRESS_Y);
    expect(BOOT_PROGRESS_Y + BOOT_PROGRESS_H).toBeLessThanOrEqual(1080);
  });

  it('clamps loader progress and formats a percentage label', () => {
    expect(clampBootProgress(-1)).toBe(0);
    expect(clampBootProgress(2)).toBe(1);
    expect(clampBootProgress(Number.NaN)).toBe(0);
    expect(bootProgressText(-0.5)).toBe('Загрузка 0%');
    expect(bootProgressText(0.426)).toBe('Загрузка 43%');
    expect(bootProgressText(1)).toBe('Загрузка 100%');
  });

  it('BootScene wires the loader progress into named UI config', () => {
    expect(bootSource).toContain("on('progress'");
    expect(bootSource).toContain("off('progress'");
    expect(bootSource).toContain('BOOT_PROGRESS_X');
    expect(bootSource).toContain('BOOT_PROGRESS_Y');
    expect(bootSource).toContain('BOOT_PROGRESS_W');
    expect(bootSource).toContain('BOOT_PROGRESS_H');
    expect(bootSource).toContain('BOOT_IMAGES');
    expect(bootSource).not.toContain('.png');
    expect(bootSource).not.toContain('width: 480');
  });
});

describe('BootScene error screen ×4 (#53)', () => {
  it('scales position, font size and wordWrap by SCREEN_SCALE', () => {
    expect(BOOT_ERROR_X).toBe(64);
    expect(BOOT_ERROR_Y).toBe(64);
    expect(BOOT_ERROR_FONT_SIZE).toBe(56);
    expect(BOOT_ERROR_WRAP).toBe(1792);
    expect(BOOT_ERROR_X).toBe(16 * SCREEN_SCALE);
    expect(BOOT_ERROR_Y).toBe(16 * SCREEN_SCALE);
    expect(BOOT_ERROR_FONT_SIZE).toBe(14 * SCREEN_SCALE);
    expect(BOOT_ERROR_WRAP).toBe(448 * SCREEN_SCALE);
  });

  it('keeps the wrapped error text inside the 1920×1080 canvas', () => {
    expect(BOOT_ERROR_X * 2 + BOOT_ERROR_WRAP).toBe(SCREEN_W);
    expect(BOOT_ERROR_WRAP).toBeLessThan(SCREEN_W);
  });

  it('BootScene uses named config instead of inline frame and error literals', () => {
    expect(bootSource).toContain('BOOT_SPRITESHEETS');
    expect(bootSource).toContain('BOOT_ERROR_X');
    expect(bootSource).toContain('BOOT_ERROR_Y');
    expect(bootSource).toContain('BOOT_ERROR_FONT_SIZE');
    expect(bootSource).toContain('BOOT_ERROR_WRAP');
    expect(bootSource).not.toContain('frameWidth: 16');
    expect(bootSource).not.toContain('frameHeight: 24');
    expect(bootSource).not.toContain('frameWidth: 32');
    expect(bootSource).not.toContain('frameHeight: 40');
    expect(bootSource).not.toContain("'14px'");
    expect(bootSource).not.toContain('width: 448');
    expect(bootSource).not.toContain('#f3e6d0');
    expect(bootSource).not.toMatch(/\b256\b/);
    expect(bootSource).not.toMatch(/\b384\b/);
    expect(bootSource).not.toMatch(/\b192\b/);
  });
});
