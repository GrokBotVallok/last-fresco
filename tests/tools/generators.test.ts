import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { ASSETS } from '../../src/systems/PrototypeSpec';

const repoRoot = path.resolve('.');
const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), `last-fresco-${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

function runTool(script: string, args: string[] = []) {
  return spawnSync(process.execPath, [path.join(repoRoot, 'tools', script), ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
}

function writeSource(dir: string, source: unknown): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'fixture.json'), JSON.stringify(source));
}

const fixtureMap = {
  id: 'z1_fixture',
  width: 8,
  height: 5,
  rows: ['###x####', '#......d', '#..r...#', '#......#', '########'],
  objects: [
    { name: 'party_a', type: 'spawn', x: 1, y: 1 },
    { name: 'door_e', type: 'exit', x: 7, y: 1 },
    { name: 'door_n', type: 'exit', x: 3, y: 0, untilFlag: 'door_n_open' },
    { name: 'note_fixture', type: 'interact', x: 3, y: 2 },
    { name: 'trap_step', type: 'step', x: 4, y: 1, trigger: 'step' },
  ],
};

function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(path.relative(dir, full).split(path.sep).join('/'));
    }
  };
  if (existsSync(dir)) walk(dir);
  return out.sort();
}

const canonicalAudio = [
  'audio/amb_z1.wav',
  'audio/amb_z2.wav',
  'audio/amb_z3.wav',
  'audio/amb_z4.wav',
  'audio/amb_z5.wav',
  'audio/amb_z6.wav',
  'audio/amb_z7.wav',
  'audio/amb_z8.wav',
  'audio/sfx_camera.wav',
  'audio/sfx_ui_move.wav',
  'audio/sfx_ui_confirm.wav',
  'audio/sfx_ui_deny.wav',
  'audio/sfx_qte_start.wav',
  'audio/sfx_qte_tick.wav',
  'audio/sfx_qte_success.wav',
  'audio/sfx_qte_fail.wav',
  'audio/sfx_hit.wav',
  'audio/sfx_heal.wav',
  'audio/sfx_truth.wav',
  'audio/sfx_death.wav',
  'audio/sfx_glass.wav',
  'audio/sfx_beam.wav',
  'audio/sfx_fog.wav',
  'audio/sfx_summon.wav',
  'audio/sfx_cassette.wav',
  'audio/explore.wav',
  'audio/battle.wav',
  'audio/ui.wav',
  'audio/voice_narrator_ev_intro_vestibule_1.wav',
  'audio/voice_npc_figure_ev_intro_vestibule_4.wav',
  'audio/voice_lera_ev_fresco_07_1.wav',
  'audio/voice_monster_boss_seversky_ev_boss_seversky_intro_2.wav',
  'audio/voice_monster_boss_seversky_ev_boss_seversky_intro_short.wav',
  'audio/voice_narrator_ev_boss_seversky_victory_1.wav',
  'audio/voice_narrator_ev_final_choice_prompt.wav',
  'audio/voice_narrator_ev_lock_hall_unlock.wav',
  'audio/voice_narrator_ev_projector_play.wav',
  'audio/voice_narrator_ev_secret_stairs_open.wav',
  'audio/voice_narrator_ev_z8_gallery_first_1.wav',
  'audio/voice_narrator_ev_z8_hall_first_1.wav',
  'audio/voice_narrator_ev_z6_stairs_first_1.wav',
  'audio/voice_narrator_ev_z6_workshop_first_1.wav',
  'audio/voice_narrator_ev_repaint_flash_1.wav',
  'audio/voice_gleb_ev_repaint_tower_thermal.wav',
  'audio/voice_narrator_ev_z7_entry_first_1.wav',
  'audio/voice_narrator_ev_z7_vault_first_1.wav',
  'audio/voice_monster_boss_keeper_ev_boss_keeper_intro_2.wav',
  'audio/voice_narrator_ev_note_07_sealed.wav',
  'audio/voice_gleb_ev_boss_damp_victory_2.wav',
  'audio/voice_gleb_ev_fresco_02_2.wav',
  'audio/voice_gleb_ev_intro_porch_2.wav',
  'audio/voice_gleb_ev_note_02_3.wav',
  'audio/voice_gleb_ev_note_03_1.wav',
  'audio/voice_gleb_ev_z2_corridor_first_3.wav',
  'audio/voice_gleb_ev_z4_corridor_first_2.wav',
  'audio/voice_lera_ev_cloakroom_mirror_4.wav',
  'audio/voice_lera_ev_darkroom_mirror_photo.wav',
  'audio/voice_lera_ev_fresco_01_1.wav',
  'audio/voice_lera_ev_fresco_02_1.wav',
  'audio/voice_lera_ev_fresco_04_1.wav',
  'audio/voice_lera_ev_intro_porch_4.wav',
  'audio/voice_lera_ev_note_02_1.wav',
  'audio/voice_lera_ev_z3_parlor_first_2.wav',
  'audio/voice_lera_ev_z4_darkroom_first_2.wav',
  'audio/voice_mark_ev_fresco_01_3.wav',
  'audio/voice_mark_ev_intro_porch_6.wav',
  'audio/voice_mark_ev_note_02_2.wav',
  'audio/voice_mark_ev_z4_studio_first_2.wav',
  'audio/voice_monster_boss_butler_ev_boss_butler_intro_2.wav',
  'audio/voice_monster_boss_butler_ev_boss_butler_intro_short.wav',
  'audio/voice_monster_boss_damp_ev_boss_damp_intro_2.wav',
  'audio/voice_monster_boss_damp_ev_boss_damp_intro_short.wav',
  'audio/voice_narrator_ev_boss_butler_intro_1.wav',
  'audio/voice_narrator_ev_boss_butler_victory_1.wav',
  'audio/voice_narrator_ev_boss_damp_intro_1.wav',
  'audio/voice_narrator_ev_boss_damp_victory_1.wav',
  'audio/voice_narrator_ev_cloakroom_first_1.wav',
  'audio/voice_narrator_ev_fresco_03_no_kit.wav',
  'audio/voice_narrator_ev_greenhouse_glass_break.wav',
  'audio/voice_narrator_ev_intro_porch_1.wav',
  'audio/voice_narrator_ev_lock_garden_open.wav',
  'audio/voice_narrator_ev_lock_tower_unlock.wav',
  'audio/voice_narrator_ev_pantry_key_1.wav',
  'audio/voice_narrator_ev_z2_corridor_first_1.wav',
  'audio/voice_narrator_ev_z2_kitchen_first_1.wav',
  'audio/voice_narrator_ev_z2_kitchen_first_2.wav',
  'audio/voice_narrator_ev_z2_pantry_first_1.wav',
  'audio/voice_narrator_ev_z3_parlor_first_1.wav',
  'audio/voice_narrator_ev_z4_corridor_first_1.wav',
  'audio/voice_narrator_ev_z4_studio_first_1.wav',
  'audio/voice_narrator_ev_z5_gazebo_first_1.wav',
  'audio/voice_narrator_ev_z5_greenhouse_first_1.wav',
  'audio/voice_narrator_ev_z5_pumproom_first_1.wav',
  'audio/voice_sonya_ev_fresco_02_4.wav',
  'audio/voice_sonya_ev_intro_porch_5.wav',
  'audio/voice_sonya_ev_intro_vestibule_2.wav',
  'audio/voice_timur_ev_fresco_02_3.wav',
  'audio/voice_timur_ev_fresco_03_1.wav',
  'audio/voice_timur_ev_z2_corridor_first_2.wav',
  'audio/voice_timur_ev_z3_parlor_first_3.wav',
];

const paintedArtFiles = [
  'tilesets/mansion.webp',
  'art/sprites/heroes.webp',
  'art/portraits.webp',
  'art/icons.webp',
  'art/sprites/wet_shadow.webp',
  'art/sprites/mold_rat.webp',
  'art/sprites/rag_doll.webp',
  'art/sprites/boss_butler.webp',
  'art/sprites/wall_crawler.webp',
  'art/sprites/garden_scarecrow.webp',
  'art/sprites/boss_damp.webp',
  'art/sprites/knight_mannequin.webp',
  'art/sprites/boss_keeper.webp',
  'art/sprites/boss_seversky.webp',
  'art/notes/note_01.webp',
  'art/notes/note_02.webp',
  'art/notes/note_03.webp',
  'art/notes/note_04.webp',
  'art/notes/note_05.webp',
  'art/notes/note_06.webp',
  'art/notes/note_07.webp',
  'art/notes/note_08.webp',
  'art/notes/cassette_01.webp',
  'art/notes/cassette_02.webp',
  'art/frescoes/fresco_01.webp',
  'art/frescoes/fresco_02.webp',
  'art/frescoes/fresco_02_revealed.webp',
  'art/frescoes/fresco_03.webp',
  'art/frescoes/fresco_04.webp',
  'art/frescoes/fresco_04_revealed.webp',
  'art/frescoes/fresco_05.webp',
  'art/frescoes/fresco_06.webp',
  'art/frescoes/fresco_07.webp',
  'art/frescoes/fresco_07_revealed.webp',
  'art/world/marker_inspect.webp',
  'art/world/marker_door.webp',
  'art/world/marker_item.webp',
  'art/world/hero_gleb_corpse.webp',
  'art/world/hero_lera_corpse.webp',
  'art/world/hero_timur_corpse.webp',
  'art/world/hero_sonya_corpse.webp',
  'art/world/hero_mark_corpse.webp',
  'art/world/blood_decal_01.webp',
  'art/world/blood_decal_02.webp',
  'art/world/blood_decal_03.webp',
];

describe('generator entry points', () => {
  it('exposes separate scripts for maps and audio only', () => {
    const pkg = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['build:maps']).toBe('node tools/build-maps.mjs');
    expect(pkg.scripts['build:tileset']).toBe('node tools/build-tileset.mjs');
    expect(pkg.scripts['gen:audio']).toBe('node tools/gen-assets.mjs');
    expect(pkg.scripts['art:compress']).toBe('node tools/compress-art.mjs');
    expect(pkg.scripts['gen:assets']).toBeUndefined();
  });

  it('keeps the Pages workflow from regenerating or overwriting art', () => {
    const workflow = readFileSync(path.join(repoRoot, '.github/workflows/pages.yml'), 'utf8');
    expect(workflow).not.toContain('gen:assets');
    expect(workflow).not.toMatch(/gen-assets|gen:art|gen-art/);
    expect(workflow).not.toMatch(/compress-art|art:compress/);
  });

  it('generates maps only from content-src sources', () => {
    const out = tempDir('maps-out');
    const src = tempDir('maps-src');
    writeSource(src, fixtureMap);
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status).toBe(0);
    expect(listFiles(out)).toEqual(['maps/z1_fixture.tmj']);

    const map = JSON.parse(readFileSync(path.join(out, 'maps/z1_fixture.tmj'), 'utf8'));
    expect(map.width).toBe(8);
    expect(map.height).toBe(5);
    expect(map.layers.map((layer: { name: string }) => layer.name)).toEqual(['ground', 'walls', 'objects']);
    expect(map.layers[0].data).toHaveLength(40);
    expect(map.layers[1].data).toHaveLength(40);
    expect(map.tilesets[0].image).toBe('../tilesets/mansion.webp');
    expect(map.tilesets[0].tiles.map((tile: { id: number }) => tile.id)).toEqual([6, 7, 8, 9, 10, 11, 16, 17, 18, 19]);

    const objects = map.layers[2].objects as Array<{
      name: string;
      x: number;
      y: number;
      properties: Array<{ name: string; type: string; value: unknown }>;
    }>;
    expect(objects.map((obj) => obj.name)).toEqual(['party_a', 'door_e', 'door_n', 'note_fixture', 'trap_step']);
    expect(objects[0].x).toBe(16);
    expect(objects[0].properties).toEqual([
      { name: 'tileX', type: 'int', value: 1 },
      { name: 'tileY', type: 'int', value: 1 },
    ]);
    expect(objects[2].properties).toContainEqual({ name: 'untilFlag', type: 'string', value: 'door_n_open' });
    expect(objects[4].properties).toContainEqual({ name: 'trigger', type: 'string', value: 'step' });
  });

  it('writes nothing when content-src/maps is missing and never creates old slice maps', () => {
    const out = tempDir('maps-empty');
    const src = path.join(tempDir('maps-missing'), 'missing');
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status).toBe(0);
    expect(listFiles(out)).toEqual([]);
    expect(existsSync(path.join(out, 'maps'))).toBe(false);
  });

  it('rejects unreachable spawns and exits', () => {
    const out = tempDir('maps-bad');
    const src = tempDir('maps-bad-src');
    writeSource(src, {
      id: 'bad_map',
      width: 8,
      height: 5,
      rows: ['########', '#......#', '########', '#......#', '########'],
      objects: [
        { name: 'ok', type: 'spawn', x: 1, y: 1 },
        { name: 'lost', type: 'spawn', x: 1, y: 3 },
      ],
    });
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('bad_map spawn lost unreachable');
    expect(listFiles(out)).toEqual([]);
  });

  it('keeps the legacy map spec with explicit 30x14 dimensions and Tiled output contract', () => {
    const out = tempDir('maps-legacy');
    const src = tempDir('maps-legacy-src');
    writeSource(src, {
      id: 'legacy_fixture',
      width: 30,
      height: 14,
      floor: '.',
      seed: 2,
      doors: [{ x: 7, y: 2, ch: 'd' }],
      cells: [{ x: 3, y: 2, ch: 'r' }],
      objects: [
        { name: 'party', type: 'spawn', x: 2, y: 2 },
        { name: 'door_e', type: 'exit', x: 7, y: 2 },
      ],
    });
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status).toBe(0);
    const map = JSON.parse(readFileSync(path.join(out, 'maps/legacy_fixture.tmj'), 'utf8'));
    expect(map.width).toBe(30);
    expect(map.height).toBe(14);
    expect(map.layers[0].data).toHaveLength(30 * 14);
    expect(map.tilesets[0]).toMatchObject({
      firstgid: 1,
      name: 'mansion',
      tilewidth: 16,
      tileheight: 16,
      tilecount: 32,
      columns: 8,
      image: '../tilesets/mansion.webp',
      imagewidth: 2066,
      imageheight: 1034,
      margin: 2,
      spacing: 2,
    });
    expect(Object.keys(map)).toEqual([
      'compressionlevel',
      'width',
      'height',
      'tilewidth',
      'tileheight',
      'infinite',
      'orientation',
      'renderorder',
      'tiledversion',
      'type',
      'version',
      'nextlayerid',
      'nextobjectid',
      'layers',
      'tilesets',
    ]);
  });

  it('rejects the legacy map spec without explicit width and height', () => {
    const out = tempDir('maps-legacy-no-size');
    const src = tempDir('maps-legacy-no-size-src');
    writeSource(src, {
      id: 'legacy_no_size',
      floor: '.',
      objects: [{ name: 'party', type: 'spawn', x: 2, y: 2 }],
    });
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('legacy_no_size requires explicit positive integer width and height');
    expect(listFiles(out)).toEqual([]);
  });

  it('accepts a door exit in a wall and separated spawn areas when the source allows it', () => {
    const source = {
      id: 'z2_fixture',
      width: 8,
      height: 5,
      rows: ['########', 'D..=...#', '#..=...#', '#..=...#', '########'],
      objects: [
        { name: 'west', type: 'spawn', x: 1, y: 1 },
        { name: 'east', type: 'spawn', x: 6, y: 1 },
        { name: 'door_w', type: 'exit', x: 0, y: 1 },
      ],
    };
    const strictOut = tempDir('maps-strict');
    const strictSrc = tempDir('maps-strict-src');
    writeSource(strictSrc, source);
    const strict = runTool('build-maps.mjs', ['--src', strictSrc, '--out', strictOut]);
    expect(strict.status).not.toBe(0);
    expect(strict.stderr).toContain('z2_fixture spawn east unreachable');

    const out = tempDir('maps-split');
    const src = tempDir('maps-split-src');
    writeSource(src, { ...source, allowDisconnectedSpawns: true });
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    const map = JSON.parse(readFileSync(path.join(out, 'maps/z2_fixture.tmj'), 'utf8'));
    const walls = (map.layers as Array<{ name: string; data: number[] }>).find((layer) => layer.name === 'walls');
    expect(walls?.data[1 * 8 + 0]).not.toBe(0);
    const objects = map.layers[2].objects as Array<{ name: string }>;
    expect(objects.map((obj) => obj.name)).toEqual(['west', 'east', 'door_w']);
  });

  it('maps wardrobe symbol C to colliding tile 11 and keeps W as the service window', () => {
    const out = tempDir('maps-wardrobe');
    const src = tempDir('maps-wardrobe-src');
    writeSource(src, {
      id: 'wardrobe_fixture',
      width: 8,
      height: 5,
      rows: ['########', '#C..W..#', '#......#', '#......#', '########'],
      objects: [{ name: 'party', type: 'spawn', x: 2, y: 2 }],
    });
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    const map = JSON.parse(readFileSync(path.join(out, 'maps/wardrobe_fixture.tmj'), 'utf8')) as {
      layers: Array<{ name: string; data?: number[] }>;
      tilesets: Array<{ tiles: Array<{ id: number }> }>;
    };
    const walls = map.layers.find((layer) => layer.name === 'walls');
    expect(walls?.data?.[1 * 8 + 1]).toBe(12);
    expect(walls?.data?.[1 * 8 + 4]).toBe(9);
    expect(map.tilesets[0]?.tiles.map((tile) => tile.id)).toContain(11);
  });

  it('rejects an interact object without any walkable approach cell', () => {
    const out = tempDir('maps-no-approach');
    const src = tempDir('maps-no-approach-src');
    writeSource(src, {
      id: 'no_approach',
      width: 7,
      height: 5,
      rows: ['#######', '#.###.#', '#.###.#', '#.###.#', '#######'],
      objects: [
        { name: 'start', type: 'spawn', x: 1, y: 1 },
        { name: 'lost_note', type: 'interact', x: 3, y: 2 },
      ],
    });
    const result = runTool('build-maps.mjs', ['--src', src, '--out', out]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('no_approach interact lost_note has no approach');
    expect(listFiles(out)).toEqual([]);
  });

  it('audio generator writes only the canonical audio set and no art or maps', () => {
    const out = tempDir('audio-out');
    const result = runTool('gen-assets.mjs', ['--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('audio written');

    const generatedFiles = listFiles(out);
    expect(generatedFiles).toEqual(canonicalAudio.slice().sort());
    expect(generatedFiles.some((file) => file.endsWith('.png'))).toBe(false);
    expect(generatedFiles.some((file) => file.endsWith('.webp'))).toBe(false);
    expect(generatedFiles.some((file) => file.endsWith('.tmj'))).toBe(false);
    expect(generatedFiles).not.toContain('audio/hit.wav');
    expect(generatedFiles).not.toContain('audio/heal.wav');
    for (const dir of ['art', 'tilesets', 'maps']) {
      expect(existsSync(path.join(out, dir)), dir).toBe(false);
    }

    for (const file of generatedFiles) {
      const generated = readFileSync(path.join(out, file));
      expect(generated.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(generated.subarray(8, 12).toString('ascii')).toBe('WAVE');
      const committed = path.join(repoRoot, 'public', file);
      expect(existsSync(committed), file).toBe(true);
      expect(generated.equals(readFileSync(committed)), file).toBe(true);
    }

    const committedAudio = readdirSync(path.join(repoRoot, 'public', 'audio'))
      .map((file) => `audio/${file}`)
      .sort();
    expect(committedAudio).toEqual(canonicalAudio.slice().sort());
  });

  it('accepts the explicit --audio flag and writes into --out', () => {
    const out = tempDir('audio-flag-out');
    const result = runTool('gen-assets.mjs', ['--audio', '--out', out]);
    expect(result.status, result.stderr).toBe(0);
    expect(listFiles(out)).toEqual(canonicalAudio.slice().sort());
  });

  it('leaves existing WebP art in tilesets and art untouched when audio is generated', () => {
    const out = tempDir('audio-keep-art');
    const sentinel = Buffer.from('painted-art-sentinel');
    for (const file of paintedArtFiles) {
      const target = path.join(out, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, sentinel);
    }

    const result = runTool('gen-assets.mjs', ['--out', out]);
    expect(result.status, result.stderr).toBe(0);

    for (const file of paintedArtFiles) {
      expect(readFileSync(path.join(out, file)).equals(sentinel), file).toBe(true);
    }
    const webps = listFiles(out).filter((file) => file.endsWith('.webp'));
    expect(webps).toEqual(paintedArtFiles.slice().sort());
    expect(listFiles(out).filter((file) => file.endsWith('.wav'))).toEqual(canonicalAudio.slice().sort());
  });

  it('no longer contains PNG drawing code in the generator script', () => {
    const source = readFileSync(path.join(repoRoot, 'tools/gen-assets.mjs'), 'utf8');
    expect(source).not.toContain('.png');
    expect(source).not.toMatch(/generateArt|generateAssets|drawTileset|drawFrescoes|drawSprites|drawPortraits|drawIcons|drawMonsters|drawNotes/);
  });

  it('ships every prototype art asset referenced by PrototypeSpec and notes.json as WebP', () => {
    const artAssets = ASSETS.filter((asset) => asset.startsWith('art/') || asset.startsWith('tilesets/'));
    const prototypeNotes = JSON.parse(
      readFileSync(path.join(repoRoot, 'content-src/prototype/content/notes.json'), 'utf8'),
    ) as Array<{
      image?: string;
      revealedImage?: string;
    }>;
    const prototypeReferenced = prototypeNotes.flatMap((note) =>
      [note.image, note.revealedImage].filter((value): value is string => Boolean(value)),
    );
    expect(prototypeReferenced.length).toBeGreaterThan(0);
    for (const asset of prototypeReferenced) expect(artAssets).toContain(asset);
    for (const asset of artAssets) {
      expect(asset.endsWith('.webp'), asset).toBe(true);
      const file = path.join(repoRoot, 'public', asset);
      expect(existsSync(file), asset).toBe(true);
      const webp = readFileSync(file);
      expect(webp.subarray(0, 4).toString('ascii'), asset).toBe('RIFF');
      expect(webp.subarray(8, 12).toString('ascii'), asset).toBe('WEBP');
    }
    const fullNotes = JSON.parse(readFileSync(path.join(repoRoot, 'public/content/notes.json'), 'utf8')) as Array<{
      image?: string;
      revealedImage?: string;
    }>;
    const fullReferenced = fullNotes.flatMap((note) =>
      [note.image, note.revealedImage].filter((value): value is string => Boolean(value)),
    );
    expect(fullNotes).toHaveLength(17);
    expect(new Set(fullReferenced).size).toBe(20);
    for (const asset of fullReferenced) {
      expect(asset.endsWith('.webp'), asset).toBe(true);
      const file = path.join(repoRoot, 'public', asset);
      expect(existsSync(file), asset).toBe(true);
      const webp = readFileSync(file);
      expect(webp.subarray(0, 4).toString('ascii'), asset).toBe('RIFF');
      expect(webp.subarray(8, 12).toString('ascii'), asset).toBe('WEBP');
    }
    const shipped = [...listFiles(path.join(repoRoot, 'public/art')), ...listFiles(path.join(repoRoot, 'public/tilesets'))];
    expect(shipped.filter((file) => file.endsWith('.png'))).toEqual([]);
  });

  it('paints wardrobe tile 11 as warm wood without glazing and tiles tile 8 with a blue-dominant window', async () => {
    const image = await decodeImage(path.join(repoRoot, 'public/tilesets/mansion.webp'));
    expect([image.width, image.height]).toEqual([2066, 1034]);
    const TILE = 256;
    const MARGIN = 2;
    const SPACING = 2;
    const origin = (id: number) => ({
      x: MARGIN + (id % 8) * (TILE + SPACING),
      y: MARGIN + Math.floor(id / 8) * (TILE + SPACING),
    });
    const pixel = (x: number, y: number) => {
      const i = (y * image.width + x) * 4;
      return [image.pixels[i] ?? 0, image.pixels[i + 1] ?? 0, image.pixels[i + 2] ?? 0];
    };
    // Sample the core of a tile region (fractions of 256) so the painted brush
    // texture does not hide the palette semantics of the tile.
    const regionPalette = (id: number, x0f: number, y0f: number, x1f: number, y1f: number) => {
      const { x: ox, y: oy } = origin(id);
      const x0 = ox + Math.round(TILE * x0f);
      const x1 = ox + Math.round(TILE * x1f);
      const y0 = oy + Math.round(TILE * y0f);
      const y1 = oy + Math.round(TILE * y1f);
      const sum = [0, 0, 0];
      let warm = 0;
      let blueDominant = 0;
      let count = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const [r, g, b] = pixel(x, y);
          sum[0] = (sum[0] ?? 0) + (r ?? 0);
          sum[1] = (sum[1] ?? 0) + (g ?? 0);
          sum[2] = (sum[2] ?? 0) + (b ?? 0);
          if ((r ?? 0) > (b ?? 0) + 12) warm += 1;
          if ((b ?? 0) > (r ?? 0)) blueDominant += 1;
          count += 1;
        }
      }
      return {
        avg: sum.map((value) => Math.round(value / count)),
        warm: warm / count,
        blueDominant: blueDominant / count,
      };
    };
    const luminance = (rgb: number[]) => (rgb[0]! + rgb[1]! + rgb[2]!) / 3;

    // Wardrobe doors: warm wood (R > G > B), no glass panes.
    const wardrobeDoors = regionPalette(11, 0.2, 0.2, 0.8, 0.85);
    expect(wardrobeDoors.warm).toBeGreaterThan(0.6);
    expect(wardrobeDoors.blueDominant).toBeLessThan(0.05);
    expect(wardrobeDoors.avg[0]!).toBeGreaterThan(wardrobeDoors.avg[1]!);
    expect(wardrobeDoors.avg[1]!).toBeGreaterThan(wardrobeDoors.avg[2]!);
    expect(wardrobeDoors.avg[0]! - wardrobeDoors.avg[2]!).toBeGreaterThan(12);

    // Service window: dark blue-dominant glazing inside a warm plaster wall.
    const windowPanes = regionPalette(8, 0.33, 0.28, 0.72, 0.75);
    const windowWall = regionPalette(8, 0.0, 0.15, 0.18, 0.85);
    expect(windowPanes.blueDominant).toBeGreaterThan(0.4);
    expect(windowPanes.warm).toBeLessThan(0.3);
    expect(windowWall.warm).toBeGreaterThan(0.85);
    expect(luminance(windowPanes.avg)).toBeLessThan(luminance(windowWall.avg) * 0.5);
  });

  it('builds a valid temporary 2066x1034 tileset and skips an already target-sized sheet (#57)', async () => {
    const committedPath = path.join(repoRoot, 'public/tilesets/mansion.webp');
    const committedBefore = readFileSync(committedPath);
    const out = tempDir('tileset-out');
    const target = path.join(out, 'mansion.webp');
    const result = runTool('build-tileset.mjs', ['--out', target]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('margin 2, spacing 2');
    const generated = readFileSync(target);
    expect(generated.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(generated.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const image = await decodeImage(target);
    expect([image.width, image.height]).toEqual([2066, 1034]);

    // The generator is deterministic and idempotent: a target-sized output is skipped.
    const skipTemp = runTool('build-tileset.mjs', ['--out', target]);
    expect(skipTemp.status, skipTemp.stderr).toBe(0);
    expect(skipTemp.stdout).toContain('tileset already 2066x1034');
    expect(readFileSync(target).equals(generated)).toBe(true);

    // The committed painted sheet is already target-sized: the generator must
    // skip it instead of overwriting hand-painted art.
    const skip = runTool('build-tileset.mjs', ['--out', committedPath]);
    expect(skip.status, skip.stderr).toBe(0);
    expect(skip.stdout).toContain('already 2066x1034');
    expect(readFileSync(committedPath).equals(committedBefore)).toBe(true);
  });

  it('draws the mansion tileset without the old slice teal floors', async () => {
    const image = await decodeImage(path.join(repoRoot, 'public/tilesets/mansion.webp'));
    expect(image.width).toBe(2066);
    expect(image.height).toBe(1034);
    const forbidden = new Set([0x1b6862, 0x0e3f3c, 0x248078, 0x145650, 0x2a7d76]);
    let opaque = 0;
    let bad = 0;
    for (let i = 0; i < image.pixels.length; i += 4) {
      const alpha = image.pixels[i + 3];
      if (alpha === 0) continue;
      opaque += 1;
      const rgb = (image.pixels[i] << 16) | (image.pixels[i + 1] << 8) | image.pixels[i + 2];
      if (forbidden.has(rgb)) bad += 1;
    }
    expect(bad).toBe(0);
    expect(opaque).toBe(2066 * 1034);
  });

  it('keeps monster sprites inside their canvas so nothing is clipped at the border', async () => {
    for (const id of ['wet_shadow', 'mold_rat', 'rag_doll', 'boss_butler']) {
      const image = await decodeImage(path.join(repoRoot, `public/art/sprites/${id}.webp`));
      const alphaAt = (x: number, y: number) => image.pixels[(y * image.width + x) * 4 + 3];
      for (let x = 0; x < image.width; x += 1) {
        expect(alphaAt(x, 0), `${id} top edge`).toBe(0);
        expect(alphaAt(x, image.height - 1), `${id} bottom edge`).toBe(0);
      }
      for (let y = 0; y < image.height; y += 1) {
        expect(alphaAt(0, y), `${id} left edge`).toBe(0);
        expect(alphaAt(image.width - 1, y), `${id} right edge`).toBe(0);
      }
      let opaque = 0;
      for (let i = 3; i < image.pixels.length; i += 4) if (image.pixels[i] > 0) opaque += 1;
      expect(opaque, `${id} opaque pixels`).toBeGreaterThan(400);
    }
    for (const id of [
      'wall_crawler',
      'garden_scarecrow',
      'boss_damp',
      'knight_mannequin',
      'boss_keeper',
      'boss_seversky',
    ]) {
      const image = await decodeImage(path.join(repoRoot, `public/art/sprites/${id}.webp`));
      let opaque = 0;
      let transparent = 0;
      for (let i = 3; i < image.pixels.length; i += 4) {
        if (image.pixels[i]! > 0) opaque += 1;
        if (image.pixels[i] === 0) transparent += 1;
      }
      expect(opaque, `${id} opaque pixels`).toBeGreaterThan(400);
      expect(transparent, `${id} transparent pixels`).toBeGreaterThan(400);
    }
  });

  it('ships painted notes at 640x800 with a torn-paper border and frescoes at 1280x720 (#62)', async () => {
    for (const id of ['note_01', 'note_02', 'note_03']) {
      const image = await decodeImage(path.join(repoRoot, `public/art/notes/${id}.webp`));
      expect([image.width, image.height], id).toEqual([640, 800]);
      // Painted #62 notes are opaque rectangles: the torn edge is painted inside
      // the frame instead of being alpha-cut like the old procedural note_01.
      let transparent = 0;
      for (let i = 3; i < image.pixels.length; i += 4) if (image.pixels[i] === 0) transparent += 1;
      expect(transparent, `${id} transparent pixels`).toBe(0);

      const luminanceAt = (x: number, y: number) => {
        const i = (y * image.width + x) * 4;
        return ((image.pixels[i] ?? 0) + (image.pixels[i + 1] ?? 0) + (image.pixels[i + 2] ?? 0)) / 3;
      };
      // The left border is a textured torn edge, not a flat fill: its brightness
      // varies along the whole height and is darker than the paper center.
      const leftEdge: number[] = [];
      for (let y = 0; y < image.height; y += 1) leftEdge.push(luminanceAt(0, y));
      const edgeRange = Math.max(...leftEdge) - Math.min(...leftEdge);
      const edgeAverage = leftEdge.reduce((sum, value) => sum + value, 0) / leftEdge.length;
      const center = luminanceAt(image.width / 2, image.height / 2);
      expect(edgeRange, `${id} torn left edge`).toBeGreaterThan(20);
      expect(center, `${id} paper center`).toBeGreaterThan(180);
      expect(center - edgeAverage, `${id} edge darker than paper`).toBeGreaterThan(15);
    }
    for (const id of ['fresco_01', 'fresco_02', 'fresco_02_revealed']) {
      const image = await decodeImage(path.join(repoRoot, `public/art/frescoes/${id}.webp`));
      expect([image.width, image.height], id).toEqual([1280, 720]);
    }
  });

  it('ships F7 notes, cassettes and frescoes at the contracted document sizes', async () => {
    for (const id of ['note_04', 'note_05', 'note_06', 'note_07', 'note_08', 'cassette_01', 'cassette_02']) {
      const image = await decodeImage(path.join(repoRoot, `public/art/notes/${id}.webp`));
      expect([image.width, image.height], id).toEqual([640, 800]);
    }
    for (const id of [
      'fresco_03',
      'fresco_04',
      'fresco_04_revealed',
      'fresco_05',
      'fresco_06',
      'fresco_07',
      'fresco_07_revealed',
    ]) {
      const image = await decodeImage(path.join(repoRoot, `public/art/frescoes/${id}.webp`));
      expect([image.width, image.height], id).toEqual([1280, 720]);
    }
  });

  it('compresses PNG sources to lossless WebP with exact pixels and optional source removal', async () => {
    const src = tempDir('compress-src');
    const out = tempDir('compress-out');
    const sourceFile = path.join(src, 'art', 'swatch.png');
    mkdirSync(path.dirname(sourceFile), { recursive: true });
    await sharp({
      create: { width: 4, height: 4, channels: 4, background: { r: 210, g: 60, b: 30, alpha: 1 } },
    })
      .png()
      .toFile(sourceFile);

    const result = runTool('compress-art.mjs', ['--src', src, '--out', out, '--delete-source']);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('art/swatch.png -> art/swatch.webp');
    expect(existsSync(sourceFile)).toBe(false);
    const target = path.join(out, 'art', 'swatch.webp');
    expect(existsSync(target)).toBe(true);
    const webp = readFileSync(target);
    expect(webp.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(webp.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const decoded = await decodeImage(target);
    expect([decoded.width, decoded.height]).toEqual([4, 4]);
    expect([...decoded.pixels.subarray(0, 4)]).toEqual([210, 60, 30, 255]);
  });

  it('compresses deterministically and is a no-op when no PNG remain', async () => {
    const src = tempDir('compress-determinism-src');
    const out1 = tempDir('compress-determinism-out1');
    const out2 = tempDir('compress-determinism-out2');
    const sourceFile = path.join(src, 'art', 'swatch.png');
    mkdirSync(path.dirname(sourceFile), { recursive: true });
    const draw = () =>
      sharp({
        create: { width: 4, height: 4, channels: 4, background: { r: 20, g: 140, b: 210, alpha: 0.5 } },
      })
        .png()
        .toFile(sourceFile);
    await draw();

    const first = runTool('compress-art.mjs', ['--src', src, '--out', out1]);
    expect(first.status, first.stderr).toBe(0);
    const firstBytes = readFileSync(path.join(out1, 'art', 'swatch.webp'));

    const second = runTool('compress-art.mjs', ['--src', src, '--out', out2]);
    expect(second.status, second.stderr).toBe(0);
    const secondBytes = readFileSync(path.join(out2, 'art', 'swatch.webp'));
    expect(secondBytes.equals(firstBytes)).toBe(true);

    const cleanup = runTool('compress-art.mjs', ['--src', src, '--out', out1, '--delete-source']);
    expect(cleanup.status, cleanup.stderr).toBe(0);
    expect(existsSync(sourceFile)).toBe(false);

    const noop = runTool('compress-art.mjs', ['--src', src, '--out', out1, '--delete-source']);
    expect(noop.status, noop.stderr).toBe(0);
    expect(noop.stdout).toContain('art compressed: 0 file(s) to WebP');
    expect(readFileSync(path.join(out1, 'art', 'swatch.webp')).equals(firstBytes)).toBe(true);
  });

  it('validates --quality and encodes lossy WebP only when it is given', async () => {
    const src = tempDir('compress-quality-src');
    const out = tempDir('compress-quality-out');
    const sourceFile = path.join(src, 'art', 'swatch.png');
    mkdirSync(path.dirname(sourceFile), { recursive: true });
    await sharp({
      create: { width: 8, height: 8, channels: 4, background: { r: 90, g: 40, b: 160, alpha: 1 } },
    })
      .png()
      .toFile(sourceFile);

    for (const args of [
      ['--quality', '0'],
      ['--quality', '101'],
      ['--quality', 'abc'],
      ['--quality'],
    ]) {
      const bad = runTool('compress-art.mjs', ['--src', src, '--out', out, ...args]);
      expect(bad.status, args.join(' ')).not.toBe(0);
      expect(bad.stderr, args.join(' ')).toContain('--quality');
      expect(existsSync(path.join(out, 'art', 'swatch.webp'))).toBe(false);
    }

    const ok = runTool('compress-art.mjs', ['--src', src, '--out', out, '--quality', '82']);
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('(quality 82)');
    const target = path.join(out, 'art', 'swatch.webp');
    expect(existsSync(target)).toBe(true);
    const webp = readFileSync(target);
    expect(webp.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(webp.subarray(8, 12).toString('ascii')).toBe('WEBP');
  });
});

async function decodeImage(file: string): Promise<{ width: number; height: number; pixels: Buffer }> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, pixels: data };
}

process.on('exit', () => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});
