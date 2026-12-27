import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SNAPSHOT_MANIFEST_PATH, loadContent } from '../../src/core/ContentLoader';
import { MAP_IDS } from '../../src/core/mapIds';
import { validateContent } from '../../src/systems/ContentValidate';
import { ALL_ROOMS, PROTOTYPE_ROOMS } from '../../src/systems/PrototypeSpec';
import { analyzeRooms } from '../../src/systems/PrototypeValidator';

const repoRoot = path.resolve('.');
const publicRoot = path.join(repoRoot, 'public');
const snapshotRoot = path.join(repoRoot, 'content-src', 'prototype');
const srcDir = path.join(repoRoot, 'content-src', 'maps');

async function loadRealContent() {
  return loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
}

async function loadSnapshotContent() {
  return loadContent(
    async (file) => readFileSync(path.join(snapshotRoot, file), 'utf8'),
    SNAPSHOT_MANIFEST_PATH,
  );
}

describe('prototype Z1-Z3 maps', () => {
  it('ships the full-pack 30x14 maps for Z1-Z8 and no legacy 24x16 maps', async () => {
    const content = await loadRealContent();
    const snapshot = await loadSnapshotContent();
    expect(snapshot.rooms.map((room) => room.id)).toEqual([...ALL_ROOMS]);
    expect(content.rooms.map((room) => room.id)).toEqual([
      ...PROTOTYPE_ROOMS,
      'z4_corridor',
      'z4_darkroom',
      'z4_studio',
      'z5_greenhouse',
      'z5_pumproom',
      'z5_gazebo',
      'z6_stairs',
      'z6_workshop',
      'z6_top',
      'z7_entry',
      'z7_vault',
      'z8_gallery',
      'z8_hall',
    ]);
    expect([...MAP_IDS].sort()).toEqual(content.rooms.map((room) => room.id).sort());
    const files = readdirSync(path.join(publicRoot, 'maps'))
      .filter((file) => file.endsWith('.tmj'))
      .sort();
    expect(files).toEqual(content.rooms.map((room) => `${room.id}.tmj`).sort());
    for (const legacy of ['hall', 'corridor', 'gallery', 'study', 'atelier']) {
      expect(files).not.toContain(`${legacy}.tmj`);
    }
    for (const runtime of content.runtime) {
      expect(runtime.width, runtime.id).toBe(30);
      expect(runtime.height, runtime.id).toBe(14);
      expect(runtime.tileWidth, runtime.id).toBe(16);
      expect(runtime.tileHeight, runtime.id).toBe(16);
      expect(runtime.layers, runtime.id).toEqual(['ground', 'walls', 'objects']);
      expect(runtime.tileset, runtime.id).toBe('mansion');
    }
  });

  it('passes prototype validation including the 31-subset BFS on the prototype snapshot', async () => {
    const content = await loadSnapshotContent();
    expect(content.manifest.mode).toBe('prototype');
    expect(validateContent(content, { fileExists: () => true })).toEqual([]);
  });

  it('keeps Z1-Z3 snapshot maps identical to the shared public maps', () => {
    for (const id of PROTOTYPE_ROOMS) {
      const snapshot = readFileSync(path.join(snapshotRoot, 'maps', `${id}.tmj`), 'utf8').replace(/\r\n/g, '\n');
      const shared = readFileSync(path.join(publicRoot, 'maps', `${id}.tmj`), 'utf8').replace(/\r\n/g, '\n');
      expect(snapshot, id).toBe(shared);
    }
  });

  it('keeps the fallen beam separating the z2_corridor west and east components', async () => {
    const content = await loadRealContent();
    const analyses = analyzeRooms(content);
    const corridor = analyses.get('z2_corridor');
    if (!corridor) throw new Error('z2_corridor analysis');
    const west = corridor.spawnComp.get('from_vestibule');
    const east = corridor.spawnComp.get('from_pantry');
    expect(west).toBeDefined();
    expect(east).toBeDefined();
    expect(west).not.toBe(east);
    const service = corridor.approach.get('door_service');
    expect(service?.has(east as number)).toBe(true);
    const kitchen = corridor.approach.get('door_kitchen');
    expect(kitchen?.has(west as number)).toBe(true);
    const runtime = content.runtime.find((room) => room.id === 'z2_corridor');
    if (!runtime) throw new Error('z2_corridor runtime');
    for (let y = 4; y <= 9; y += 1) expect(runtime.blocked[y]?.[18], `beam ${y}`).toBe(true);
  });

  it('wires every rooms.json object and spawn to the generated map and blocks doors/furniture', async () => {
    const content = await loadRealContent();
    for (const room of content.rooms) {
      const runtime = content.runtime.find((entry) => entry.id === room.id);
      if (!runtime) throw new Error(`runtime ${room.id}`);
      const names = new Set(runtime.objects.filter((obj) => obj.name).map((obj) => obj.name));
      for (const exit of room.exits) expect(names.has(exit.object), `${room.id} exit ${exit.object}`).toBe(true);
      for (const interactable of room.interactables) {
        expect(names.has(interactable.object), `${room.id} object ${interactable.object}`).toBe(true);
      }
      for (const [name, spawn] of Object.entries(content.spawns[room.id] ?? {})) {
        expect(runtime.blocked[spawn.y]?.[spawn.x], `${room.id} spawn ${name}`).toBe(false);
      }
    }
    const at = (id: string) => {
      const runtime = content.runtime.find((room) => room.id === id);
      if (!runtime) throw new Error(id);
      return runtime;
    };
    expect(at('z1_vestibule').blocked[3]?.[29]).toBe(true);
    expect(at('z1_porch').blocked[1]?.[13]).toBe(true);
    expect(at('z2_kitchen').blocked[11]?.[29]).toBe(true);
    expect(at('z2_kitchen').blocked[2]?.[4]).toBe(true);
    expect(at('z3_dining').blocked[2]?.[5]).toBe(true);
    expect(at('z3_east_hall').blocked[0]?.[14]).toBe(true);
    expect(at('z3_dining').blocked[10]?.[19]).toBe(false);
  });

  it('keeps the boss_spawn B tile walkable as floor in z3_dining', async () => {
    const content = await loadRealContent();
    const dining = content.runtime.find((room) => room.id === 'z3_dining');
    if (!dining) throw new Error('z3_dining runtime');
    const bossSpawn = dining.objects.find((obj) => obj.name === 'boss_spawn');
    expect(bossSpawn).toMatchObject({ name: 'boss_spawn', x: 19, y: 10 });
    expect(dining.blocked[10]?.[19]).toBe(false);
    const analyses = analyzeRooms(content);
    const analysis = analyses.get('z3_dining');
    expect(analysis?.approach.get('boss_spawn')?.size).toBeGreaterThan(0);
  });

  it('draws the cloakroom wardrobe as colliding furniture tile 11, not the service window', async () => {
    const source = JSON.parse(readFileSync(path.join(srcDir, 'z1_cloakroom.json'), 'utf8')) as {
      rows: string[];
    };
    expect(source.rows[1]?.[4]).toBe('C');
    const tmj = JSON.parse(readFileSync(path.join(publicRoot, 'maps', 'z1_cloakroom.tmj'), 'utf8')) as {
      layers: Array<{ name: string; data?: number[] }>;
    };
    const walls = tmj.layers.find((layer) => layer.name === 'walls');
    if (!walls?.data) throw new Error('z1_cloakroom walls');
    expect(walls.data[1 * 30 + 4]).toBe(12);
    const content = await loadRealContent();
    const cloakroom = content.runtime.find((room) => room.id === 'z1_cloakroom');
    if (!cloakroom) throw new Error('z1_cloakroom runtime');
    expect(cloakroom.blocked[1]?.[4]).toBe(true);
    expect(cloakroom.objects.find((obj) => obj.name === 'wardrobe')).toMatchObject({ x: 4, y: 1, type: 'interact' });
    const east = JSON.parse(readFileSync(path.join(publicRoot, 'maps', 'z3_east_hall.tmj'), 'utf8')) as {
      layers: Array<{ name: string; data?: number[] }>;
    };
    const eastWalls = east.layers.find((layer) => layer.name === 'walls');
    expect(eastWalls?.data?.[14]).toBe(9);
  });

  it('maps floor "wood"/"plaster"/"tile" to distinct ground tiles in the tmj layer', () => {
    const expectedBase: Record<string, number> = { wood: 0, plaster: 4, tile: 20 };
    const values = new Set<number>();
    for (const id of MAP_IDS) {
      const source = JSON.parse(readFileSync(path.join(srcDir, `${id}.json`), 'utf8')) as { floor: string };
      const base = expectedBase[source.floor];
      expect(base, `${id} floor ${source.floor}`).toBeDefined();
      const tmj = JSON.parse(readFileSync(path.join(publicRoot, 'maps', `${id}.tmj`), 'utf8')) as {
        layers: Array<{ name: string; data: number[] }>;
      };
      const ground = tmj.layers.find((layer) => layer.name === 'ground');
      if (!ground) throw new Error(`${id} ground`);
      expect(ground.data.every((gid) => gid === (base as number) + 1), id).toBe(true);
      values.add((base as number) + 1);
    }
    expect([...values].sort((a, b) => a - b)).toEqual([1, 5, 21]);
  });

  it('regenerates identical tmj files and src/core/mapIds.ts deterministically from content-src/maps', () => {
    const sources = readdirSync(srcDir)
      .filter((file) => file.endsWith('.json'))
      .sort();
    expect(sources).toEqual([...MAP_IDS].map((id) => `${id}.json`).sort());
    for (const file of sources) {
      const source = JSON.parse(readFileSync(path.join(srcDir, file), 'utf8')) as {
        id: string;
        width: number;
        height: number;
        rows: string[];
      };
      expect(source.width).toBe(30);
      expect(source.height).toBe(14);
      expect(source.rows).toHaveLength(14);
      for (const row of source.rows) expect(row).toHaveLength(30);
    }
    const out = mkdtempSync(path.join(os.tmpdir(), 'last-fresco-maps-'));
    const mapIdsOut = path.join(out, 'mapIds.ts');
    try {
      const result = spawnSync(
        process.execPath,
        [path.join(repoRoot, 'tools', 'build-maps.mjs'), '--src', srcDir, '--out', out, '--map-ids', mapIdsOut],
        { cwd: repoRoot, encoding: 'utf8' },
      );
      expect(result.status, result.stderr).toBe(0);
      for (const id of MAP_IDS) {
        const generated = readFileSync(path.join(out, 'maps', `${id}.tmj`), 'utf8');
        const committed = readFileSync(path.join(publicRoot, 'maps', `${id}.tmj`), 'utf8');
        expect(generated, id).toBe(committed);
      }
      const normalizeEol = (text: string) => text.replace(/\r\n/g, '\n');
      const generatedMapIds = normalizeEol(readFileSync(mapIdsOut, 'utf8'));
      const committedMapIds = normalizeEol(readFileSync(path.join(repoRoot, 'src', 'core', 'mapIds.ts'), 'utf8'));
      expect(generatedMapIds).toBe(committedMapIds);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
