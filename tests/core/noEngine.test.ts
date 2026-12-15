import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function coreFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...coreFiles(full));
    else if (entry.endsWith('.ts')) files.push(full);
  }
  return files;
}

describe('core isolation', () => {
  it('does not import the engine from src/core', () => {
    const files = coreFiles(path.resolve('src/core'));
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((file) => /phaser/i.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
