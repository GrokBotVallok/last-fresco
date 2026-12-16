import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatSummary, parseArgs, runCli, validateAt } from '../../tools/validate-content';

afterEach(() => {
  vi.restoreAllMocks();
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

  it('validates the shipped content root', async () => {
    const { content, mode, errors } = await validateAt('public');
    expect(errors).toEqual([]);
    expect(mode).toBe(content.manifest.mode);
    expect(formatSummary(content)).toContain(`${content.rooms.length} rooms`);
    expect(formatSummary(content, 'prototype')).toContain('(mode prototype)');
  });

  it('uses the new validator in prototype mode and rejects the legacy slice', async () => {
    const { mode, errors } = await validateAt('public', 'prototype');
    expect(mode).toBe('prototype');
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((error) => error.startsWith('prototype:'))).toBe(true);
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
