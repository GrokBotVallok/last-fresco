#!/usr/bin/env node
/**
 * Issue #49: battle enemy sources must be 256×256 and the boss 320×320.
 * Upscales the 64×64 / 80×80 prototype sprites ×4 with nearest-neighbour so
 * the WebP sources (#63) match the on-screen display sizes (plan-х16.md ×16/×4).
 * Idempotent: files already at their target size are left untouched, so the
 * committed painted sprites (#60) are never overwritten. `--src` / `--out`
 * redirect the input and output directories (default: public/art/sprites).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const DEFAULT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'art',
  'sprites',
);
const SCALE = 4;
/** WebP encoder effort (0..6); keeps the lossless output deterministic. */
const WEBP_EFFORT = 4;

const SPRITES = [
  { file: 'wet_shadow.webp', target: 64 * SCALE },
  { file: 'mold_rat.webp', target: 64 * SCALE },
  { file: 'rag_doll.webp', target: 64 * SCALE },
  { file: 'boss_butler.webp', target: 80 * SCALE },
  { file: 'wall_crawler.webp', target: 64 * SCALE },
  { file: 'garden_scarecrow.webp', target: 64 * SCALE },
  { file: 'boss_damp.webp', target: 80 * SCALE },
  { file: 'knight_mannequin.webp', target: 64 * SCALE },
  { file: 'boss_keeper.webp', target: 80 * SCALE },
  { file: 'boss_seversky.webp', target: 80 * SCALE },
];

/** Returns a sharp pipeline that upscales `input` to target×target with nearest-neighbour. */
export function upscaleNearest(input, target) {
  return sharp(input)
    .resize(target, target, { kernel: 'nearest' })
    .webp({ lossless: true, effort: WEBP_EFFORT });
}

async function sizeOf(file) {
  const meta = await sharp(readFileSync(file)).metadata();
  return { width: meta.width ?? 0, height: meta.height ?? 0 };
}

/** Processes every battle sprite from `src` into `out` (defaults to public/art/sprites). */
export async function upscaleBattleSprites({ src = DEFAULT_DIR, out = DEFAULT_DIR } = {}) {
  const results = [];
  for (const { file, target } of SPRITES) {
    const sourcePath = path.join(src, file);
    const outputPath = path.join(out, file);
    if (existsSync(outputPath)) {
      const existing = await sizeOf(outputPath);
      if (existing.width === target && existing.height === target) {
        results.push({ file, target, status: 'skipped', ...existing });
        continue;
      }
    }
    const input = readFileSync(sourcePath);
    const meta = await sharp(input).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width === target && height === target) {
      if (path.resolve(sourcePath) !== path.resolve(outputPath)) {
        mkdirSync(path.dirname(outputPath), { recursive: true });
        copyFileSync(sourcePath, outputPath);
      }
      results.push({ file, target, status: 'skipped', width, height });
      continue;
    }
    if (width * SCALE !== target || height * SCALE !== target) {
      throw new Error(`${file}: expected ${target / SCALE}x${target / SCALE} source, got ${width}x${height}`);
    }
    const encoded = await upscaleNearest(input, target).toBuffer();
    mkdirSync(path.dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, encoded);
    results.push({ file, target, status: 'upscaled', width, height });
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
    const src = argValue('--src', DEFAULT_DIR);
    const out = argValue('--out', DEFAULT_DIR);
    const results = await upscaleBattleSprites({ src, out });
    for (const result of results) {
      if (result.status === 'skipped') {
        console.log(`${result.file}: already ${result.target}x${result.target}`);
      } else {
        console.log(
          `${result.file}: ${result.width}x${result.height} -> ${result.target}x${result.target} (nearest x${SCALE}, WebP lossless)`,
        );
      }
    }
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
