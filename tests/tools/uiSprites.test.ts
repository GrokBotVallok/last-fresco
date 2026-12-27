import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import {
  BOOT_SPRITESHEETS,
  HERO_FRAME_H,
  HERO_FRAME_W,
  ICON_FRAME_H,
  ICON_FRAME_W,
  ICON_GRID_COLUMNS,
  ICON_GRID_ROWS,
  ICON_SLOT_COUNT,
  PORTRAIT_FRAME_H,
  PORTRAIT_FRAME_W,
} from '../../src/bootConfig';
import {
  validateContent,
  validateSpritesheets as validateLoadedSpritesheets,
} from '../../src/systems/ContentValidate';
import { UI_SHEETS, upscaleSheet } from '../../tools/upscale-ui-sprites.mjs';
import { imageSize, validateSpritesheets } from '../../tools/validate-content';
import { buildPrototypeContent } from '../content/prototypeFixture';

const repoRoot = path.resolve('.');
const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), `last-fresco-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

function runTool(args: string[] = []) {
  return spawnSync(process.execPath, [path.join(repoRoot, 'tools/upscale-ui-sprites.mjs'), ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
}

interface LegacySheet {
  name: 'heroes' | 'portraits' | 'icons';
  rel: string;
  width: number;
  height: number;
  frameW: number;
  frameH: number;
}

const legacySheets: LegacySheet[] = [
  { name: 'heroes', rel: 'art/sprites/heroes.webp', width: 64, height: 120, frameW: 16, frameH: 24 },
  { name: 'portraits', rel: 'art/portraits.webp', width: 160, height: 40, frameW: 32, frameH: 40 },
  { name: 'icons', rel: 'art/icons.webp', width: 208, height: 16, frameW: 16, frameH: 16 },
];

async function writeLegacySheet(root: string, sheet: LegacySheet): Promise<void> {
  const { width, height, frameW, frameH } = sheet;
  const raw = Buffer.alloc(width * height * 4);
  const columns = width / frameW;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const frame = Math.floor(x / frameW) + Math.floor(y / frameH) * columns;
      const insideX = x % frameW;
      const insideY = y % frameH;
      const i = (y * width + x) * 4;
      raw[i] = (frame * 17 + insideX * 3 + 1) & 255;
      raw[i + 1] = (frame * 29 + insideY * 5 + 2) & 255;
      raw[i + 2] = (x * 7 + y * 11) & 255;
      raw[i + 3] = 255;
    }
  }
  const target = path.join(root, sheet.rel);
  mkdirSync(path.dirname(target), { recursive: true });
  await sharp(raw, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true, effort: 4 })
    .toFile(target);
}

async function decodeImage(file: string): Promise<{ width: number; height: number; pixels: Buffer }> {
  const { data, info } = await sharp(readFileSync(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, pixels: data };
}

function pixelAt(image: { width: number; pixels: Buffer }, x: number, y: number): number[] {
  const i = (y * image.width + x) * 4;
  return [...image.pixels.subarray(i, i + 4)];
}

/** Painted heroes.webp grid: 12 pose/direction columns x 5 hero rows (#56, #76, #82). */
const HEROES_COLUMNS = 12;
const HEROES_ROWS = 5;
const HEROES_FRAME_COUNT = HEROES_COLUMNS * HEROES_ROWS;
/** Corner squares checked for full transparency (8x8 like the #76 review). */
const HERO_CORNER_SIZE = 8;
/** Alpha at or below this counts as transparent ("alpha ≈ 0" in #76). */
const HERO_ALPHA_TRANSPARENT_MAX = 8;
/** Alpha above this counts as an opaque pixel (issue #76 threshold). */
const HERO_ALPHA_OPAQUE_THRESHOLD = 10;
/** Painted frames currently fill 19–34%; keep a generous 5–60% band to catch empty/filled frames. */
const HERO_OPAQUE_RATIO_MIN = 0.05;
const HERO_OPAQUE_RATIO_MAX = 0.6;

const HERO_CORNERS: ReadonlyArray<readonly [name: string, x: number, y: number]> = [
  ['top-left', 0, 0],
  ['top-right', HERO_FRAME_W - HERO_CORNER_SIZE, 0],
  ['bottom-left', 0, HERO_FRAME_H - HERO_CORNER_SIZE],
  ['bottom-right', HERO_FRAME_W - HERO_CORNER_SIZE, HERO_FRAME_H - HERO_CORNER_SIZE],
];

/**
 * Alpha/content contract for the painted heroes sheet (#76): all four 8x8
 * corners of every frame are transparent, every frame is non-empty (no empty
 * or flood-filled frames), the top row is transparent and the bottom row has
 * opaque pixels so feet sit on the lower frame edge (origin 0.5, 1).
 */
function heroesAlphaViolations(image: { width: number; pixels: Buffer }): string[] {
  const violations: string[] = [];
  const alphaAt = (x: number, y: number): number => image.pixels[(y * image.width + x) * 4 + 3]!;
  for (let frame = 0; frame < HEROES_FRAME_COUNT; frame += 1) {
    const originX = (frame % HEROES_COLUMNS) * HERO_FRAME_W;
    const originY = Math.floor(frame / HEROES_COLUMNS) * HERO_FRAME_H;

    for (const [corner, offsetX, offsetY] of HERO_CORNERS) {
      let maxAlpha = 0;
      for (let y = 0; y < HERO_CORNER_SIZE; y += 1) {
        for (let x = 0; x < HERO_CORNER_SIZE; x += 1) {
          maxAlpha = Math.max(maxAlpha, alphaAt(originX + offsetX + x, originY + offsetY + y));
        }
      }
      if (maxAlpha > HERO_ALPHA_TRANSPARENT_MAX) {
        violations.push(
          `frame ${frame} ${corner} corner max alpha ${maxAlpha} exceeds ${HERO_ALPHA_TRANSPARENT_MAX}`,
        );
      }
    }

    let opaque = 0;
    for (let y = 0; y < HERO_FRAME_H; y += 1) {
      for (let x = 0; x < HERO_FRAME_W; x += 1) {
        if (alphaAt(originX + x, originY + y) > HERO_ALPHA_OPAQUE_THRESHOLD) opaque += 1;
      }
    }
    const opaqueRatio = opaque / (HERO_FRAME_W * HERO_FRAME_H);
    if (opaqueRatio < HERO_OPAQUE_RATIO_MIN || opaqueRatio > HERO_OPAQUE_RATIO_MAX) {
      violations.push(
        `frame ${frame} opaque ratio ${(opaqueRatio * 100).toFixed(1)}% outside ` +
          `${HERO_OPAQUE_RATIO_MIN * 100}–${HERO_OPAQUE_RATIO_MAX * 100}%`,
      );
    }

    let topRowMaxAlpha = 0;
    let bottomRowOpaque = 0;
    for (let x = 0; x < HERO_FRAME_W; x += 1) {
      topRowMaxAlpha = Math.max(topRowMaxAlpha, alphaAt(originX + x, originY));
      if (alphaAt(originX + x, originY + HERO_FRAME_H - 1) > HERO_ALPHA_OPAQUE_THRESHOLD) {
        bottomRowOpaque += 1;
      }
    }
    if (topRowMaxAlpha > HERO_ALPHA_TRANSPARENT_MAX) {
      violations.push(
        `frame ${frame} top row max alpha ${topRowMaxAlpha} exceeds ${HERO_ALPHA_TRANSPARENT_MAX}`,
      );
    }
    if (bottomRowOpaque === 0) violations.push(`frame ${frame} bottom row has no opaque pixels`);
  }
  return violations;
}

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

describe('BootScene spritesheets match the committed WebP files (#70)', () => {
  it('slices heroes.webp into 12x5 frames of 256x384 (3072x1920)', async () => {
    const sheet = BOOT_SPRITESHEETS.heroes;
    const file = path.resolve('public', sheet.url);
    expect(existsSync(file), file).toBe(true);
    const buf = readFileSync(file);
    expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const size = imageSize(file);
    expect(size).toEqual({ width: HERO_FRAME_W * 12, height: HERO_FRAME_H * 5 });
    expect(size!.width / sheet.frameWidth).toBe(12);
    expect(size!.height / sheet.frameHeight).toBe(5);
    const meta = await sharp(file).metadata();
    expect(meta.format).toBe('webp');
  });

  it('slices portraits.webp into 5x3 frames of 192x192 (960x576, #61)', () => {
    const sheet = BOOT_SPRITESHEETS.portraits;
    const file = path.resolve('public', sheet.url);
    expect(existsSync(file), file).toBe(true);
    const size = imageSize(file);
    expect(size).toEqual({ width: PORTRAIT_FRAME_W * 5, height: PORTRAIT_FRAME_H * 3 });
    const columns = size!.width / sheet.frameWidth;
    const rows = size!.height / sheet.frameHeight;
    expect(columns).toBe(5);
    expect(rows).toBe(3);
    expect(columns * rows).toBe(15);
  });

  it('slices icons.webp into a 2D grid of 256x256 frames under the 4096 limit', () => {
    const sheet = BOOT_SPRITESHEETS.icons;
    const file = path.resolve('public', sheet.url);
    expect(existsSync(file), file).toBe(true);
    const size = imageSize(file);
    expect(size).not.toBeNull();
    expect(size!.width % ICON_FRAME_W).toBe(0);
    expect(size!.height % ICON_FRAME_H).toBe(0);
    const columns = size!.width / sheet.frameWidth;
    const rows = size!.height / sheet.frameHeight;
    expect(columns).toBeGreaterThan(1);
    expect(rows).toBeGreaterThan(1);
    expect(columns).toBe(ICON_GRID_COLUMNS);
    expect(rows).toBe(ICON_GRID_ROWS);
    expect(columns * rows).toBeGreaterThanOrEqual(ICON_SLOT_COUNT);
    expect(size!.width).toBeLessThan(4096);
    expect(size!.height).toBeLessThan(4096);
  });

  it('paints cassette slot 13 and tower-lens slot 14 on the 15-icon sheet', async () => {
    const image = await decodeImage(path.resolve('public/art/icons.webp'));
    expect(image.width).toBe(ICON_FRAME_W * ICON_GRID_COLUMNS);
    expect(image.height).toBe(ICON_FRAME_H * ICON_GRID_ROWS);
    const opaqueRatio = (slot: number): number => {
      const originX = (slot % ICON_GRID_COLUMNS) * ICON_FRAME_W;
      const originY = Math.floor(slot / ICON_GRID_COLUMNS) * ICON_FRAME_H;
      let opaque = 0;
      for (let y = 0; y < ICON_FRAME_H; y += 1) {
        for (let x = 0; x < ICON_FRAME_W; x += 1) {
          if (image.pixels[((originY + y) * image.width + originX + x) * 4 + 3]! > HERO_ALPHA_OPAQUE_THRESHOLD) {
            opaque += 1;
          }
        }
      }
      return opaque / (ICON_FRAME_W * ICON_FRAME_H);
    };
    for (let slot = 0; slot < ICON_SLOT_COUNT; slot += 1) {
      expect(opaqueRatio(slot), `icon slot ${slot}`).toBeGreaterThan(0.05);
    }
    expect(opaqueRatio(ICON_SLOT_COUNT), 'unused icon slot 15').toBe(0);
  });

  it('passes validate-content spritesheet dimension checks on public/', () => {
    expect(validateSpritesheets(path.resolve('public'))).toEqual([]);
  });

  it('reports missing or unreadable WebP spritesheets instead of skipping them', () => {
    const emptyRoot = tempDir('ui-sprites-missing');
    const missing = validateSpritesheets(emptyRoot);
    expect(missing).toHaveLength(3);
    for (const key of ['heroes', 'portraits', 'icons']) {
      expect(missing.some((error) => error.includes(`spritesheet ${key} (`))).toBe(true);
    }
    for (const error of missing) expect(error).toContain('missing or unreadable as PNG/WebP');

    const brokenRoot = tempDir('ui-sprites-broken');
    mkdirSync(path.join(brokenRoot, 'art/sprites'), { recursive: true });
    writeFileSync(path.join(brokenRoot, 'art/sprites/heroes.webp'), Buffer.from('not a WebP file', 'ascii'));
    copyFileSync(path.resolve('public/art/portraits.webp'), path.join(brokenRoot, 'art/portraits.webp'));
    copyFileSync(path.resolve('public/art/icons.webp'), path.join(brokenRoot, 'art/icons.webp'));
    const broken = validateSpritesheets(brokenRoot);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toContain('spritesheet heroes (art/sprites/heroes.webp)');
    expect(broken[0]).toContain('missing or unreadable as PNG/WebP');
  });

  it('wires spritesheet slicing into ContentValidate for the BootScene path (#73)', () => {
    const content = buildPrototypeContent();
    const goodSizes = {
      heroes: { width: 3072, height: 1920 },
      portraits: { width: 960, height: 576 },
      icons: { width: 1024, height: 1024 },
    };
    expect(validateLoadedSpritesheets(goodSizes)).toEqual([]);
    expect(validateContent(content, { fileExists: () => true, spritesheetSizes: goodSizes })).toEqual([]);

    const brokenSizes = { ...goodSizes, heroes: { width: 1000, height: 1000 }, portraits: null };
    const slicingErrors = validateLoadedSpritesheets(brokenSizes);
    expect(slicingErrors).toHaveLength(2);
    expect(slicingErrors[0]).toContain('spritesheet heroes');
    expect(slicingErrors[0]).toContain('does not slice into 256x384 frames');
    expect(slicingErrors[1]).toContain('spritesheet portraits');
    expect(slicingErrors[1]).toContain('missing or unreadable as PNG/WebP');

    const oldPortraitSheet = validateLoadedSpritesheets({
      ...goodSizes,
      portraits: { width: 960, height: 192 },
    });
    expect(oldPortraitSheet).toHaveLength(1);
    expect(oldPortraitSheet[0]).toContain('spritesheet portraits');
    expect(oldPortraitSheet[0]).toContain('960x576');

    const contentErrors = validateContent(content, {
      fileExists: () => true,
      spritesheetSizes: brokenSizes,
    });
    expect(contentErrors).toContain(slicingErrors[0]);
    expect(contentErrors).toContain(slicingErrors[1]);
  });

  it('exposes the art:ui-sprites npm script and keeps gen:audio art-safe', () => {
    const pkg = JSON.parse(readFileSync(path.resolve('package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['art:ui-sprites']).toBe('node tools/upscale-ui-sprites.mjs');
    expect(pkg.scripts['gen:audio']).toBe('node tools/gen-assets.mjs');
    const script = readFileSync(path.resolve('tools/upscale-ui-sprites.mjs'), 'utf8');
    expect(script).toContain('nearest');
    expect(script).toContain('lossless: true');
    expect(script).toContain('.webp');
  });
});

describe('painted heroes.webp alpha and frame contract (#76)', () => {
  it('decodes into a 12x5 grid of 256x384 frames with transparent corners and painted silhouettes', async () => {
    const image = await decodeImage(path.resolve('public/art/sprites/heroes.webp'));
    expect(image.width).toBe(HERO_FRAME_W * HEROES_COLUMNS);
    expect(image.height).toBe(HERO_FRAME_H * HEROES_ROWS);
    expect(image.width / HERO_FRAME_W).toBe(HEROES_COLUMNS);
    expect(image.height / HERO_FRAME_H).toBe(HEROES_ROWS);
    expect(image.pixels.length).toBe(image.width * image.height * 4);
    expect(heroesAlphaViolations(image)).toEqual([]);
  });

  it('detects a flood-filled background, an empty frame and shifted feet', async () => {
    const image = await decodeImage(path.resolve('public/art/sprites/heroes.webp'));
    const filled = { width: image.width, pixels: Buffer.from(image.pixels) };
    // Fill the top-left 8x8 corner of frame 0 with opaque paint (background bleed).
    for (let y = 0; y < HERO_CORNER_SIZE; y += 1) {
      for (let x = 0; x < HERO_CORNER_SIZE; x += 1) {
        filled.pixels[(y * filled.width + x) * 4 + 3] = 255;
      }
    }
    expect(heroesAlphaViolations(filled).some((v) => v.includes('frame 0 top-left corner'))).toBe(true);

    const empty = { width: image.width, pixels: Buffer.from(image.pixels) };
    // Clear frame 7 completely (empty frame).
    const originX = (7 % HEROES_COLUMNS) * HERO_FRAME_W;
    const originY = Math.floor(7 / HEROES_COLUMNS) * HERO_FRAME_H;
    for (let y = 0; y < HERO_FRAME_H; y += 1) {
      for (let x = 0; x < HERO_FRAME_W; x += 1) {
        empty.pixels[((originY + y) * empty.width + originX + x) * 4 + 3] = 0;
      }
    }
    const emptyViolations = heroesAlphaViolations(empty);
    expect(emptyViolations.some((v) => v.includes('frame 7 opaque ratio'))).toBe(true);
    expect(emptyViolations.some((v) => v.includes('frame 7 bottom row has no opaque pixels'))).toBe(true);

    const shifted = { width: image.width, pixels: Buffer.from(image.pixels) };
    // Move frame 3 one row up: lifted feet must fail the bottom-row check.
    const shiftX = (3 % HEROES_COLUMNS) * HERO_FRAME_W;
    const shiftY = Math.floor(3 / HEROES_COLUMNS) * HERO_FRAME_H;
    for (let x = 0; x < HERO_FRAME_W; x += 1) {
      shifted.pixels[((shiftY + HERO_FRAME_H - 1) * shifted.width + shiftX + x) * 4 + 3] = 0;
    }
    expect(heroesAlphaViolations(shifted).some((v) => v.includes('frame 3 bottom row has no opaque pixels'))).toBe(
      true,
    );
  });

  it('leaves the painted heroes sheet untouched when art:ui-sprites runs on ready output (#56, #76)', async () => {
    const committed = readFileSync(path.resolve('public/art/sprites/heroes.webp'));
    const src = tempDir('ui-sprites-heroes-alpha-src');
    const out = tempDir('ui-sprites-heroes-alpha-out');
    for (const sheet of Object.values(BOOT_SPRITESHEETS)) {
      mkdirSync(path.dirname(path.join(src, sheet.url)), { recursive: true });
      mkdirSync(path.dirname(path.join(out, sheet.url)), { recursive: true });
      copyFileSync(path.resolve('public', sheet.url), path.join(src, sheet.url));
      copyFileSync(path.resolve('public', sheet.url), path.join(out, sheet.url));
    }

    const result = runTool(['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('heroes: already 3072x1920');

    const outHeroPath = path.join(out, 'art/sprites/heroes.webp');
    expect(readFileSync(outHeroPath).equals(committed)).toBe(true);
    expect(heroesAlphaViolations(await decodeImage(outHeroPath))).toEqual([]);
  });
});

describe('upscale-ui-sprites tool (#70)', () => {
  it('deterministically upscales legacy sheets with nearest-neighbour, repacks the grid and is idempotent', async () => {
    const src = tempDir('ui-sprites-src');
    const out = tempDir('ui-sprites-out');
    for (const sheet of legacySheets) await writeLegacySheet(src, sheet);

    expect(validateSpritesheets(src)).toHaveLength(3);

    const first = runTool(['--src', src, '--out', out]);
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout).toContain('heroes: 3072x1920');
    expect(first.stdout).toContain('portraits: 960x576');
    expect(first.stdout).toContain('icons: 1024x1024');

    const heroPath = path.join(out, 'art/sprites/heroes.webp');
    const portraitPath = path.join(out, 'art/portraits.webp');
    const iconPath = path.join(out, 'art/icons.webp');
    expect(imageSize(heroPath)).toEqual({ width: 3072, height: 1920 });
    expect(imageSize(portraitPath)).toEqual({ width: 960, height: 576 });
    expect(imageSize(iconPath)).toEqual({ width: 1024, height: 1024 });
    expect(validateSpritesheets(out)).toEqual([]);

    for (const file of [heroPath, portraitPath, iconPath]) {
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }

    const heroImage = await decodeImage(heroPath);
    // Source hero frame 6 (row 1, col 2) pixel (3, 9) -> idle column 2 of the 12x5 grid (#82).
    expect(pixelAt(heroImage, 2 * HERO_FRAME_W + 3 * 16 + 15, HERO_FRAME_H + 9 * 16 + 15)).toEqual([
      (6 * 17 + 3 * 3 + 1) & 255,
      (6 * 29 + 9 * 5 + 2) & 255,
      ((2 * 16 + 3) * 7 + (1 * 24 + 9) * 11) & 255,
      255,
    ]);

    const iconImage = await decodeImage(iconPath);
    // Legacy strip icon 5 moves to row 1, col 1 of the 4x4 grid (#59 2D grid).
    expect(pixelAt(iconImage, ICON_FRAME_W + 4 * 16 + 15, ICON_FRAME_H + 6 * 16 + 15)).toEqual([
      (5 * 17 + 4 * 3 + 1) & 255,
      (5 * 29 + 6 * 5 + 2) & 255,
      ((5 * 16 + 4) * 7 + 6 * 11) & 255,
      255,
    ]);

    const portraitImage = await decodeImage(portraitPath);
    // Legacy portrait 1 (32x40) -> 192x192 frame 1 with a nearest-neighbour non-uniform scale.
    const expectedPortraitOne = [
      (1 * 17 + 7 * 3 + 1) & 255,
      (1 * 29 + 9 * 5 + 2) & 255,
      ((32 + 7) * 7 + 9 * 11) & 255,
      255,
    ];
    expect(pixelAt(portraitImage, PORTRAIT_FRAME_W + 7 * 6 + 5, 45)).toEqual(expectedPortraitOne);
    // A 5x1 legacy portrait strip fills all 5x3 target rows: scared/hurt fall back
    // to the normal frame (same pixels) until painted art replaces them (#61).
    for (const row of [0, 1, 2]) {
      expect(
        pixelAt(portraitImage, PORTRAIT_FRAME_W + 7 * 6 + 5, row * PORTRAIT_FRAME_H + 45),
        `portrait row ${row}`,
      ).toEqual(expectedPortraitOne);
    }
    for (let frame = 0; frame < 15; frame += 1) {
      const x = (frame % 5) * PORTRAIT_FRAME_W + PORTRAIT_FRAME_W / 2;
      const y = Math.floor(frame / 5) * PORTRAIT_FRAME_H + PORTRAIT_FRAME_H / 2;
      expect(pixelAt(portraitImage, x, y)[3], `portrait frame ${frame} alpha`).toBe(255);
    }

    const before = [heroPath, portraitPath, iconPath].map((file) => readFileSync(file));
    const second = runTool(['--src', src, '--out', out]);
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toContain('heroes: already 3072x1920');
    expect(second.stdout).toContain('portraits: already 960x576');
    expect(second.stdout).toContain('icons: already 1024x1024');
    const after = [heroPath, portraitPath, iconPath].map((file) => readFileSync(file));
    for (const [index, bytes] of after.entries()) expect(bytes.equals(before[index]!)).toBe(true);
  }, 20000);

  it('leaves the committed painted UI sheets untouched because they are already target-sized (#56, #59, #61)', async () => {
    const committed = Object.fromEntries(
      Object.values(BOOT_SPRITESHEETS).map((sheet) => [sheet.url, readFileSync(path.resolve('public', sheet.url))]),
    );
    expect(imageSize(path.resolve('public/art/sprites/heroes.webp'))).toEqual({ width: 3072, height: 1920 });
    expect(imageSize(path.resolve('public/art/portraits.webp'))).toEqual({ width: 960, height: 576 });
    expect(imageSize(path.resolve('public/art/icons.webp'))).toEqual({ width: 1024, height: 1024 });

    const src = tempDir('ui-sprites-painted-sheets');
    const out = tempDir('ui-sprites-painted-sheets-out');
    for (const sheet of Object.values(BOOT_SPRITESHEETS)) {
      mkdirSync(path.dirname(path.join(src, sheet.url)), { recursive: true });
      mkdirSync(path.dirname(path.join(out, sheet.url)), { recursive: true });
      copyFileSync(path.resolve('public', sheet.url), path.join(src, sheet.url));
      copyFileSync(path.resolve('public', sheet.url), path.join(out, sheet.url));
    }

    const result = runTool(['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('heroes: already 3072x1920');
    expect(result.stdout).toContain('portraits: already 960x576');
    expect(result.stdout).toContain('icons: already 1024x1024');
    for (const sheet of Object.values(BOOT_SPRITESHEETS)) {
      const before = committed[sheet.url]!;
      expect(readFileSync(path.join(out, sheet.url)).equals(before), sheet.url).toBe(true);
      expect(readFileSync(path.resolve('public', sheet.url)).equals(before), sheet.url).toBe(true);
    }
  });

  it('upscales legacy sheets through upscaleSheet without requiring committed painted bytes', async () => {
    const src = tempDir('ui-sprites-committed-legacy');
    const out = tempDir('ui-sprites-committed');
    for (const sheet of legacySheets) await writeLegacySheet(src, sheet);
    expect(imageSize(path.join(src, legacySheets[0]!.rel))).toEqual({ width: 64, height: 120 });
    const result = runTool(['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('heroes: 3072x1920');
    expect(result.stdout).toContain('portraits: 960x576');
    expect(result.stdout).toContain('icons: 1024x1024');
    for (const legacy of legacySheets) {
      const outPath = path.join(out, legacy.rel);
      const produced = readFileSync(outPath);
      const sheet = UI_SHEETS.find((entry) => entry.name === legacy.name)!;
      const direct = await upscaleSheet(readFileSync(path.join(src, legacy.rel)), sheet);
      expect(produced.equals(direct.buffer), `${legacy.rel} upscaleSheet`).toBe(true);
      const committed = readFileSync(path.resolve('public', legacy.rel));
      expect(produced.equals(committed), `${legacy.rel} must not match painted committed bytes`).toBe(false);
    }
  }, 20000);

  it('rejects source sheets that are neither legacy nor target sized', async () => {
    const src = tempDir('ui-sprites-bad-src');
    const out = tempDir('ui-sprites-bad-out');
    const target = path.join(src, 'art/sprites/heroes.webp');
    mkdirSync(path.dirname(target), { recursive: true });
    await sharp({ create: { width: 32, height: 32, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .webp({ lossless: true })
      .toFile(target);
    const result = runTool(['--src', src, '--out', out]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('heroes');
  });
});
