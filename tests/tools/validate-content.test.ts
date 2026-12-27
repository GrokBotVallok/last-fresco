import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SNAPSHOT_CONTENT_ROOT,
  formatSummary,
  imageSize,
  parseArgs,
  runCli,
  validateAt,
} from '../../tools/validate-content';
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

  it('validates the real public content root and reports missing prototype maps/assets', async () => {
    // Maps arrive in issue #22 and note/fresco art in #23; the real validator
    // must surface them as explicit failures instead of receiving substituted files.
    const manifest = JSON.parse(readFileSync(path.resolve('public/content/manifest.json'), 'utf8')) as {
      files: { rooms: string; notes: string };
    };
    const rooms = JSON.parse(readFileSync(path.resolve('public', manifest.files.rooms), 'utf8')) as Array<{
      map: string;
    }>;
    const missingMaps = rooms.map((room) => room.map).filter((map) => !existsSync(path.resolve('public', map)));
    if (missingMaps.length > 0) {
      expect(missingMaps).toContain('maps/z1_vestibule.tmj');
      await expect(validateAt('public')).rejects.toThrow(/ENOENT|no such file/i);
      return;
    }
    const notes = JSON.parse(readFileSync(path.resolve('public', manifest.files.notes), 'utf8')) as Array<{
      image?: string;
      revealedImage?: string;
    }>;
    const missingAssets = notes
      .flatMap((note) => [note.image, note.revealedImage])
      .filter((asset): asset is string => typeof asset === 'string')
      .filter((asset) => !existsSync(path.resolve('public', asset)));
    if (missingAssets.length > 0) {
      const { errors } = await validateAt('public');
      for (const asset of missingAssets) expect(errors).toContain(`missing ${asset}`);
      expect(errors.every((error) => error.startsWith('missing ')), errors.join(' | ')).toBe(true);
      return;
    }
    const { errors } = await validateAt('public');
    expect(errors).toEqual([]);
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

  it('rejects a prototype root in full mode through the CLI flag (full canon needs the full pack)', async () => {
    const root = tempRoot();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(runCli(['--root', root, '--mode', 'full'])).resolves.toBe(1);
    const output = error.mock.calls.flat().join(' ');
    expect(output).toContain('full: missing room');
  });

  it('validates the real full pack in full mode through the CLI and prints the summary (F8)', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await expect(runCli(['--mode', 'full'])).resolves.toBe(0);
    const output = log.mock.calls.flat().join(' ');
    expect(output).toContain('content ok: 22 rooms');
    expect(output).toContain('17 notes');
    expect(output).toContain('(mode full)');
  });

  it('validates the real full pack through validateAt in full mode', async () => {
    const result = await validateAt('public', 'full');
    expect(result.mode).toBe('full');
    expect(result.errors).toEqual([]);
    expect(result.content.rooms).toHaveLength(22);
    expect(result.content.notes).toHaveLength(17);
  });

  it('validates the prototype snapshot root with a root-level manifest and shared public assets (#89)', async () => {
    expect(existsSync(path.resolve(SNAPSHOT_CONTENT_ROOT, 'manifest.json'))).toBe(true);
    expect(existsSync(path.resolve(SNAPSHOT_CONTENT_ROOT, 'art'))).toBe(false);
    const result = await validateAt(SNAPSHOT_CONTENT_ROOT, 'prototype');
    expect(result.errors).toEqual([]);
    expect(result.mode).toBe('prototype');
    expect(result.content.manifest).toMatchObject({ schemaVersion: 2, mode: 'prototype' });
    expect(result.content.rooms).toHaveLength(10);
    expect(result.content.events).toHaveLength(43);
  });

  it('runs the CLI against the prototype snapshot with --mode prototype --root (#89)', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await expect(
      runCli(['--mode', 'prototype', '--root', SNAPSHOT_CONTENT_ROOT]),
    ).resolves.toBe(0);
    const output = log.mock.calls.flat().join(' ');
    expect(output).toContain('content ok: 10 rooms, 43 events');
    expect(output).toContain('(mode prototype)');
  });

  it('returns exit code 2 on usage errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(runCli(['--wat'])).resolves.toBe(2);
  });

  it('reads PNG and WebP image dimensions from the committed assets (#63)', () => {
    expect(imageSize(path.resolve('public/tilesets/mansion.webp'))).toEqual({ width: 2066, height: 1034 });
    expect(imageSize(path.resolve('public/art/icons.webp'))).toEqual({ width: 1024, height: 1024 });
    expect(imageSize(path.resolve('content-src/tilesets/mansion-16.png'))).toEqual({ width: 128, height: 64 });
    expect(imageSize(path.resolve('public/content/notes.json'))).toBeNull();
    expect(imageSize(path.resolve('missing-file.webp'))).toBeNull();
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
