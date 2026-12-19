#!/usr/bin/env node
/**
 * Temporary x16 tileset upscaler (issue #43, WebP output since #63).
 *
 * The prototype maps keep logical 16 px tile metadata in `.tmj`; the game
 * renders them at WORLD_TILE = 256 px by raising the tile size in memory.
 * Phaser slices the loaded tileset by 256 px, so the committed
 * `mansion.webp` must be 2048x1024 (8x4 tiles of 256 px), upscaled
 * nearest-neighbour from the 128x64 (16 px tiles) source in
 * `content-src/tilesets/mansion-16.png`, then encoded as lossless WebP
 * (exact pixels, ~18× smaller than PNG).
 *
 * This is a separate tool from `gen:audio` (#47): it never runs in the Pages
 * workflow, and painted art (#57) will replace the output manually.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
/** Logical sheet grid: 32 tiles (8 columns x 4 rows) as in tools/lib/maps.mjs. */
const TILESET_COLUMNS = 8;
const EXPECTED_ROWS = 4;
/** WebP encoder effort (0..6); 4 trades a little size for faster runs. */
const WEBP_EFFORT = 4;

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? path.resolve(process.argv[index + 1]) : fallback;
}

export async function upscaleTileset({ src = DEFAULT_SRC, out = DEFAULT_OUT } = {}) {
  const source = readPng(readFileSync(src));
  if (source.w % BASE_TILE !== 0 || source.h % BASE_TILE !== 0) {
    throw new Error(`tileset source ${source.w}x${source.h} is not aligned to ${BASE_TILE}px tiles`);
  }
  if (source.w / BASE_TILE !== TILESET_COLUMNS || source.h / BASE_TILE !== EXPECTED_ROWS) {
    throw new Error(
      `tileset source must be ${TILESET_COLUMNS * BASE_TILE}x${EXPECTED_ROWS * BASE_TILE} (8x4 tiles of ${BASE_TILE}px)`,
    );
  }
  const target = new Img(source.w * WORLD_SCALE, source.h * WORLD_SCALE);
  for (let y = 0; y < target.h; y += 1) {
    const sy = Math.floor(y / WORLD_SCALE);
    for (let x = 0; x < target.w; x += 1) {
      const sx = Math.floor(x / WORLD_SCALE);
      const si = (sy * source.w + sx) * 4;
      const di = (y * target.w + x) * 4;
      target.data[di] = source.data[si];
      target.data[di + 1] = source.data[si + 1];
      target.data[di + 2] = source.data[si + 2];
      target.data[di + 3] = source.data[si + 3];
    }
  }
  mkdirSync(path.dirname(out), { recursive: true });
  const webp = await sharp(target.data, {
    raw: { width: target.w, height: target.h, channels: 4 },
  })
    .webp({ lossless: true, effort: WEBP_EFFORT })
    .toBuffer();
  writeFileSync(out, webp);
  return { width: target.w, height: target.h, srcWidth: source.w, srcHeight: source.h };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const src = argValue('--src', DEFAULT_SRC);
  const out = argValue('--out', DEFAULT_OUT);
  const result = await upscaleTileset({ src, out });
  console.log(
    `tileset written: ${result.width}x${result.height} (from ${result.srcWidth}x${result.srcHeight}, x${WORLD_SCALE}, WebP lossless)`,
  );
}
