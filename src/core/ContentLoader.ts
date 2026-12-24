import { ZodError } from 'zod';
import {
  EncounterSchema,
  EndingSchema,
  EventSchema,
  HeroDefSchema,
  I18nSchema,
  ItemSchema,
  ManifestSchema,
  MonsterSchema,
  NoteSchema,
  PlanSchema,
  RoomSchema,
  TestSaveSchema,
  TmjSchema,
  type EncounterDef,
  type EndingDef,
  type EventDef,
  type HeroDef,
  type I18nTree,
  type ItemDef,
  type Manifest,
  type MonsterDef,
  type NoteDef,
  type PlanDef,
  type RoomDef,
  type TestSaveDef,
} from './schemas';
import { buildRuntime, spawnIndex, type RoomRuntime } from './roomRuntime';

export interface ContentDB {
  manifest: Manifest;
  heroes: HeroDef[];
  items: ItemDef[];
  rooms: RoomDef[];
  events: EventDef[];
  monsters: MonsterDef[];
  encounters: EncounterDef[];
  notes: NoteDef[];
  endings: EndingDef[];
  i18n: I18nTree;
  testSaves: TestSaveDef[];
  /** Mansion plan from `manifest.plan` (or `manifest.files.plan`); optional so synthetic fixtures can omit it. */
  plan?: PlanDef;
  runtime: RoomRuntime[];
  spawns: Record<string, Record<string, { x: number; y: number }>>;
}

function parseJson(path: string, text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'json';
    throw new Error(`${path}: ${message}`);
  }
}

function parseWith<T>(path: string, text: string, schema: { parse: (value: unknown) => T }): T {
  const data = parseJson(path, text);
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof ZodError) {
      const detail = error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ');
      throw new Error(`${path}: ${detail}`);
    }
    throw error;
  }
}

/** Manifest location of the active content pack (`--root public`). */
export const CONTENT_MANIFEST_PATH = 'content/manifest.json';
/** Manifest location of the prototype snapshot (`--root content-src/prototype`, ADR-full-mode §3). */
export const SNAPSHOT_MANIFEST_PATH = 'manifest.json';

export async function loadContent(
  read: (path: string) => Promise<string>,
  manifestPath: string = CONTENT_MANIFEST_PATH,
): Promise<ContentDB> {
  const manifest = parseWith(manifestPath, await read(manifestPath), ManifestSchema);
  const files = manifest.files;
  const heroes = parseWith(files.heroes, await read(files.heroes), HeroDefSchema.array());
  const items = parseWith(files.items, await read(files.items), ItemSchema.array());
  const rooms = parseWith(files.rooms, await read(files.rooms), RoomSchema.array());
  const events = parseWith(files.events, await read(files.events), EventSchema.array());
  const monsters = parseWith(files.monsters, await read(files.monsters), MonsterSchema.array());
  const encounters = parseWith(files.encounters, await read(files.encounters), EncounterSchema.array());
  const notes = parseWith(files.notes, await read(files.notes), NoteSchema.array());
  const endings = parseWith(files.endings, await read(files.endings), EndingSchema.array());
  const i18n = parseWith(files.i18n, await read(files.i18n), I18nSchema);
  const testSaves = parseWith(files.testSaves, await read(files.testSaves), TestSaveSchema.array());
  // Prototype manifest declares top-level `plan` (PLAN §3.1); `files.plan` is a legacy/full fallback.
  const planPath = manifest.plan ?? files.plan;
  const plan = planPath ? parseWith(planPath, await read(planPath), PlanSchema) : undefined;
  const runtime: RoomRuntime[] = [];
  for (const room of rooms) {
    const tmj = parseWith(room.map, await read(room.map), TmjSchema);
    runtime.push(buildRuntime(room.id, tmj));
  }
  return {
    manifest,
    heroes,
    items,
    rooms,
    events,
    monsters,
    encounters,
    notes,
    endings,
    i18n,
    testSaves,
    ...(plan ? { plan } : {}),
    runtime,
    spawns: spawnIndex(runtime),
  };
}

export function signatureOf(content: ContentDB, heroId: string): string {
  return content.heroes.find((hero) => hero.id === heroId)?.uniqueItem ?? '';
}
