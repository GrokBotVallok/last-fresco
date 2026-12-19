import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const SPRITES: ReadonlyArray<readonly [id: string, size: number]> = [
  ['wet_shadow', 256],
  ['mold_rat', 256],
  ['rag_doll', 256],
  ['boss_butler', 320],
];

describe('battle enemy sprite sources (#49, WebP since #63)', () => {
  it('ships enemy sources at 256×256 and the boss at 320×320 as WebP', async () => {
    for (const [id, size] of SPRITES) {
      const file = path.resolve('public/art/sprites', `${id}.webp`);
      expect(existsSync(file), file).toBe(true);
      expect(existsSync(path.resolve('public/art/sprites', `${id}.png`)), `${id}.png`).toBe(false);
      const buf = readFileSync(file);
      expect(buf.subarray(0, 4).toString('ascii'), id).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii'), id).toBe('WEBP');
      const meta = await sharp(file).metadata();
      expect(meta.width, `${id} width`).toBe(size);
      expect(meta.height, `${id} height`).toBe(size);
    }
  });
});
