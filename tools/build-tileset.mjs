#!/usr/bin/env node
/**
 * Painted mansion tileset builder (issue #57, WebP output since #63).
 *
 * Source: `content-src/tilesets/mansion-16.png` — 128x64 px = 8x4 logical tiles
 * of 16 px (tile 11 = wardrobe `C`, tile 8 = service window `W`). The builder
 * paints every tile at WORLD_SCALE = 16 (256x256 px):
 *   - Catmull-Rom bicubic resample (soft painted gradients instead of hard blocks);
 *   - deterministic periodic brush/grain noise in the DESIGN.md warm palette, so a
 *     repeated tile keeps continuous texture across its own edges;
 *   - 2 px edge gutter (`TILESET_MARGIN` around the sheet, `TILESET_SPACING`
 *     between tiles) filled with duplicated edge pixels, so linear filtering never
 *     blends a tile edge with a foreign tile or transparency (zero seams).
 *
 * Sheet size follows Phaser's `Tileset.updateTileData` grid formula:
 *   width  = margin*2 + columns*tile + (columns-1)*spacing = 2066
 *   height = margin*2 + rows*tile    + (rows-1)*spacing    = 1034
 * Mirrors `src/core/tilemapConfig.ts` and `tools/lib/maps.mjs`; encoded as
 * lossless WebP (deterministic bytes). This tool never runs in the Pages
 * workflow; `npm run build:tileset` writes `public/tilesets/mansion.webp`.
 * A hand-painted replacement (#57) must keep the same layout. An already
 * target-sized sheet is left untouched so the generator cannot overwrite
 * committed painted art.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Img, readPng } from './lib/image.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_SRC = path.join(repoRoot, 'content-src', 'tilesets', 'mansion-16.png');
export const DEFAULT_OUT = path.join(repoRoot, 'public', 'tilesets', 'mansion.webp');

/** Mirrors src/core/constants.ts: logical TILE and x16 world scale. */
const BASE_TILE = 16;
const WORLD_SCALE = 16;
export const TILESET_TILE = BASE_TILE * WORLD_SCALE;
/** Logical sheet grid: 32 tiles (8 columns x 4 rows) as in tools/lib/maps.mjs. */
export const TILESET_COLUMNS = 8;
export const TILESET_ROWS = 4;
/** Edge gutter in sheet px: duplicated edge pixels (issue #57). */
export const TILESET_MARGIN = 2;
export const TILESET_SPACING = 2;
export const TILESET_IMAGE_WIDTH =
  TILESET_COLUMNS * TILESET_TILE + (TILESET_COLUMNS - 1) * TILESET_SPACING + TILESET_MARGIN * 2;
export const TILESET_IMAGE_HEIGHT =
  TILESET_ROWS * TILESET_TILE + (TILESET_ROWS - 1) * TILESET_SPACING + TILESET_MARGIN * 2;
/** WebP encoder effort (0..6); 4 trades a little size for faster runs. */
const WEBP_EFFORT = 4;

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? path.resolve(process.argv[index + 1]) : fallback;
}

function clampByte(value) {
  return value < 0 ? 0 : value > 255 ? 255 : Math.round(value);
}

/** Catmull-Rom (a = -0.5) weights for the four taps at fractional offset t. */
function catmullRom(t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    -0.5 * t3 + t2 - 0.5 * t,
    1.5 * t3 - 2.5 * t2 + 1,
    -1.5 * t3 + 2 * t2 + 0.5 * t,
    0.5 * t3 - 0.5 * t2,
  ];
}

/** Precomputes tap indices/weights for a centre-aligned x16 resample of one axis. */
function axisTaps() {
  const taps = [];
  for (let out = 0; out < TILESET_TILE; out += 1) {
    const u = (out + 0.5) / WORLD_SCALE - 0.5;
    const base = Math.floor(u);
    const weights = catmullRom(u - base);
    const indices = [-1, 0, 1, 2].map((offset) => Math.min(BASE_TILE - 1, Math.max(0, base + offset)));
    taps.push({ indices, weights });
  }
  return taps;
}

const TAPS = axisTaps();

function hash01(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Smooth value noise that wraps at the period, so it tiles across repeated 256 px tiles. */
function periodicNoise(nx, ny, periodX, periodY, seed) {
  const gx = nx * periodX;
  const gy = ny * periodY;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % periodX) + periodX) % periodX;
  const iy0 = ((y0 % periodY) + periodY) % periodY;
  const ix1 = (ix0 + 1) % periodX;
  const iy1 = (iy0 + 1) % periodY;
  const top = hash01(ix0, iy0, seed) + (hash01(ix1, iy0, seed) - hash01(ix0, iy0, seed)) * sx;
  const bottom = hash01(ix0, iy1, seed) + (hash01(ix1, iy1, seed) - hash01(ix0, iy1, seed)) * sx;
  return top + (bottom - top) * sy;
}

/**
 * Paints one logical tile to a TILESET_TILE² RGBA buffer: bicubic x16 upscale
 * followed by a deterministic brush/grain pass in the warm mansion palette.
 */
function paintTile(source, tileIndex) {
  const startX = (tileIndex % TILESET_COLUMNS) * BASE_TILE;
  const startY = Math.floor(tileIndex / TILESET_COLUMNS) * BASE_TILE;

  // Horizontal pass: 16 source rows -> 256 columns.
  const horizontal = new Float32Array(BASE_TILE * TILESET_TILE * 4);
  for (let y = 0; y < BASE_TILE; y += 1) {
    const row = (startY + y) * source.w + startX;
    for (let x = 0; x < TILESET_TILE; x += 1) {
      const tap = TAPS[x];
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < 4; k += 1) {
        const si = (row + tap.indices[k]) * 4;
        const w = tap.weights[k];
        r += source.data[si] * w;
        g += source.data[si + 1] * w;
        b += source.data[si + 2] * w;
        a += source.data[si + 3] * w;
      }
      const di = (y * TILESET_TILE + x) * 4;
      horizontal[di] = r;
      horizontal[di + 1] = g;
      horizontal[di + 2] = b;
      horizontal[di + 3] = a;
    }
  }

  // Vertical pass: base painted gradients.
  const base = new Float32Array(TILESET_TILE * TILESET_TILE * 4);
  for (let y = 0; y < TILESET_TILE; y += 1) {
    const tap = TAPS[y];
    for (let x = 0; x < TILESET_TILE; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < 4; k += 1) {
        const si = (tap.indices[k] * TILESET_TILE + x) * 4;
        const w = tap.weights[k];
        r += horizontal[si] * w;
        g += horizontal[si + 1] * w;
        b += horizontal[si + 2] * w;
        a += horizontal[si + 3] * w;
      }
      const di = (y * TILESET_TILE + x) * 4;
      base[di] = r;
      base[di + 1] = g;
      base[di + 2] = b;
      base[di + 3] = a;
    }
  }

  // Unsharp mask restores crisp painted contours on the soft bicubic base.
  const blurred = boxBlur(base, TILESET_TILE, TILESET_TILE, 2);
  const out = new Float32Array(TILESET_TILE * TILESET_TILE * 4);
  const seed = tileIndex * 977 + 13;
  const inv = 1 / TILESET_TILE;
  for (let y = 0; y < TILESET_TILE; y += 1) {
    const ny = y * inv;
    for (let x = 0; x < TILESET_TILE; x += 1) {
      const nx = x * inv;
      const di = (y * TILESET_TILE + x) * 4;
      const strokes = periodicNoise(nx, ny, 4, 16, seed);
      const dabs = periodicNoise(nx, ny, 5, 5, seed + 1);
      const grain = periodicNoise(nx, ny, 16, 16, seed + 2);
      const warmth = (periodicNoise(nx, ny, 3, 12, seed + 3) - 0.5) * 6;
      const factor = 1 + (strokes - 0.5) * 0.1 + (dabs - 0.5) * 0.06 + (grain - 0.5) * 0.05;
      for (let c = 0; c < 3; c += 1) {
        const sharpened = base[di + c] + (base[di + c] - blurred[di + c]) * 0.75;
        const value = sharpened * factor + warmth * (c === 0 ? 1 : c === 1 ? 0.4 : -1);
        // 5-bit channel quantisation keeps the lossless WebP sheet compact.
        out[di + c] = clampByte(Math.round(clampByte(value) / 8) * 8);
      }
      out[di + 3] = clampByte(base[di + 3]);
    }
  }
  return out;
}

/** Separable box blur on an RGBA float buffer (edge-clamped), used by the unsharp mask. */
function boxBlur(src, width, height, radius) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const span = radius * 2 + 1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let c = 0; c < 4; c += 1) {
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) {
          const sx = Math.min(width - 1, Math.max(0, x + k));
          sum += src[(y * width + sx) * 4 + c];
        }
        tmp[(y * width + x) * 4 + c] = sum / span;
      }
    }
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let c = 0; c < 4; c += 1) {
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) {
          const sy = Math.min(height - 1, Math.max(0, y + k));
          sum += tmp[(sy * width + x) * 4 + c];
        }
        out[(y * width + x) * 4 + c] = sum / span;
      }
    }
  }
  return out;
}

/**
 * Maps a sheet coordinate to (tile index, local pixel) with the edge gutter
 * replicated: outer margins clamp to the edge tile, inner spacing splits into
 * the left/top edge duplicate (first half) and next tile's first column (second half).
 */
function sheetCoord(coord, count) {
  const step = TILESET_TILE + TILESET_SPACING;
  if (coord < TILESET_MARGIN) return { index: 0, local: 0 };
  const lastLocal = TILESET_MARGIN + (count - 1) * step + TILESET_TILE - 1;
  if (coord > lastLocal) return { index: count - 1, local: TILESET_TILE - 1 };
  const offset = coord - TILESET_MARGIN;
  const index = Math.floor(offset / step);
  const within = offset - index * step;
  if (within < TILESET_TILE) return { index, local: within };
  const gap = within - TILESET_TILE;
  if (gap * 2 < TILESET_SPACING) return { index, local: TILESET_TILE - 1 };
  return { index: Math.min(index + 1, count - 1), local: 0 };
}

export async function upscaleTileset({ src = DEFAULT_SRC, out = DEFAULT_OUT } = {}) {
  if (existsSync(out)) {
    const existing = await sharp(readFileSync(out)).metadata();
    if (existing.width === TILESET_IMAGE_WIDTH && existing.height === TILESET_IMAGE_HEIGHT) {
      return {
        skipped: true,
        width: existing.width,
        height: existing.height,
        srcWidth: 0,
        srcHeight: 0,
        margin: TILESET_MARGIN,
        spacing: TILESET_SPACING,
        bytes: 0,
      };
    }
  }
  const source = readPng(readFileSync(src));
  if (source.w % BASE_TILE !== 0 || source.h % BASE_TILE !== 0) {
    throw new Error(`tileset source ${source.w}x${source.h} is not aligned to ${BASE_TILE}px tiles`);
  }
  if (source.w / BASE_TILE !== TILESET_COLUMNS || source.h / BASE_TILE !== TILESET_ROWS) {
    throw new Error(
      `tileset source must be ${TILESET_COLUMNS * BASE_TILE}x${TILESET_ROWS * BASE_TILE} (8x4 tiles of ${BASE_TILE}px)`,
    );
  }
  const tileCount = TILESET_COLUMNS * TILESET_ROWS;
  const painted = [];
  for (let index = 0; index < tileCount; index += 1) painted.push(paintTile(source, index));

  const columns = Array.from({ length: TILESET_IMAGE_WIDTH }, (_, x) => sheetCoord(x, TILESET_COLUMNS));
  const rows = Array.from({ length: TILESET_IMAGE_HEIGHT }, (_, y) => sheetCoord(y, TILESET_ROWS));
  const target = new Img(TILESET_IMAGE_WIDTH, TILESET_IMAGE_HEIGHT);
  for (let y = 0; y < target.h; y += 1) {
    const row = rows[y];
    for (let x = 0; x < target.w; x += 1) {
      const column = columns[x];
      const tile = painted[row.index * TILESET_COLUMNS + column.index];
      const si = (row.local * TILESET_TILE + column.local) * 4;
      const di = (y * target.w + x) * 4;
      target.data[di] = tile[si];
      target.data[di + 1] = tile[si + 1];
      target.data[di + 2] = tile[si + 2];
      target.data[di + 3] = tile[si + 3];
    }
  }

  mkdirSync(path.dirname(out), { recursive: true });
  const webp = await sharp(target.data, {
    raw: { width: target.w, height: target.h, channels: 4 },
  })
    .webp({ lossless: true, effort: WEBP_EFFORT })
    .toBuffer();
  writeFileSync(out, webp);
  return {
    skipped: false,
    width: target.w,
    height: target.h,
    srcWidth: source.w,
    srcHeight: source.h,
    margin: TILESET_MARGIN,
    spacing: TILESET_SPACING,
    bytes: webp.length,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const src = argValue('--src', DEFAULT_SRC);
  const out = argValue('--out', DEFAULT_OUT);
  const result = await upscaleTileset({ src, out });
  if (result.skipped) {
    console.log(`tileset already ${result.width}x${result.height}`);
  } else {
    console.log(
      `tileset written: ${result.width}x${result.height} (from ${result.srcWidth}x${result.srcHeight}, x${WORLD_SCALE}, ` +
        `margin ${result.margin}, spacing ${result.spacing}, WebP lossless, ${result.bytes} B)`,
    );
  }
}
