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

/**
 * Reconstructs the legacy source sheet from the committed nearest-upscaled WebP.
 * Every source pixel is sampled at the first destination pixel the upscaler maps
 * from it, so re-upscaling reproduces the committed pixels exactly (#73).
 */
async function writeLegacyFromCommitted(root: string, legacy: LegacySheet): Promise<void> {
  const sheet = BOOT_SPRITESHEETS[legacy.name];
  const committed = readFileSync(path.resolve('public', sheet.url));
  const { data, info } = await sharp(committed).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const targetFrameW = sheet.frameWidth;
  const targetFrameH = sheet.frameHeight;
  const targetColumns = Math.floor(info.width / targetFrameW);
  const sourceColumns = legacy.width / legacy.frameW;
  const sourceRows = legacy.height / legacy.frameH;
  const raw = Buffer.alloc(legacy.width * legacy.height * 4);
  for (let frame = 0; frame < sourceColumns * sourceRows; frame += 1) {
    const sourceX = (frame % sourceColumns) * legacy.frameW;
    const sourceY = Math.floor(frame / sourceColumns) * legacy.frameH;
    const targetX = (frame % targetColumns) * targetFrameW;
    const targetY = Math.floor(frame / targetColumns) * targetFrameH;
    for (let y = 0; y < legacy.frameH; y += 1) {
      const destY = Math.min(targetFrameH - 1, Math.ceil((y * targetFrameH) / legacy.frameH));
      for (let x = 0; x < legacy.frameW; x += 1) {
        const destX = Math.min(targetFrameW - 1, Math.ceil((x * targetFrameW) / legacy.frameW));
        const si = ((targetY + destY) * info.width + targetX + destX) * 4;
        const di = ((sourceY + y) * legacy.width + sourceX + x) * 4;
        raw[di] = data[si]!;
        raw[di + 1] = data[si + 1]!;
        raw[di + 2] = data[si + 2]!;
        raw[di + 3] = data[si + 3]!;
      }
    }
  }
  const target = path.join(root, legacy.rel);
  mkdirSync(path.dirname(target), { recursive: true });
  await sharp(raw, { raw: { width: legacy.width, height: legacy.height, channels: 4 } })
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

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

describe('BootScene spritesheets match the committed WebP files (#70)', () => {
  it('slices heroes.webp into 4x5 frames of 256x384 (1024x1920)', async () => {
    const sheet = BOOT_SPRITESHEETS.heroes;
    const file = path.resolve('public', sheet.url);
    expect(existsSync(file), file).toBe(true);
    const buf = readFileSync(file);
    expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const size = imageSize(file);
    expect(size).toEqual({ width: HERO_FRAME_W * 4, height: HERO_FRAME_H * 5 });
    expect(size!.width / sheet.frameWidth).toBe(4);
    expect(size!.height / sheet.frameHeight).toBe(5);
    const meta = await sharp(file).metadata();
    expect(meta.format).toBe('webp');
  });

  it('slices portraits.webp into exactly 5 frames of 192x192 (960x192)', () => {
    const sheet = BOOT_SPRITESHEETS.portraits;
    const file = path.resolve('public', sheet.url);
    expect(existsSync(file), file).toBe(true);
    const size = imageSize(file);
    expect(size).toEqual({ width: PORTRAIT_FRAME_W * 5, height: PORTRAIT_FRAME_H });
    const columns = size!.width / sheet.frameWidth;
    const rows = size!.height / sheet.frameHeight;
    expect(columns).toBe(5);
    expect(rows).toBe(1);
    expect(columns * rows).toBe(5);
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
    expect(columns * rows).toBeGreaterThanOrEqual(13);
    expect(size!.width).toBeLessThan(4096);
    expect(size!.height).toBeLessThan(4096);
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
      heroes: { width: 1024, height: 1920 },
      portraits: { width: 960, height: 192 },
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

describe('upscale-ui-sprites tool (#70)', () => {
  it('deterministically upscales legacy sheets with nearest-neighbour, repacks the grid and is idempotent', async () => {
    const src = tempDir('ui-sprites-src');
    const out = tempDir('ui-sprites-out');
    for (const sheet of legacySheets) await writeLegacySheet(src, sheet);

    expect(validateSpritesheets(src)).toHaveLength(3);

    const first = runTool(['--src', src, '--out', out]);
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout).toContain('heroes: 1024x1920');
    expect(first.stdout).toContain('portraits: 960x192');
    expect(first.stdout).toContain('icons: 1024x1024');

    const heroPath = path.join(out, 'art/sprites/heroes.webp');
    const portraitPath = path.join(out, 'art/portraits.webp');
    const iconPath = path.join(out, 'art/icons.webp');
    expect(imageSize(heroPath)).toEqual({ width: 1024, height: 1920 });
    expect(imageSize(portraitPath)).toEqual({ width: 960, height: 192 });
    expect(imageSize(iconPath)).toEqual({ width: 1024, height: 1024 });
    expect(validateSpritesheets(out)).toEqual([]);

    for (const file of [heroPath, portraitPath, iconPath]) {
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }

    const heroImage = await decodeImage(heroPath);
    // Source hero frame 6 (row 1, col 2) pixel (3, 9) -> nearest block at frame 6 of the 4x5 grid.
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
    expect(pixelAt(portraitImage, PORTRAIT_FRAME_W + 7 * 6 + 5, 45)).toEqual([
      (1 * 17 + 7 * 3 + 1) & 255,
      (1 * 29 + 9 * 5 + 2) & 255,
      ((32 + 7) * 7 + 9 * 11) & 255,
      255,
    ]);

    const before = [heroPath, portraitPath, iconPath].map((file) => readFileSync(file));
    const second = runTool(['--src', src, '--out', out]);
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toContain('heroes: already 1024x1920');
    expect(second.stdout).toContain('portraits: already 960x192');
    expect(second.stdout).toContain('icons: already 1024x1024');
    const after = [heroPath, portraitPath, iconPath].map((file) => readFileSync(file));
    for (const [index, bytes] of after.entries()) expect(bytes.equals(before[index]!)).toBe(true);
  });

  it('leaves the committed painted heroes.webp untouched because it is already 1024x1920 (#56)', async () => {
    const committedPath = path.resolve('public/art/sprites/heroes.webp');
    const before = readFileSync(committedPath);
    expect(imageSize(committedPath)).toEqual({ width: 1024, height: 1920 });

    const src = tempDir('ui-sprites-painted-heroes');
    const out = tempDir('ui-sprites-painted-heroes-out');
    for (const sheet of Object.values(BOOT_SPRITESHEETS)) {
      mkdirSync(path.dirname(path.join(src, sheet.url)), { recursive: true });
      mkdirSync(path.dirname(path.join(out, sheet.url)), { recursive: true });
      copyFileSync(path.resolve('public', sheet.url), path.join(src, sheet.url));
      copyFileSync(path.resolve('public', sheet.url), path.join(out, sheet.url));
    }

    const result = runTool(['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('heroes: already 1024x1920');
    expect(readFileSync(path.join(out, 'art/sprites/heroes.webp')).equals(before)).toBe(true);
    expect(readFileSync(committedPath).equals(before)).toBe(true);
  });

  it('reproduces the remaining temporary committed WebP assets byte-for-byte from legacy inputs through upscaleSheet', async () => {
    const src = tempDir('ui-sprites-committed-legacy');
    const out = tempDir('ui-sprites-committed');
    await writeLegacySheet(src, legacySheets[0]!);
    for (const sheet of legacySheets.slice(1)) await writeLegacyFromCommitted(src, sheet);
    expect(imageSize(path.join(src, legacySheets[0]!.rel))).toEqual({ width: 64, height: 120 });
    const result = runTool(['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('heroes: 1024x1920');
    expect(result.stdout).toContain('portraits: 960x192');
    expect(result.stdout).toContain('icons: 1024x1024');
    for (const legacy of legacySheets) {
      const outPath = path.join(out, legacy.rel);
      const produced = readFileSync(outPath);
      const sheet = UI_SHEETS.find((entry) => entry.name === legacy.name)!;
      const direct = await upscaleSheet(readFileSync(path.join(src, legacy.rel)), sheet);
      expect(produced.equals(direct.buffer), `${legacy.rel} upscaleSheet`).toBe(true);
      if (legacy.name === 'heroes') {
        expect(imageSize(outPath)).toEqual({ width: 1024, height: 1920 });
        continue;
      }
      const committed = readFileSync(path.resolve('public', legacy.rel));
      expect(produced.equals(committed), legacy.rel).toBe(true);
    }
  });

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
