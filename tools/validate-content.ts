import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent, type ContentDB } from '../src/core/ContentLoader';
import { validateContent } from '../src/systems/ContentValidate';

export const DEFAULT_CONTENT_ROOT = 'public';

export interface CliOptions {
  root: string;
  help: boolean;
}

const USAGE = `Usage: tsx tools/validate-content.ts [--root <dir>]

Validates the content manifest and every file it references under <dir>.

Options:
  --root <dir>  content root directory (default: public)
  -h, --help    show this help
`;

export function parseArgs(argv: string[]): CliOptions {
  let root = DEFAULT_CONTENT_ROOT;
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') {
      help = true;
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
  return { root, help };
}

export function formatSummary(content: ContentDB): string {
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
  ].join(', ');
}

export async function validateAt(rootDir: string): Promise<{ content: ContentDB; errors: string[] }> {
  const root = path.resolve(rootDir);
  const content = await loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'));
  const errors = validateContent(content, {
    fileExists: (file) => existsSync(path.join(root, file)),
  });
  return { content, errors };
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
    const { content, errors } = await validateAt(options.root);
    if (errors.length > 0) {
      for (const error of errors) console.error(`error: ${error}`);
      console.error(`${errors.length} content error(s)`);
      return 1;
    }
    console.log(formatSummary(content));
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
