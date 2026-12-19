import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOT_SPRITESHEETS } from '../src/bootConfig';
import { loadContent, type ContentDB } from '../src/core/ContentLoader';
import { validateContentDetailed } from '../src/systems/ContentValidate';
import type { ContentMode } from '../src/systems/PrototypeSpec';

export const DEFAULT_CONTENT_ROOT = 'public';

export interface CliOptions {
  root: string;
  help: boolean;
  /** `undefined` means "take `manifest.mode`". */
  mode?: ContentMode;
}

const USAGE = `Usage: tsx tools/validate-content.ts [--root <dir>] [--mode prototype|full] [--prototype]

Validates the content manifest and every file it references under <dir>.

Options:
  --root <dir>         content root directory (default: public)
  --mode <mode>        validation mode: prototype or full (default: manifest.mode)
  --prototype          shorthand for --mode prototype
  -h, --help           show this help
`;

function parseMode(value: string | undefined, flag: string): ContentMode {
  if (value === 'prototype' || value === 'full') return value;
  if (!value) throw new Error(`${flag} requires a mode (prototype|full)`);
  throw new Error(`unknown mode: ${value} (expected prototype|full)`);
}

export function parseArgs(argv: string[]): CliOptions {
  let root = DEFAULT_CONTENT_ROOT;
  let help = false;
  let mode: ContentMode | undefined;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') {
      help = true;
    } else if (arg === '--prototype') {
      mode = 'prototype';
    } else if (arg === '--mode') {
      mode = parseMode(argv[index + 1], '--mode');
      index += 1;
    } else if (arg.startsWith('--mode=')) {
      mode = parseMode(arg.slice('--mode='.length), '--mode');
    } else if (arg === '--root') {
      const value = argv[index + 1];
      if (!value) throw new Error('--root requires a directory');
      root = value;
      index += 1;
    } else if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length);
      if (!value) throw new Error('--root requires a directory');
      root = value;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return mode === undefined ? { root, help } : { root, help, mode };
}

export function formatSummary(content: ContentDB, mode?: ContentMode): string {
  const resolved = mode ?? content.manifest.mode;
  return [
    `content ok: ${content.rooms.length} rooms`,
    `${content.events.length} events`,
    `${content.endings.length} endings`,
    `${content.heroes.length} heroes`,
    `${content.items.length} items`,
    `${content.monsters.length} monsters`,
    `${content.encounters.length} encounter tables`,
    `${content.notes.length} notes`,
    `${content.testSaves.length} test saves`,
    `(mode ${resolved})`,
  ].join(', ');
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP_VP8L_SIGNATURE = 0x2f;
const WEBP_VP8_START_CODE = [0x9d, 0x01, 0x2a] as const;
const WEBP_VP8X_CHUNK_SIZE = 10;
const WEBP_VP8L_CHUNK_SIZE = 5;
const WEBP_VP8_CHUNK_SIZE = 10;
const VP8_DIMENSION_MASK = 0x3fff;
const VP8L_DIMENSION_MASK = 0x3fff;
const VP8L_HEIGHT_SHIFT = 14;
const RIFF_HEADER_SIZE = 12;
const CHUNK_HEADER_SIZE = 8;

/** Reads dimensions from a PNG buffer (IHDR at bytes 16/20). */
export function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Reads dimensions from a WebP buffer (VP8X extended, VP8L lossless or VP8 lossy). */
export function webpSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < RIFF_HEADER_SIZE + CHUNK_HEADER_SIZE) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  let offset = RIFF_HEADER_SIZE;
  while (offset + CHUNK_HEADER_SIZE <= buf.length) {
    const type = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const data = offset + CHUNK_HEADER_SIZE;
    if (data + size > buf.length) return null;
    if (type === 'VP8X' && size >= WEBP_VP8X_CHUNK_SIZE) {
      return { width: buf.readUIntLE(data + 4, 3) + 1, height: buf.readUIntLE(data + 7, 3) + 1 };
    }
    if (type === 'VP8L' && size >= WEBP_VP8L_CHUNK_SIZE && buf[data] === WEBP_VP8L_SIGNATURE) {
      const bits = buf.readUInt32LE(data + 1);
      return {
        width: (bits & VP8L_DIMENSION_MASK) + 1,
        height: ((bits >> VP8L_HEIGHT_SHIFT) & VP8L_DIMENSION_MASK) + 1,
      };
    }
    if (type === 'VP8 ' && size >= WEBP_VP8_CHUNK_SIZE) {
      const start = WEBP_VP8_START_CODE;
      if (buf[data + 3] !== start[0] || buf[data + 4] !== start[1] || buf[data + 5] !== start[2]) return null;
      return {
        width: buf.readUInt16LE(data + 6) & VP8_DIMENSION_MASK,
        height: buf.readUInt16LE(data + 8) & VP8_DIMENSION_MASK,
      };
    }
    offset = data + size + (size % 2);
  }
  return null;
}

/** Reads dimensions of a committed PNG or WebP image file. */
export function imageSize(file: string): { width: number; height: number } | null {
  try {
    const buf = readFileSync(file);
    return pngSize(buf) ?? webpSize(buf);
  } catch {
    return null;
  }
}

/** Checks that every committed BootScene spritesheet slices into whole frames (#70). */
export function validateSpritesheets(rootDir: string): string[] {
  const root = path.resolve(rootDir);
  const errors: string[] = [];
  for (const [key, sheet] of Object.entries(BOOT_SPRITESHEETS)) {
    const size = imageSize(path.join(root, sheet.url));
    if (!size) continue;
    const columns = Math.floor(size.width / sheet.frameWidth);
    const rows = Math.floor(size.height / sheet.frameHeight);
    if (
      size.width % sheet.frameWidth !== 0 ||
      size.height % sheet.frameHeight !== 0 ||
      columns < 1 ||
      rows < 1
    ) {
      errors.push(
        `spritesheet ${key} (${sheet.url}) is ${size.width}x${size.height}, ` +
          `does not slice into ${sheet.frameWidth}x${sheet.frameHeight} frames`,
      );
    }
  }
  return errors;
}

export async function validateAt(
  rootDir: string,
  mode?: ContentMode,
): Promise<{ content: ContentDB; mode: ContentMode; errors: string[] }> {
  const root = path.resolve(rootDir);
  const content = await loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'));
  const result = validateContentDetailed(content, {
    fileExists: (file) => existsSync(path.join(root, file)),
    imageSize: (file) => imageSize(path.join(root, file)),
    mode,
  });
  return {
    content,
    mode: result.mode,
    errors: [...result.errors, ...validateSpritesheets(root)],
  };
}

export async function runCli(argv: string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    console.error(USAGE);
    return 2;
  }
  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  try {
    const { content, mode, errors } = await validateAt(options.root, options.mode);
    if (errors.length > 0) {
      for (const error of errors) console.error(`error: ${error}`);
      console.error(`${errors.length} content error(s)`);
      return 1;
    }
    console.log(formatSummary(content, mode));
    return 0;
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  return entry !== undefined && path.resolve(entry) === fileURLToPath(import.meta.url);
}

if (isMainModule()) {
  process.exitCode = await runCli(process.argv.slice(2));
}
