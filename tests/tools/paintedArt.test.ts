import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve('.');

const PAINTED: ReadonlyArray<readonly [rel: string, width: number, height: number]> = [
  ['public/tilesets/mansion.webp', 2066, 1034],
  ['public/art/world/marker_inspect.webp', 128, 128],
  ['public/art/world/marker_door.webp', 128, 128],
  ['public/art/world/marker_item.webp', 128, 128],
  ['public/art/world/hero_gleb_corpse.webp', 384, 256],
  ['public/art/world/hero_lera_corpse.webp', 384, 256],
  ['public/art/world/hero_timur_corpse.webp', 384, 256],
  ['public/art/world/hero_sonya_corpse.webp', 384, 256],
  ['public/art/world/hero_mark_corpse.webp', 384, 256],
  ['public/art/world/blood_decal_01.webp', 256, 256],
  ['public/art/world/blood_decal_02.webp', 256, 256],
  ['public/art/world/blood_decal_03.webp', 256, 256],
  ['public/art/icons.webp', 1024, 1024],
  ['public/art/sprites/wet_shadow.webp', 256, 256],
  ['public/art/sprites/mold_rat.webp', 256, 256],
  ['public/art/sprites/rag_doll.webp', 256, 256],
  ['public/art/sprites/boss_butler.webp', 320, 320],
  ['public/art/sprites/wall_crawler.webp', 256, 256],
  ['public/art/sprites/garden_scarecrow.webp', 256, 256],
  ['public/art/sprites/boss_damp.webp', 320, 320],
  ['public/art/sprites/knight_mannequin.webp', 256, 256],
  ['public/art/sprites/boss_keeper.webp', 320, 320],
  ['public/art/sprites/boss_seversky.webp', 320, 320],
  ['public/art/portraits.webp', 960, 576],
  ['public/art/notes/note_01.webp', 640, 800],
  ['public/art/notes/note_02.webp', 640, 800],
  ['public/art/notes/note_03.webp', 640, 800],
  ['public/art/notes/note_04.webp', 640, 800],
  ['public/art/notes/note_05.webp', 640, 800],
  ['public/art/notes/note_06.webp', 640, 800],
  ['public/art/notes/note_07.webp', 640, 800],
  ['public/art/notes/note_08.webp', 640, 800],
  ['public/art/notes/cassette_01.webp', 640, 800],
  ['public/art/notes/cassette_02.webp', 640, 800],
  ['public/art/frescoes/fresco_01.webp', 1280, 720],
  ['public/art/frescoes/fresco_02.webp', 1280, 720],
  ['public/art/frescoes/fresco_02_revealed.webp', 1280, 720],
  ['public/art/frescoes/fresco_03.webp', 1280, 720],
  ['public/art/frescoes/fresco_04.webp', 1280, 720],
  ['public/art/frescoes/fresco_04_revealed.webp', 1280, 720],
  ['public/art/frescoes/fresco_05.webp', 1280, 720],
  ['public/art/frescoes/fresco_06.webp', 1280, 720],
  ['public/art/frescoes/fresco_07.webp', 1280, 720],
  ['public/art/frescoes/fresco_07_revealed.webp', 1280, 720],
];

describe('painted WebP assets for issues #57–#62 and F7 #108/#109', () => {
  it('ships the 44 committed painted files at the contracted sizes', async () => {
    expect(PAINTED).toHaveLength(44);
    for (const [rel, width, height] of PAINTED) {
      const file = path.join(repoRoot, rel);
      expect(existsSync(file), rel).toBe(true);
      const buf = readFileSync(file);
      expect(buf.subarray(0, 4).toString('ascii'), rel).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii'), rel).toBe('WEBP');
      const meta = await sharp(file).metadata();
      expect(meta.format, rel).toBe('webp');
      expect(meta.width, rel).toBe(width);
      expect(meta.height, rel).toBe(height);
    }
  });
});
