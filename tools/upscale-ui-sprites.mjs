/**
 * Temporary x16/x4 UI spritesheet upscaler (issue #70, WebP output since #63).
 *
 * BootScene slices `heroes.webp` into 256x384 frames (12 pose/direction columns x
 * 5 hero rows, 3072x1920; #82), `portraits.webp` into 192x192 frames (5 heroes x
 * 3 expressions, 960x576, #61) and `icons.webp` into 256x256 frames (2D grid, #59). The committed prototype
 * art still uses the old 480x270 density (heroes 64x120, portraits 5 x 32x40,
 * icons 13 x 16x16), so Phaser would get zero frames (#53).
 *
 * This tool deterministically upscales each frame with nearest-neighbour,
 * repacks the frames into the target grid and writes lossless WebP through
 * sharp. Sheet grids, base frame sizes and ×16/×4 scales are read from the
 * shared `src/uiSpritesheets.json` (PLAN.md §1.3), which also feeds
 * `src/core/constants.ts` and `src/bootConfig.ts`; origins: legacy 480×270 art
 * (#70), план-х16.md «Мир, ×16» / «Экран, ×4», #56/#59/#61. Painted art from
 * #56/#59/#61 will replace the output; an already target-sized sheet is left
 * untouched, so repeated runs produce an empty `git diff`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_ROOT = path.join(repoRoot, 'public');

/** Shared with src/core/constants.ts and src/bootConfig.ts (PLAN.md §1.3). */
const UI_SPRITESHEET_CONFIG = JSON.parse(
  readFileSync(path.join(repoRoot, 'src', 'uiSpritesheets.json'), 'utf8'),
);

const SCALES = {
  world: UI_SPRITESHEET_CONFIG.worldScale,
  screen: UI_SPRITESHEET_CONFIG.screenScale,
};

/** WebP encoder effort (0..6); keeps the lossless output deterministic. */
const WEBP_EFFORT = 4;

/** Single source->target sheet contract derived from the shared config. */
export const UI_SHEETS = Object.entries(UI_SPRITESHEET_CONFIG.sheets).map(([name, sheet]) => {
  const scale = SCALES[sheet.targetScale];
  if (!scale) throw new Error(`${name}: unknown targetScale ${sheet.targetScale}`);
  return {
    name,
    url: sheet.url,
    sourceColumns: sheet.sourceColumns,
    sourceRows: sheet.sourceRows,
    sourceFrameW: sheet.sourceFrameW,
    sourceFrameH: sheet.sourceFrameH,
    targetColumns: sheet.targetColumns,
    targetRows: sheet.targetRows,
    targetFrameW: sheet.targetBaseFrameW * scale,
    targetFrameH: sheet.targetBaseFrameH * scale,
  };
});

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
  // When columns line up (portraits 5x1 -> 5x3), the target grid keeps the
  // column layout and repeats missing source rows (portraits #61: normal fills
  // scared/hurt rows until painted art replaces them). Heroes expand 4 idle
  // direction columns into 12 pose columns by repeating idle into step A/B
  // (#82 fallback). Flat strips with a different column count (icons 13x1 ->
  // 4x4) are repacked row-major.
  const heroPoseExpand =
    sheet.name === 'heroes' &&
    sheet.sourceRows === sheet.targetRows &&
    sheet.targetColumns % sheet.sourceColumns === 0 &&
    sheet.targetColumns !== sheet.sourceColumns;
  const rowLayout = sheet.sourceColumns === sheet.targetColumns || heroPoseExpand;
  const sourceFrames = sheet.sourceColumns * sheet.sourceRows;
  const frames = rowLayout
    ? sheet.targetColumns * sheet.targetRows
    : Math.min(sourceFrames, sheet.targetColumns * sheet.targetRows);
  for (let frame = 0; frame < frames; frame += 1) {
    const dstColumn = frame % sheet.targetColumns;
    const dstRow = Math.floor(frame / sheet.targetColumns);
    const srcColumn = heroPoseExpand
      ? dstColumn % sheet.sourceColumns
      : rowLayout
        ? dstColumn
        : frame % sheet.sourceColumns;
    const srcRow = rowLayout
      ? dstRow % sheet.sourceRows
      : Math.floor(frame / sheet.sourceColumns);
    const srcX = srcColumn * sheet.sourceFrameW;
    const srcY = srcRow * sheet.sourceFrameH;
    const dstX = dstColumn * sheet.targetFrameW;
    const dstY = dstRow * sheet.targetFrameH;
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
