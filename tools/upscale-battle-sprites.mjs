#!/usr/bin/env node
/**
 * Issue #49: battle enemy sources must be 256×256 and the boss 320×320.
 * Upscales the 64×64 / 80×80 prototype sprites ×4 with nearest-neighbour so
 * the WebP sources (#63) match the on-screen display sizes (plan-х16.md ×16/×4).
 * Idempotent: files already at their target size are left untouched.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SPRITES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'art', 'sprites');
const SCALE = 4;
/** WebP encoder effort (0..6); keeps the lossless output deterministic. */
const WEBP_EFFORT = 4;

const SPRITES = [
  { file: 'wet_shadow.webp', target: 64 * SCALE },
  { file: 'mold_rat.webp', target: 64 * SCALE },
  { file: 'rag_doll.webp', target: 64 * SCALE },
  { file: 'boss_butler.webp', target: 80 * SCALE },
];

/** Returns a sharp pipeline that upscales `input` to target×target with nearest-neighbour. */
export function upscaleNearest(input, target) {
  return sharp(input)
    .resize(target, target, { kernel: 'nearest' })
    .webp({ lossless: true, effort: WEBP_EFFORT });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  for (const { file, target } of SPRITES) {
    const sourcePath = path.join(SPRITES_DIR, file);
    const input = readFileSync(sourcePath);
    const meta = await sharp(input).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width === target && height === target) {
      console.log(`${file}: already ${target}x${target}`);
      continue;
    }
    if (width * SCALE !== target || height * SCALE !== target) {
      throw new Error(`${file}: expected ${target / SCALE}x${target / SCALE} source, got ${width}x${height}`);
    }
    const encoded = await upscaleNearest(input, target).toBuffer();
    writeFileSync(sourcePath, encoded);
    console.log(`${file}: ${width}x${height} -> ${target}x${target} (nearest x${SCALE}, WebP lossless)`);
  }
}
