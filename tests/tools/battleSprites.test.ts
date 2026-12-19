import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const SPRITES: ReadonlyArray<readonly [id: string, size: number]> = [
  ['wet_shadow', 256],
  ['mold_rat', 256],
  ['rag_doll', 256],
  ['boss_butler', 320],
];

describe('battle enemy sprite sources (#49)', () => {
  it('ships enemy sources at 256×256 and the boss at 320×320', () => {
    for (const [id, size] of SPRITES) {
      const file = path.resolve('public/art/sprites', `${id}.png`);
      const buf = readFileSync(file);
      expect(buf.subarray(0, 8), id).toEqual(PNG_SIGNATURE);
      expect(buf.readUInt32BE(16), `${id} width`).toBe(size);
      expect(buf.readUInt32BE(20), `${id} height`).toBe(size);
    }
  });

  it('keeps the upscale script available as a separate tools command', () => {
    const script = readFileSync(path.resolve('tools/upscale-battle-sprites.mjs'), 'utf8');
    expect(script).toContain('readPng');
    expect(script).toContain('upscaleNearest');
  });
});
