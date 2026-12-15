import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { loadContent } from '../src/core/ContentLoader';
import { validateContent } from '../src/systems/ContentValidate';

const root = path.resolve('public');

const content = await loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'));
const errors = validateContent(content, {
  fileExists: (file) => existsSync(path.join(root, file)),
});

if (errors.length > 0) {
  for (const error of errors) console.error(`error: ${error}`);
  console.error(`${errors.length} content error(s)`);
  process.exit(1);
}

console.log(`content ok: ${content.rooms.length} rooms, ${content.events.length} events, ${content.endings.length} endings`);
