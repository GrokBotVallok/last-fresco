import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

function pngSize(file: string): { width: number; height: number } | null {
  try {
    const buf = readFileSync(file);
    if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) {
      return null;
    }
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  } catch {
    return null;
  }
}

export async function validateAt(
  rootDir: string,
  mode?: ContentMode,
): Promise<{ content: ContentDB; mode: ContentMode; errors: string[] }> {
  const root = path.resolve(rootDir);
  const content = await loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'));
  const result = validateContentDetailed(content, {
    fileExists: (file) => existsSync(path.join(root, file)),
    imageSize: (file) => pngSize(path.join(root, file)),
    mode,
  });
  return { content, mode: result.mode, errors: result.errors };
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
