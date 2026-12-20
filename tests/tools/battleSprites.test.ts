import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve('.');

const SPRITES: ReadonlyArray<readonly [id: string, size: number]> = [
  ['wet_shadow', 256],
  ['mold_rat', 256],
  ['rag_doll', 256],
  ['boss_butler', 320],
];

describe('battle enemy sprite sources (#49, WebP since #63)', () => {
  it('ships enemy sources at 256×256 and the boss at 320×320 as WebP', async () => {
    for (const [id, size] of SPRITES) {
      const file = path.resolve(repoRoot, 'public/art/sprites', `${id}.webp`);
      expect(existsSync(file), file).toBe(true);
      expect(existsSync(path.resolve(repoRoot, 'public/art/sprites', `${id}.png`)), `${id}.png`).toBe(false);
      const buf = readFileSync(file);
      expect(buf.subarray(0, 4).toString('ascii'), id).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii'), id).toBe('WEBP');
      const meta = await sharp(file).metadata();
      expect(meta.width, `${id} width`).toBe(size);
      expect(meta.height, `${id} height`).toBe(size);
    }
  });

  it('does not overwrite committed painted enemy sprites when art:battle-sprites runs (#60)', () => {
    const before = SPRITES.map(([id]) => readFileSync(path.resolve(repoRoot, 'public/art/sprites', `${id}.webp`)));
    const result = spawnSync(process.execPath, [path.join(repoRoot, 'tools/upscale-battle-sprites.mjs')], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('wet_shadow.webp: already 256x256');
    expect(result.stdout).toContain('boss_butler.webp: already 320x320');
    for (const [index, [id]] of SPRITES.entries()) {
      const after = readFileSync(path.resolve(repoRoot, 'public/art/sprites', `${id}.webp`));
      expect(after.equals(before[index]!), id).toBe(true);
    }
  });
});
