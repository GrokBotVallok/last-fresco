import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatSummary, parseArgs, runCli, validateAt } from '../../tools/validate-content';
import { buildPrototypeContent, writePrototypeRoot } from '../content/prototypeFixture';

const tempDirs: string[] = [];

function tempRoot(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'last-fresco-validate-'));
  tempDirs.push(dir);
  writePrototypeRoot(dir);
  return dir;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('validate-content CLI skeleton', () => {
  it('defaults to the public content root', () => {
    expect(parseArgs([])).toEqual({ root: 'public', help: false });
  });

  it('accepts --root in both forms and --help', () => {
    expect(parseArgs(['--root', 'fixtures']).root).toBe('fixtures');
    expect(parseArgs(['--root=fixtures']).root).toBe('fixtures');
    expect(parseArgs(['-h']).help).toBe(true);
    expect(parseArgs(['--help']).help).toBe(true);
  });

  it('rejects unknown arguments and a missing root value', () => {
    expect(() => parseArgs(['--wat'])).toThrow(/unknown argument/);
    expect(() => parseArgs(['--root'])).toThrow(/--root/);
    expect(() => parseArgs(['--root='])).toThrow(/--root/);
  });

  it('accepts --mode and the --prototype shorthand', () => {
    expect(parseArgs(['--mode', 'prototype'])).toEqual({ root: 'public', help: false, mode: 'prototype' });
    expect(parseArgs(['--mode=full'])).toEqual({ root: 'public', help: false, mode: 'full' });
    expect(parseArgs(['--prototype'])).toEqual({ root: 'public', help: false, mode: 'prototype' });
    expect(() => parseArgs(['--mode'])).toThrow(/--mode/);
    expect(() => parseArgs(['--mode=wat'])).toThrow(/unknown mode/);
  });

  it('formats the summary with the validation mode', () => {
    const content = buildPrototypeContent();
    const summary = formatSummary(content, 'prototype');
    expect(summary).toContain(`${content.rooms.length} rooms`);
    expect(summary).toContain('(mode prototype)');
  });

  it('validates a synthetic prototype content root through the loader and new validator', async () => {
    const root = tempRoot();
    const result = await validateAt(root);
    expect(result.mode).toBe('prototype');
    expect(result.errors).toEqual([]);
    expect(result.content.rooms).toHaveLength(10);
  });

  it('runs the CLI against a synthetic prototype root and reports the prototype summary', async () => {
    const root = tempRoot();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await expect(runCli(['--root', root])).resolves.toBe(0);
    expect(log.mock.calls.flat().join(' ')).toContain('(mode prototype)');
    await expect(runCli(['--root', root, '--prototype'])).resolves.toBe(0);
  });

  it('accepts the synthetic root in full mode through the CLI flag', async () => {
    const root = tempRoot();
    await expect(runCli(['--root', root, '--mode', 'full'])).resolves.toBe(0);
  });

  it('returns exit code 2 on usage errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(runCli(['--wat'])).resolves.toBe(2);
  });

  it('returns exit code 1 when the content root cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(runCli(['--root', 'missing-content-root'])).resolves.toBe(1);
  });

  it('runs as a script through tsx', () => {
    const tsx = path.resolve('node_modules/tsx/dist/cli.mjs');
    expect(
      existsSync(tsx),
      `tsx CLI is missing at ${tsx} — the installed dependencies are incomplete, reinstall them with "npm ci"`,
    ).toBe(true);
    const output = execFileSync(process.execPath, [tsx, path.resolve('tools/validate-content.ts'), '--help'], {
      encoding: 'utf8',
    });
    expect(output).toContain('Usage:');
  });
});
