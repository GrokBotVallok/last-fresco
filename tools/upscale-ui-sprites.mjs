#!/usr/bin/env node
/**
 * Temporary x16/x4 UI spritesheet upscaler (issue #70, WebP output since #63).
 *
 * BootScene slices `heroes.webp` into 256x384 frames (4 direction columns x
 * 5 hero rows, 1024x1920), `portraits.webp` into 192x192 frames and
 * `icons.webp` into 256x256 frames (2D grid, #59). The committed prototype
 * art still uses the old 480x270 density (heroes 64x120, portraits 5 x 32x40,
 * icons 13 x 16x16), so Phaser would get zero frames (#53).
 *
 * This tool deterministically upscales each frame with nearest-neighbour,
 * repacks the frames into the target grid and writes lossless WebP through
 * sharp, mirroring `src/bootConfig.ts` constants (#53). Painted art from
 * #56/#59/#61 will replace the output; an already target-sized sheet is left
 * untouched, so repeated runs produce an empty `git diff`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_ROOT = path.join(repoRoot, 'public');

/** Mirrors src/core/constants.ts and src/bootConfig.ts (#53). */
const WORLD_SCALE = 16;
const SCREEN_SCALE = 4;
const BASE_HERO_FRAME_W = 16;
const BASE_HERO_FRAME_H = 24;
const HERO_COLUMNS = 4;
const HERO_ROWS = 5;
const HERO_FRAME_W = BASE_HERO_FRAME_W * WORLD_SCALE;
const HERO_FRAME_H = BASE_HERO_FRAME_H * WORLD_SCALE;

/** Legacy portrait sheet: 5 heroes in a row, 32x40 per frame (PLAN.md, #61). */
const BASE_PORTRAIT_FRAME_W = 32;
const BASE_PORTRAIT_FRAME_H = 40;
const PORTRAIT_COLUMNS = 5;
const PORTRAIT_ROWS = 1;
const PORTRAIT_FRAME_BASE = 48;
const PORTRAIT_FRAME_SIZE = PORTRAIT_FRAME_BASE * SCREEN_SCALE;

/** Legacy icon strip: 13 icons of 16x16; target 2D grid 4x4 (#59, #70). */
const BASE_ICON_FRAME = 16;
const ICON_FRAME_SIZE = BASE_ICON_FRAME * WORLD_SCALE;
const ICON_COUNT = 13;
const ICON_COLUMNS = 4;
const ICON_ROWS = Math.ceil(ICON_COUNT / ICON_COLUMNS);

/** WebP encoder effort (0..6); keeps the lossless output deterministic. */
const WEBP_EFFORT = 4;

/** Single source->target sheet contract. */
export const UI_SHEETS = [
  {
    name: 'heroes',
    url: 'art/sprites/heroes.webp',
    sourceColumns: HERO_COLUMNS,
    sourceRows: HERO_ROWS,
    sourceFrameW: BASE_HERO_FRAME_W,
    sourceFrameH: BASE_HERO_FRAME_H,
    targetColumns: HERO_COLUMNS,
    targetRows: HERO_ROWS,
    targetFrameW: HERO_FRAME_W,
    targetFrameH: HERO_FRAME_H,
  },
  {
    name: 'portraits',
    url: 'art/portraits.webp',
    sourceColumns: PORTRAIT_COLUMNS,
    sourceRows: PORTRAIT_ROWS,
    sourceFrameW: BASE_PORTRAIT_FRAME_W,
    sourceFrameH: BASE_PORTRAIT_FRAME_H,
    targetColumns: PORTRAIT_COLUMNS,
    targetRows: PORTRAIT_ROWS,
    targetFrameW: PORTRAIT_FRAME_SIZE,
    targetFrameH: PORTRAIT_FRAME_SIZE,
  },
  {
    name: 'icons',
    url: 'art/icons.webp',
    sourceColumns: ICON_COUNT,
    sourceRows: 1,
    sourceFrameW: BASE_ICON_FRAME,
    sourceFrameH: BASE_ICON_FRAME,
    targetColumns: ICON_COLUMNS,
    targetRows: ICON_ROWS,
    targetFrameW: ICON_FRAME_SIZE,
    targetFrameH: ICON_FRAME_SIZE,
  },
];

/** Target sheet size derived from the target frame grid. */
export function targetSize(sheet) {
  return {
    width: sheet.targetColumns * sheet.targetFrameW,
    height: sheet.targetRows * sheet.targetFrameH,
  };
}

/** Source sheet size derived from the legacy source frame grid. */
export function sourceSize(sheet) {
  return {
    width: sheet.sourceColumns * sheet.sourceFrameW,
    height: sheet.sourceRows * sheet.sourceFrameH,
  };
}

function copyPixel(src, srcW, sx, sy, dst, dstW, dx, dy) {
  const si = (sy * srcW + sx) * 4;
  const di = (dy * dstW + dx) * 4;
  dst[di] = src[si];
  dst[di + 1] = src[si + 1];
  dst[di + 2] = src[si + 2];
  dst[di + 3] = src[si + 3];
}

/**
 * Deterministically upscales every frame of `input` with nearest-neighbour and
 * repacks them row-major into the target grid, returning a lossless WebP buffer.
 */
export async function upscaleSheet(input, sheet) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const expected = sourceSize(sheet);
  if (info.width !== expected.width || info.height !== expected.height) {
    throw new Error(
      `${sheet.name}: expected ${expected.width}x${expected.height} source, got ${info.width}x${info.height}`,
    );
  }
  const target = targetSize(sheet);
  const out = Buffer.alloc(target.width * target.height * 4);
  const frames = sheet.sourceColumns * sheet.sourceRows;
  for (let frame = 0; frame < frames; frame += 1) {
    const srcX = (frame % sheet.sourceColumns) * sheet.sourceFrameW;
    const srcY = Math.floor(frame / sheet.sourceColumns) * sheet.sourceFrameH;
    const dstX = (frame % sheet.targetColumns) * sheet.targetFrameW;
    const dstY = Math.floor(frame / sheet.targetColumns) * sheet.targetFrameH;
    for (let y = 0; y < sheet.targetFrameH; y += 1) {
      const sy = srcY + Math.min(sheet.sourceFrameH - 1, Math.floor((y * sheet.sourceFrameH) / sheet.targetFrameH));
      for (let x = 0; x < sheet.targetFrameW; x += 1) {
        const sx = srcX + Math.min(sheet.sourceFrameW - 1, Math.floor((x * sheet.sourceFrameW) / sheet.targetFrameW));
        copyPixel(data, info.width, sx, sy, out, target.width, dstX + x, dstY + y);
      }
    }
  }
  const buffer = await sharp(out, {
    raw: { width: target.width, height: target.height, channels: 4 },
  })
    .webp({ lossless: true, effort: WEBP_EFFORT })
    .toBuffer();
  return { buffer, ...target };
}

async function hasTargetSize(file, sheet) {
  if (!existsSync(file)) return false;
  // Read through a Buffer: sharp's filename loader keeps a handle open on Windows.
  const meta = await sharp(readFileSync(file)).metadata();
  const target = targetSize(sheet);
  return meta.width === target.width && meta.height === target.height;
}

/** Processes every UI sheet from `src` root into `out` root (defaults to public/). */
export async function upscaleUiSprites({ src = DEFAULT_ROOT, out = DEFAULT_ROOT } = {}) {
  const results = [];
  for (const sheet of UI_SHEETS) {
    const sourcePath = path.join(src, sheet.url);
    const outputPath = path.join(out, sheet.url);
    const target = targetSize(sheet);
    if (await hasTargetSize(outputPath, sheet)) {
      results.push({ ...sheet, status: 'skipped', ...target });
      continue;
    }
    const input = readFileSync(sourcePath);
    if (await hasTargetSize(sourcePath, sheet)) {
      if (path.resolve(sourcePath) !== path.resolve(outputPath)) {
        mkdirSync(path.dirname(outputPath), { recursive: true });
        writeFileSync(outputPath, input);
      }
      results.push({ ...sheet, status: 'copied', ...target });
      continue;
    }
    const built = await upscaleSheet(input, sheet);
    mkdirSync(path.dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, built.buffer);
    results.push({ ...sheet, status: 'upscaled', width: built.width, height: built.height });
  }
  return results;
}

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${name} requires a value`);
  return path.resolve(value);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const src = argValue('--src', DEFAULT_ROOT);
    const out = argValue('--out', DEFAULT_ROOT);
    const results = await upscaleUiSprites({ src, out });
    for (const result of results) {
      if (result.status === 'upscaled') {
        console.log(`${result.name}: ${result.width}x${result.height} (nearest, WebP lossless)`);
      } else {
        console.log(`${result.name}: already ${result.width}x${result.height} (${result.status})`);
      }
    }
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
