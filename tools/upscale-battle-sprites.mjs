#!/usr/bin/env node
/**
 * Issue #49: battle enemy sources must be 256×256 and the boss 320×320.
 * Upscales the 64×64 / 80×80 prototype sprites ×4 with nearest-neighbour so
 * the PNG sources match the on-screen display sizes (plan-х16.md ×16/×4).
 * Idempotent: files already at their target size are left untouched.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, readPng } from './lib/image.mjs';

const SPRITES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'art', 'sprites');
const SCALE = 4;

const SPRITES = [
  { file: 'wet_shadow.png', target: 64 * SCALE },
  { file: 'mold_rat.png', target: 64 * SCALE },
  { file: 'rag_doll.png', target: 64 * SCALE },
  { file: 'boss_butler.png', target: 80 * SCALE },
];

function upscaleNearest(src, scale) {
  const out = new Img(src.w * scale, src.h * scale);
  for (let y = 0; y < src.h; y += 1) {
    for (let x = 0; x < src.w; x += 1) {
      const from = (y * src.w + x) * 4;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const to = ((y * scale + dy) * out.w + (x * scale + dx)) * 4;
          src.data.copy(out.data, to, from, from + 4);
        }
      }
    }
  }
  return out;
}

for (const { file, target } of SPRITES) {
  const sourcePath = path.join(SPRITES_DIR, file);
  const src = readPng(sourcePath);
  if (src.w === target && src.h === target) {
    console.log(`${file}: already ${target}x${target}`);
    continue;
  }
  if (src.w * SCALE !== target || src.h * SCALE !== target) {
    throw new Error(`${file}: expected ${target / SCALE}x${target / SCALE} source, got ${src.w}x${src.h}`);
  }
  upscaleNearest(src, SCALE).save(sourcePath);
  console.log(`${file}: ${src.w}x${src.h} -> ${target}x${target} (nearest x${SCALE})`);
}
