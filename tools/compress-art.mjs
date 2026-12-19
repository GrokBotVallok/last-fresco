#!/usr/bin/env node
/**
 * Art compression tool (issue #63, план-х16.md «Загрузка и память»).
 *
 * Converts PNG art under `public/` to WebP so the prototype ships much
 * smaller files (the pixel-art prototype sheet shrinks from ~104 KB of PNG
 * to ~24 KB of lossless WebP). Lossless WebP keeps exact pixels for tests
 * and palette art; pass `--quality <1..100>` for future painted art (#57)
 * where lossy compression is appropriate.
 *
 * The Pages workflow never runs this tool: WebP files are committed to the
 * repository, and `gen:audio` still writes only audio.
 */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_SRC = path.join(repoRoot, 'public');
export const DEFAULT_OUT = path.join(repoRoot, 'public');

/** WebP encoder effort (0..6); 4 trades a little size for faster runs. */
const WEBP_EFFORT = 4;
/** Default lossy quality for painted art when `--quality` is passed. */
export const DEFAULT_LOSSY_QUALITY = 82;
const MIN_QUALITY = 1;
const MAX_QUALITY = 100;

function collectPngs(dir, base = dir, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectPngs(full, base, found);
    else if (entry.name.toLowerCase().endsWith('.png')) found.push(path.relative(base, full));
  }
  return found;
}

function parseQuality(value) {
  const quality = Number(value);
  if (!Number.isInteger(quality) || quality < MIN_QUALITY || quality > MAX_QUALITY) {
    throw new Error(`--quality expects an integer ${MIN_QUALITY}..${MAX_QUALITY}, got: ${value}`);
  }
  return quality;
}

/**
 * Converts every PNG found under `src` to WebP under `out`, mirroring the
 * relative path and replacing the `.png` extension with `.webp`.
 * `quality: null` (default) uses lossless WebP; `deleteSource` removes the
 * PNG once its WebP has been written.
 */
export async function compressArt({
  src = DEFAULT_SRC,
  out = DEFAULT_OUT,
  quality = null,
  deleteSource = false,
} = {}) {
  const converted = [];
  for (const relative of collectPngs(src)) {
    const source = path.join(src, relative);
    const target = path.join(out, relative.replace(/\.png$/i, '.webp'));
    mkdirSync(path.dirname(target), { recursive: true });
    const pipeline = sharp(source);
    const encoded =
      quality === null
        ? pipeline.webp({ lossless: true, effort: WEBP_EFFORT })
        : pipeline.webp({ quality, effort: WEBP_EFFORT });
    await encoded.toFile(target);
    if (deleteSource && path.resolve(source) !== path.resolve(target)) rmSync(source);
    converted.push({
      source: relative.split(path.sep).join('/'),
      target: path.relative(out, target).split(path.sep).join('/'),
    });
  }
  return converted;
}

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${name} requires a value`);
  return value;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const src = path.resolve(argValue('--src', DEFAULT_SRC));
    const out = path.resolve(argValue('--out', DEFAULT_OUT));
    const qualityArg = argValue('--quality', null);
    const quality = qualityArg === null ? null : parseQuality(qualityArg);
    const deleteSource = process.argv.includes('--delete-source');
    const converted = await compressArt({ src, out, quality, deleteSource });
    for (const { source, target } of converted) {
      console.log(`${source} -> ${target}${quality === null ? ' (lossless)' : ` (quality ${quality})`}`);
    }
    console.log(`art compressed: ${converted.length} file(s) to WebP`);
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
