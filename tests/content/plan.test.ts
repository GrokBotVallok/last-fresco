import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadContent, type ContentDB } from '../../src/core/ContentLoader';
import { PlanSchema, type PlanDef } from '../../src/core/schemas';
import { validateContent } from '../../src/systems/ContentValidate';
import { PLAN_FOG_IDS, PLAN_ROOM_IDS } from '../../src/systems/PrototypeSpec';
import { lieLinks } from '../../src/ui/views';
import { validateAt } from '../../tools/validate-content';
import { buildPrototypeContent, clonePrototype, writePrototypeRoot } from './prototypeFixture';

const opts = { fileExists: () => true } as const;
const shippedPlanPath = path.resolve('public/content/plan.json');

const tempDirs: string[] = [];

function tempRoot(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'last-fresco-plan-'));
  tempDirs.push(dir);
  writePrototypeRoot(dir);
  return dir;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('PlanSchema (#35)', () => {
  it('parses the shipped public/content/plan.json', () => {
    const plan = PlanSchema.parse(JSON.parse(readFileSync(shippedPlanPath, 'utf8')) as unknown);
    expect(plan.width).toBe(300);
    expect(plan.height).toBe(200);
    expect(plan.rooms.map((room) => room.id)).toEqual([
      ...PLAN_ROOM_IDS,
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
    expect(plan.fog).toEqual([]);
    expect(plan.rooms.every((room) => room.links.length > 0)).toBe(true);
  });

  it('rejects malformed plan structures and unknown fields', () => {
    const plan = JSON.parse(readFileSync(shippedPlanPath, 'utf8')) as PlanDef;
    expect(PlanSchema.safeParse(plan).success).toBe(true);
    expect(PlanSchema.safeParse({ ...plan, extra: true }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, width: 0 }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, rooms: [] }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, fog: undefined }).success).toBe(false);
    const room = plan.rooms[0]!;
    expect(PlanSchema.safeParse({ ...plan, rooms: [{ ...room, w: 0 }] }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, rooms: [{ ...room, x: -1 }] }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, rooms: [{ ...room, extra: 1 }] }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, rooms: [{ ...room, links: [''] }] }).success).toBe(false);
    expect(
      PlanSchema.safeParse({
        ...plan,
        fog: [{ id: 'east_wing', labelKey: 'map.east_wing', x: 0, y: 0, w: 10, h: 1.5 }],
      }).success,
    ).toBe(false);
  });
});

describe('ContentLoader plan loading (#35)', () => {
  it('loads ContentDB.plan from the shipped public manifest', async () => {
    const content = await loadContent(async (file) => readFileSync(path.resolve('public', file), 'utf8'));
    const expected = PlanSchema.parse(JSON.parse(readFileSync(shippedPlanPath, 'utf8')) as unknown);
    expect(content.manifest.plan).toBe('content/plan.json');
    expect(content.plan).toEqual(expected);
  });

  it('loads plan from a synthetic root and supports manifest.files.plan', async () => {
    const root = tempRoot();
    const rootContent = await loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'));
    expect(rootContent.plan).toEqual(buildPrototypeContent().plan);

    const manifestPath = path.join(root, 'content/manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      plan?: string;
      files: Record<string, string>;
    };
    manifest.files.plan = manifest.plan!;
    delete manifest.plan;
    writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');
    const viaFiles = await loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'));
    expect(viaFiles.plan).toEqual(rootContent.plan);
  });

  it('throws a readable error for a schema-invalid plan file', async () => {
    const root = tempRoot();
    const manifest = JSON.parse(readFileSync(path.join(root, 'content/manifest.json'), 'utf8')) as {
      plan: string;
    };
    writeFileSync(path.join(root, manifest.plan), JSON.stringify({ width: 1, height: 1, rooms: [] }), 'utf8');
    await expect(loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'))).rejects.toThrow(
      /content\/plan\.json: rooms/,
    );
  });
});

describe('ContentValidate plan rules (#35)', () => {
  it('accepts the valid prototype plan', () => {
    expect(validateContent(buildPrototypeContent(), opts)).toEqual([]);
  });

  it('requires content.plan and manifest.plan in prototype mode', () => {
    const missing = clonePrototype();
    delete missing.plan;
    const missingErrors = validateContent(missing, opts);
    expect(missingErrors.some((error) => error.includes('missing plan content/plan.json'))).toBe(true);
    expect(missingErrors.some((error) => error.includes('prototype: missing plan'))).toBe(true);

    const wrongManifest = clonePrototype();
    wrongManifest.manifest.plan = 'content/other.json';
    const manifestErrors = validateContent(wrongManifest, opts);
    expect(manifestErrors).toContain('prototype: manifest.plan must be content/plan.json');
  });

  it('defines generic plan-link behavior for linked, unlinked and omitted plans', () => {
    // Generic/full content without a plan and without a manifest link is valid.
    const omitted = clonePrototype();
    delete omitted.plan;
    delete omitted.manifest.plan;
    delete omitted.manifest.files.plan;
    const omittedErrors = validateContent(omitted, { ...opts, mode: 'full' });
    // Full mode runs validateFull as well; only generic errors are relevant to the
    // link contract here (the full pack requires its 22-room plan).
    expect(omittedErrors.filter((error) => !error.startsWith('full:')).some((error) => error.includes('plan'))).toBe(
      false,
    );
    expect(omittedErrors.some((error) => error.startsWith('full:') && error.includes('plan'))).toBe(true);

    // A loaded plan must be declared in the manifest (reverse link contract).
    const unlinked = clonePrototype();
    delete unlinked.manifest.plan;
    delete unlinked.manifest.files.plan;
    expect(validateContent(unlinked, { ...opts, mode: 'full' })).toContain('plan is not linked from manifest');

    // The files.plan fallback satisfies the generic link contract, but prototype
    // mode still requires the top-level manifest.plan from PLAN §3.1.
    const viaFiles = clonePrototype();
    viaFiles.manifest.files.plan = viaFiles.manifest.plan!;
    delete viaFiles.manifest.plan;
    const filesErrors = validateContent(viaFiles, opts);
    expect(filesErrors).not.toContain('plan is not linked from manifest');
    expect(filesErrors).toContain('prototype: manifest.plan must be content/plan.json');
  });

  it('checks the canonical nine rooms and east-wing fog', () => {
    const missingRoom = clonePrototype();
    missingRoom.plan!.rooms = missingRoom.plan!.rooms.filter((room) => room.id !== 'z1_cloakroom');
    missingRoom.plan!.rooms = missingRoom.plan!.rooms.map((room) => ({
      ...room,
      links: room.links.filter((link) => link !== 'z1_cloakroom'),
    }));
    expect(validateContent(missingRoom, opts)).toContain('prototype: missing plan room z1_cloakroom');

    const extraRoom = clonePrototype();
    extraRoom.plan!.rooms.push({
      id: 'z4_corridor',
      labelKey: 'room.z4_corridor',
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      links: [],
    });
    expect(validateContent(extraRoom, opts)).toContain('prototype: unexpected plan room z4_corridor');

    const missingFog = clonePrototype();
    missingFog.plan!.fog = [];
    expect(validateContent(missingFog, opts)).toContain('prototype: missing plan fog east_wing');

    const extraFog = clonePrototype();
    extraFog.plan!.fog.push({ id: 'west_wing', labelKey: 'map.east_wing', x: 0, y: 0, w: 10, h: 10 });
    expect(validateContent(extraFog, opts)).toContain('prototype: unexpected plan fog west_wing');
  });

  it('rejects rooms and fog outside plan bounds and duplicate ids', () => {
    const outside = clonePrototype();
    const porch = outside.plan!.rooms.find((room) => room.id === 'z1_porch')!;
    porch.x = outside.plan!.width - porch.w + 1;
    const fog = outside.plan!.fog[0]!;
    fog.y = outside.plan!.height - fog.h + 1;
    const errors = validateContent(outside, opts);
    expect(errors).toContain('plan room z1_porch outside plan bounds');
    expect(errors).toContain('plan fog east_wing outside plan bounds');

    const duplicate = clonePrototype();
    duplicate.plan!.rooms.push({ ...duplicate.plan!.rooms[0]! });
    duplicate.plan!.fog.push({ ...duplicate.plan!.fog[0]! });
    const duplicateErrors = validateContent(duplicate, opts);
    expect(duplicateErrors).toContain('duplicate plan room:z1_porch');
    expect(duplicateErrors).toContain('duplicate plan fog:east_wing');

    const collision = clonePrototype();
    collision.plan!.fog[0]!.id = 'z1_porch';
    collision.plan!.fog[0]!.labelKey = 'room.z1_porch';
    expect(validateContent(collision, opts)).toContain('plan fog z1_porch collides with a room');
  });

  it('rejects broken, duplicate, self and asymmetric links', () => {
    const unknown = clonePrototype();
    const cloakroom = unknown.plan!.rooms.find((room) => room.id === 'z1_cloakroom')!;
    cloakroom.links.push('missing_room');
    expect(validateContent(unknown, opts)).toContain(
      'plan link z1_cloakroom:missing_room references unknown room',
    );

    const duplicate = clonePrototype();
    duplicate.plan!.rooms.find((room) => room.id === 'z1_porch')!.links.push('z1_vestibule');
    expect(validateContent(duplicate, opts)).toContain('duplicate plan link z1_porch:z1_vestibule');

    const self = clonePrototype();
    self.plan!.rooms.find((room) => room.id === 'z1_porch')!.links.push('z1_porch');
    expect(validateContent(self, opts)).toContain('plan link z1_porch links to itself');

    const asymmetric = clonePrototype();
    const vestibule = asymmetric.plan!.rooms.find((room) => room.id === 'z1_vestibule')!;
    vestibule.links = vestibule.links.filter((link) => link !== 'z1_porch');
    expect(validateContent(asymmetric, opts)).toContain('plan link z1_porch:z1_vestibule is not symmetric');
  });

  it('requires plan label texts and a connected link graph', () => {
    const missingLabel = clonePrototype();
    const rooms = missingLabel.i18n.room as Record<string, unknown>;
    delete rooms.z1_porch;
    const map = missingLabel.i18n.map as Record<string, unknown>;
    delete map.east_wing;
    const labelErrors = validateContent(missingLabel, opts);
    expect(labelErrors).toContain('missing text room.z1_porch');
    expect(labelErrors).toContain('missing text map.east_wing');

    const disconnected = clonePrototype();
    for (const id of ['z3_parlor', 'z3_dining', 'z3_east_hall']) {
      const room = disconnected.plan!.rooms.find((entry) => entry.id === id)!;
      room.links = room.links.filter((link) => !['z3_parlor', 'z3_dining', 'z3_east_hall'].includes(link));
    }
    const connectErrors = validateContent(disconnected, opts);
    expect(connectErrors).toContain('prototype: plan is disconnected from z1_porch: z3_dining');
    expect(connectErrors).toContain('prototype: plan is disconnected from z1_porch: z3_east_hall');
  });
});

describe('map false topology over the shipped plan (#131)', () => {
  it('rotates every lie link to a room that exists in the plan and never keeps the truth', () => {
    const plan = PlanSchema.parse(JSON.parse(readFileSync(shippedPlanPath, 'utf8')) as unknown);
    const ids = plan.rooms.map((room) => room.id);
    for (const room of plan.rooms) {
      const links = lieLinks(room, ids);
      expect(links).toHaveLength(room.links.length);
      for (const link of links) expect(ids).toContain(link);
      if (room.links.length >= 2) expect(links).not.toEqual(room.links);
    }
  });
});

describe('validate-content integration (#35)', () => {
  it('loads and validates plan.json through validateAt on a synthetic root', async () => {
    const root = tempRoot();
    const result = await validateAt(root);
    expect(result.errors).toEqual([]);
    expect(result.content.plan?.rooms).toHaveLength(PLAN_ROOM_IDS.length);
    expect(result.content.plan?.fog.map((entry) => entry.id)).toEqual([...PLAN_FOG_IDS]);

    const planPath = path.join(root, 'content/plan.json');
    const plan = JSON.parse(readFileSync(planPath, 'utf8')) as PlanDef;
    plan.rooms = plan.rooms.filter((room) => room.id !== 'z1_cloakroom');
    writeFileSync(planPath, JSON.stringify(plan), 'utf8');
    const broken = await validateAt(root);
    expect(broken.errors.some((error) => error.includes('prototype: missing plan room z1_cloakroom'))).toBe(true);
  });

  it('keeps the ContentDB contract usable when plan is absent (synthetic fixtures)', () => {
    const db: ContentDB = { ...buildPrototypeContent() };
    delete db.plan;
    const errors = validateContent(db, { ...opts, mode: 'full' });
    expect(errors).toContain('missing plan content/plan.json');
    expect(errors).not.toContain('prototype: missing plan');
  });
});
