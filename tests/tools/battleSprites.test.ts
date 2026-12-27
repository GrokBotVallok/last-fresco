import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';

const repoRoot = path.resolve('.');
const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), `last-fresco-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

function runTool(args: string[] = []) {
  return spawnSync(process.execPath, [path.join(repoRoot, 'tools/upscale-battle-sprites.mjs'), ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
}

const SPRITES: ReadonlyArray<readonly [id: string, size: number]> = [
  ['wet_shadow', 256],
  ['mold_rat', 256],
  ['rag_doll', 256],
  ['boss_butler', 320],
  ['wall_crawler', 256],
  ['garden_scarecrow', 256],
  ['boss_damp', 320],
  ['knight_mannequin', 256],
  ['boss_keeper', 320],
  ['boss_seversky', 320],
];

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

describe('battle enemy sprite sources (#49, WebP since #63)', () => {
  it('ships all 10 enemy and boss sources at 256×256 / 320×320 as WebP', async () => {
    expect(SPRITES).toHaveLength(10);
    for (const [id, size] of SPRITES) {
      const file = path.resolve(repoRoot, 'public/art/sprites', `${id}.webp`);
      expect(existsSync(file), file).toBe(true);
      expect(existsSync(path.resolve(repoRoot, 'public/art/sprites', `${id}.png`)), `${id}.png`).toBe(false);
      const buf = readFileSync(file);
      expect(buf.subarray(0, 4).toString('ascii'), id).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii'), id).toBe('WEBP');
      const meta = await sharp(readFileSync(file)).metadata();
      expect(meta.width, `${id} width`).toBe(size);
      expect(meta.height, `${id} height`).toBe(size);
    }
  });

  it('leaves target-sized painted enemy sprites untouched when art:battle-sprites runs on a temp copy (#60)', async () => {
    const src = tempDir('battle-sprites-src');
    const out = tempDir('battle-sprites-out');
    const before: Buffer[] = [];
    for (const [id] of SPRITES) {
      const committed = path.resolve(repoRoot, 'public/art/sprites', `${id}.webp`);
      before.push(readFileSync(committed));
      mkdirSync(src, { recursive: true });
      copyFileSync(committed, path.join(src, `${id}.webp`));
      copyFileSync(committed, path.join(out, `${id}.webp`));
    }

    const result = runTool(['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('wet_shadow.webp: already 256x256');
    expect(result.stdout).toContain('boss_butler.webp: already 320x320');
    expect(result.stdout).toContain('wall_crawler.webp: already 256x256');
    expect(result.stdout).toContain('boss_seversky.webp: already 320x320');
    for (const [index, [id]] of SPRITES.entries()) {
      const after = readFileSync(path.join(out, `${id}.webp`));
      expect(after.equals(before[index]!), id).toBe(true);
      const source = readFileSync(path.join(src, `${id}.webp`));
      expect(source.equals(before[index]!), `${id} source`).toBe(true);
    }
  });

  it('upscales legacy 64×64 / 80×80 sprites into --out and is idempotent', async () => {
    const src = tempDir('battle-sprites-legacy-src');
    const out = tempDir('battle-sprites-legacy-out');
    for (const [id, size] of SPRITES) {
      const legacy = size / 4;
      await sharp({
        create: { width: legacy, height: legacy, channels: 4, background: { r: 120, g: 80, b: 60, alpha: 1 } },
      })
        .webp({ lossless: true })
        .toFile(path.join(src, `${id}.webp`));
    }

    const first = runTool(['--src', src, '--out', out]);
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout).toContain('wet_shadow.webp: 64x64 -> 256x256 (nearest x4, WebP lossless)');
    expect(first.stdout).toContain('boss_butler.webp: 80x80 -> 320x320 (nearest x4, WebP lossless)');
    expect(first.stdout).toContain('knight_mannequin.webp: 64x64 -> 256x256 (nearest x4, WebP lossless)');
    expect(first.stdout).toContain('boss_damp.webp: 80x80 -> 320x320 (nearest x4, WebP lossless)');
    for (const [id, size] of SPRITES) {
      const meta = await sharp(readFileSync(path.join(out, `${id}.webp`))).metadata();
      expect(meta.format, id).toBe('webp');
      expect(meta.width, `${id} width`).toBe(size);
      expect(meta.height, `${id} height`).toBe(size);
    }

    const before = SPRITES.map(([id]) => readFileSync(path.join(out, `${id}.webp`)));
    const second = runTool(['--src', src, '--out', out]);
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toContain('wet_shadow.webp: already 256x256');
    expect(second.stdout).toContain('boss_butler.webp: already 320x320');
    expect(second.stdout).toContain('garden_scarecrow.webp: already 256x256');
    expect(second.stdout).toContain('boss_keeper.webp: already 320x320');
    for (const [index, [id]] of SPRITES.entries()) {
      expect(readFileSync(path.join(out, `${id}.webp`)).equals(before[index]!), id).toBe(true);
    }
  });
});
