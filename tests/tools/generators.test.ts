import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

describe('generator entry points', () => {
  it('exposes separate scripts for maps and art/sound', () => {
    const pkg = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['build:maps']).toBe('node tools/build-maps.mjs');
    expect(pkg.scripts['gen:assets']).toBe('node tools/gen-assets.mjs');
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
    expect(map.tilesets[0].image).toBe('../tilesets/mansion.png');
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

  it('keeps the legacy map spec and Tiled output contract', () => {
    const out = tempDir('maps-legacy');
    const src = tempDir('maps-legacy-src');
    writeSource(src, {
      id: 'legacy_fixture',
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
    expect(map.width).toBe(24);
    expect(map.height).toBe(16);
    expect(map.layers[0].data).toHaveLength(24 * 16);
    expect(map.tilesets[0]).toMatchObject({
      firstgid: 1,
      name: 'mansion',
      tilewidth: 16,
      tileheight: 16,
      tilecount: 32,
      columns: 8,
      image: '../tilesets/mansion.png',
      imagewidth: 128,
      imageheight: 64,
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

  it('art/sound generator writes the same asset contract and no maps', () => {
    const out = tempDir('assets-out');
    const result = runTool('gen-assets.mjs', ['--out', out]);
    expect(result.status).toBe(0);

    const expectedPng: Record<string, [number, number]> = {
      'tilesets/mansion.png': [128, 64],
      'art/sprites/heroes.png': [64, 120],
      'art/portraits.png': [160, 40],
      'art/icons.png': [96, 16],
      'art/sprites/soot.png': [48, 40],
      'art/sprites/shard.png': [40, 48],
      'art/sprites/draft.png': [48, 56],
      'art/sprites/walled.png': [64, 96],
      'art/sprites/glass.png': [16, 16],
      'art/frescoes/hall.png': [192, 128],
      'art/frescoes/hall_revealed.png': [192, 128],
      'art/frescoes/gallery.png': [192, 128],
      'art/frescoes/gallery_revealed.png': [192, 128],
      'audio/explore.wav': [0, 0],
      'audio/battle.wav': [0, 0],
      'audio/hit.wav': [0, 0],
      'audio/heal.wav': [0, 0],
      'audio/ui.wav': [0, 0],
    };
    expect(listFiles(out)).toEqual(Object.keys(expectedPng).sort());

    for (const [file, [width, height]] of Object.entries(expectedPng)) {
      const generated = readFileSync(path.join(out, file));
      if (file.endsWith('.png')) {
        expect(generated.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        expect(generated.readUInt32BE(16)).toBe(width);
        expect(generated.readUInt32BE(20)).toBe(height);
      } else {
        expect(generated.subarray(0, 4).toString('ascii')).toBe('RIFF');
        expect(generated.subarray(8, 12).toString('ascii')).toBe('WAVE');
      }
      const committed = path.join(repoRoot, 'public', file);
      if (existsSync(committed)) expect(generated.equals(readFileSync(committed))).toBe(true);
    }

    expect(existsSync(path.join(out, 'maps'))).toBe(false);
    expect(listFiles(out).some((file) => file.endsWith('.tmj'))).toBe(false);
  });
});

process.on('exit', () => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});
