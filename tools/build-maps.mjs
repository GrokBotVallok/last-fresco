import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeMapTmj } from './lib/maps.mjs';

/**
 * Map generator entry point: content-src/maps/*.json -> public/maps/*.tmj.
 *
 * It only builds maps described by content-src. The old slice maps
 * (hall/corridor/gallery/study/atelier, 24x16) are intentionally not
 * generated anymore.
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_OUT = path.join(repoRoot, 'public');
export const DEFAULT_SRC = path.join(repoRoot, 'content-src', 'maps');

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? path.resolve(process.argv[index + 1]) : fallback;
}

export function generateMaps({ root = DEFAULT_OUT, srcDir = DEFAULT_SRC } = {}) {
  if (!existsSync(srcDir)) return [];
  const files = readdirSync(srcDir)
    .filter((file) => file.endsWith('.json'))
    .sort();
  const written = [];
  for (const file of files) {
    const source = JSON.parse(readFileSync(path.join(srcDir, file), 'utf8'));
    if (!source.id) source.id = path.basename(file, '.json');
    const outFile = writeMapTmj(source, root);
    written.push(path.relative(root, outFile).split(path.sep).join('/'));
  }
  return written;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const written = generateMaps({
    root: argValue('--out', DEFAULT_OUT),
    srcDir: argValue('--src', DEFAULT_SRC),
  });
  if (written.length === 0) console.log('maps written: 0 (content-src/maps is empty or missing)');
  else console.log(`maps written: ${written.length} (${written.join(', ')})`);
}
