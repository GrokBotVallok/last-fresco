import { SCHEMA_VERSION, SAVE_KEY as LEGACY_SAVE_KEY } from '../core/constants';
import {
  GameStateSchema,
  type FloorItem,
  type GameState,
  type GroupState,
  type HeroState,
} from '../core/schemas';

export const SAVE_SLOT_KEYS = ['game.save.v2.slot1', 'game.save.v2.slot2', 'game.save.v2.slot3'] as const;
export const SAVE_AUTO_KEY = 'game.save.v2.auto';
export const SAVE_KEYS = [SAVE_SLOT_KEYS[0], SAVE_SLOT_KEYS[1], SAVE_SLOT_KEYS[2], SAVE_AUTO_KEY] as const;
export { LEGACY_SAVE_KEY };
export const SAVE_REJECTED_MESSAGE = 'Сохранение повреждено или создано другой версией';

/** Legacy vertical-slice state contract version (`migrateToV2`). */
const SAVE_SCHEMA_V1 = 1;
/** Pre-v3 state contract version (legacy v2 saves, migrated to v3 by `MIGRATIONS[2]`). */
const SAVE_SCHEMA_V2 = 2;

/** Save formats accepted by `importSaveText`: v1, v2 and the current v3 (ADR-full-mode §4). */
const IMPORTABLE_SAVE_VERSIONS = [SAVE_SCHEMA_V1, SAVE_SCHEMA_V2, SCHEMA_VERSION] as const;

export interface SaveBlob {
  savedAt: string;
  label: string;
  state: GameState;
}

export interface SaveStore {
  slots: [SaveBlob | null, SaveBlob | null, SaveBlob | null];
  autosave: SaveBlob | null;
  /** Problems found while reading legacy or v2 entries; valid slots are still returned. */
  errors: SaveError[];
}

export interface SaveContext {
  /** Hero ids from the current content (`content.heroes`). Unknown heroes reject the save. */
  knownHeroIds: Iterable<string>;
  /** Entry tile per room, used to place legacy string floor items. */
  roomEntry?: Record<string, { x: number; y: number }>;
}

/** Structural subset of ContentDB needed to build a save context. */
export interface SaveContentSource {
  heroes: readonly { id: string }[];
  spawns: Record<string, Record<string, { x: number; y: number }>>;
}

export class SaveError extends Error {
  constructor(
    readonly code: string,
    message = SAVE_REJECTED_MESSAGE,
  ) {
    super(message);
    this.name = 'SaveError';
  }
}

export function saveErrorMessage(error: unknown): string {
  return error instanceof SaveError ? error.message : SAVE_REJECTED_MESSAGE;
}

const ENTRY_SPAWNS = ['entry', 'entry_b', 'party', 'party_a'];

function pickEntryTile(spawns: Record<string, { x: number; y: number }>): { x: number; y: number } | null {
  for (const name of ENTRY_SPAWNS) {
    const tile = spawns[name];
    if (tile) return { x: tile.x, y: tile.y };
  }
  for (const [name, tile] of Object.entries(spawns)) {
    if (name.startsWith('from_')) return { x: tile.x, y: tile.y };
  }
  const first = Object.values(spawns)[0];
  return first ? { x: first.x, y: first.y } : null;
}

/** Builds the required read/load context from the loaded content database. */
export function saveContextFor(content: SaveContentSource): SaveContext {
  const roomEntry: Record<string, { x: number; y: number }> = {};
  for (const [roomId, spawns] of Object.entries(content.spawns)) {
    const tile = pickEntryTile(spawns);
    if (tile) roomEntry[roomId] = tile;
  }
  return { knownHeroIds: content.heroes.map((hero) => hero.id), roomEntry };
}

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function entryTileFor(context: SaveContext, roomId: string): { x: number; y: number } {
  const tile = context.roomEntry?.[roomId];
  if (!tile) throw new SaveError(`save.floor:${roomId}`);
  return tile;
}

function migrateFloorEntry(
  out: Record<string, FloorItem[]>,
  roomId: string,
  itemId: string,
  x: unknown,
  y: unknown,
  fallback: { x: number; y: number },
): void {
  const px = Number(x);
  const py = Number(y);
  const item: FloorItem = {
    itemId,
    x: Number.isFinite(px) ? px : fallback.x,
    y: Number.isFinite(py) ? py : fallback.y,
  };
  const list = out[roomId] ?? [];
  list.push(item);
  out[roomId] = list;
}

function activeRoomFromRaw(raw: RawRecord): string | null {
  const groups = Array.isArray(raw.groups) ? raw.groups : [];
  const groupRecords = groups.filter(isRecord);
  const activeId = typeof raw.activeGroupId === 'string' ? raw.activeGroupId : '';
  const group = groupRecords.find((entry) => entry.id === activeId) ?? groupRecords[0];
  return group && typeof group.roomId === 'string' ? group.roomId : null;
}

/**
 * v1 stored floor loot as a flat list `{ itemId, roomId, x, y }`; v2 keys it by room.
 * Legacy string entries become items on the room entry tile from current content.
 */
function migrateFloorItems(
  raw: unknown,
  context: SaveContext,
  defaultRoomId: string | null,
): Record<string, FloorItem[]> {
  const out: Record<string, FloorItem[]> = {};
  const place = (roomId: string, itemId: string, x: unknown, y: unknown): void => {
    const tile = entryTileFor(context, roomId);
    migrateFloorEntry(out, roomId, itemId, x, y, tile);
  };

  if (isRecord(raw)) {
    for (const [roomId, list] of Object.entries(raw)) {
      if (typeof list === 'string') {
        place(roomId, list, undefined, undefined);
        continue;
      }
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (typeof entry === 'string') {
          place(roomId, entry, undefined, undefined);
          continue;
        }
        if (!isRecord(entry) || typeof entry.itemId !== 'string') continue;
        place(roomId, entry.itemId, entry.x, entry.y);
      }
    }
    return out;
  }

  if (!Array.isArray(raw)) return out;
  for (const entry of raw) {
    if (typeof entry === 'string') {
      if (!defaultRoomId) throw new SaveError('save.floor:unknown');
      place(defaultRoomId, entry, undefined, undefined);
      continue;
    }
    if (!isRecord(entry) || typeof entry.itemId !== 'string') continue;
    const roomId = typeof entry.roomId === 'string' && entry.roomId.length > 0 ? entry.roomId : defaultRoomId;
    if (!roomId) throw new SaveError('save.floor:unknown');
    place(roomId, entry.itemId, entry.x, entry.y);
  }
  return out;
}

/**
 * v0/v1 -> v2 migration. v1 fields `charges` and `stepsSinceEncounter` are
 * dropped; the v3-only fields (`timers`/`repaint`/`finalChoice`) are filled by
 * `migrateToV3` in the next chain step.
 */
function migrateToV2(input: RawRecord, context: SaveContext): RawRecord {
  const out: RawRecord = { ...input };

  out.floorItems = migrateFloorItems(input.floorItems, context, activeRoomFromRaw(input));
  out.deaths = Array.isArray(input.deaths) ? input.deaths : [];

  const storyBag = Array.isArray(input.storyBag)
    ? [...new Set(input.storyBag.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0))]
    : [];
  out.storyBag = storyBag;

  const counters: Record<string, number> = {};
  if (isRecord(input.counters)) {
    for (const [key, value] of Object.entries(input.counters)) {
      if (typeof value === 'number' && Number.isFinite(value)) counters[key] = Math.max(0, Math.trunc(value));
    }
  }
  if (counters.truth_count == null) counters.truth_count = 0;
  if (counters.encounter_cooldown == null) counters.encounter_cooldown = 0;
  out.counters = counters;

  out.notesFound = Array.isArray(input.notesFound)
    ? input.notesFound.filter((entry): entry is string => typeof entry === 'string')
    : [];
  out.roomsVisited = Array.isArray(input.roomsVisited)
    ? input.roomsVisited.filter((entry): entry is string => typeof entry === 'string')
    : [];

  const flags: Record<string, boolean> = {};
  if (isRecord(input.flags)) {
    for (const [key, value] of Object.entries(input.flags)) {
      if (typeof value === 'boolean') flags[key] = value;
    }
  }
  out.flags = flags;

  delete out.charges;
  delete out.stepsSinceEncounter;
  out.schemaVersion = SAVE_SCHEMA_V2;
  return out;
}

/**
 * v2 -> v3 migration (ADR-full-mode §4.2): keeps all v2 data and fills the
 * typed v3 fields with safe defaults (`finalChoice: null`, `repaint: {}`,
 * `timers: []`) without losing progress. Covered by the prototype v2 fixture
 * (`tests/fixtures/saves/`) for manual slot, autosave and export/import.
 */
function migrateToV3(input: RawRecord): RawRecord {
  const out: RawRecord = { ...input };
  out.timers = Array.isArray(input.timers) ? input.timers : [];
  out.repaint = isRecord(input.repaint) ? input.repaint : {};
  out.finalChoice =
    typeof input.finalChoice === 'string' && input.finalChoice.length > 0 ? input.finalChoice : null;
  out.schemaVersion = SCHEMA_VERSION;
  return out;
}

type Migration = (raw: RawRecord, context: SaveContext) => RawRecord;

const MIGRATIONS: Record<number, Migration> = {
  0: migrateToV2,
  1: migrateToV2,
  [SAVE_SCHEMA_V2]: migrateToV3,
};

function parseState(raw: RawRecord): GameState {
  const result = GameStateSchema.safeParse(raw);
  if (!result.success) throw new SaveError('save.invalid');
  return result.data;
}

/**
 * Enforce the party invariants from 02 §3.1: 1–2 living groups of 1–3 living heroes,
 * every living hero belongs to exactly one group, `groupId` agrees with the group,
 * dead heroes are not in `members`, and `activeGroupId` points at a living group.
 * Saves are always checked against the current content hero ids.
 */
function normalizeState(state: GameState, canonicalGroupIds: boolean, context: SaveContext): GameState {
  const known = new Set(context.knownHeroIds);
  const heroIds = new Set<string>();
  for (const hero of state.heroes) {
    if (heroIds.has(hero.id)) throw new SaveError('save.heroes');
    if (!known.has(hero.id)) throw new SaveError(`save.heroes:${hero.id}`);
    heroIds.add(hero.id);
  }

  const seenGroupIds = new Set<string>();
  for (const group of state.groups) {
    if (seenGroupIds.has(group.id)) throw new SaveError('save.groups');
    seenGroupIds.add(group.id);
    for (const member of group.members) {
      if (!heroIds.has(member)) throw new SaveError(`save.heroes:${member}`);
    }
  }

  const living = new Set(state.heroes.filter((hero) => hero.alive).map((hero) => hero.id));

  interface Shell {
    id: string;
    roomId: string;
    x: number;
    y: number;
    dir: GroupState['dir'];
    members: string[];
  }
  const shells: Shell[] = state.groups.map((group) => ({
    id: group.id,
    roomId: group.roomId,
    x: group.x,
    y: group.y,
    dir: group.dir,
    members: [],
  }));

  const seenMembers = new Set<string>();
  const pending: string[] = [];
  for (let index = 0; index < state.groups.length; index += 1) {
    const source = state.groups[index]!;
    const shell = shells[index]!;
    for (const member of source.members) {
      if (!living.has(member) || seenMembers.has(member)) continue;
      seenMembers.add(member);
      if (shell.members.length < 3) shell.members.push(member);
      else pending.push(member);
    }
  }
  for (const hero of state.heroes) {
    if (!hero.alive || seenMembers.has(hero.id)) continue;
    seenMembers.add(hero.id);
    pending.push(hero.id);
  }

  for (const heroId of pending) {
    let target = shells.find((shell) => shell.members.length < 3);
    if (!target) {
      if (shells.length >= 2) throw new SaveError('save.groups');
      const base = shells[0];
      if (!base) throw new SaveError('save.groups');
      target = {
        id: `__extra_${shells.length}`,
        roomId: base.roomId,
        x: base.x,
        y: base.y,
        dir: base.dir,
        members: [],
      };
      shells.push(target);
    }
    target.members.push(heroId);
  }

  const filled = shells.filter((shell) => shell.members.length > 0);
  if (filled.length === 0 || filled.length > 2) throw new SaveError('save.groups');

  const activeShell = filled.find((shell) => shell.id === state.activeGroupId) ?? filled[0]!;
  const ids = new Map<string, string>();
  filled.forEach((shell, index) => {
    ids.set(shell.id, canonicalGroupIds ? (index === 0 ? 'group_a' : 'group_b') : shell.id);
  });

  const heroGroup = new Map<string, string>();
  const groups: GroupState[] = filled.map((shell) => {
    const id = ids.get(shell.id)!;
    for (const member of shell.members) heroGroup.set(member, id);
    return {
      id,
      members: [...shell.members],
      roomId: shell.roomId,
      x: shell.x,
      y: shell.y,
      dir: shell.dir,
    };
  });

  const heroes: HeroState[] = state.heroes.map((hero) => {
    if (!hero.alive) return hero.groupId === '' ? hero : { ...hero, groupId: '' };
    const groupId = heroGroup.get(hero.id);
    if (!groupId) throw new SaveError('save.groups');
    return hero.groupId === groupId ? hero : { ...hero, groupId };
  });

  return {
    ...state,
    heroes,
    groups,
    activeGroupId: ids.get(activeShell.id)!,
  };
}

export function migrate(input: unknown, context: SaveContext): GameState {
  if (!isRecord(input)) throw new SaveError('save.bad');
  let raw: RawRecord = { ...input };
  const initialVersion = Number(raw.schemaVersion ?? 0);
  let guard = 0;
  while ((raw.schemaVersion ?? 0) !== SCHEMA_VERSION) {
    const version = Number(raw.schemaVersion ?? 0);
    const migrateVersion = MIGRATIONS[version];
    if (!migrateVersion) throw new SaveError(`save.schema:${version}`);
    raw = migrateVersion(raw, context);
    guard += 1;
    if (guard > 8) throw new SaveError('save.loop');
  }
  const parsed = parseState(raw);
  const migrated = initialVersion < SCHEMA_VERSION;
  const normalized = normalizeState(parsed, migrated, context);
  if (!migrated) return normalized;
  // Re-parse only after the legacy rewrite, so the returned contract matches SCHEMA_VERSION (v3).
  return parseState(normalized as unknown as RawRecord);
}

function decodeBlob(raw: unknown, context: SaveContext): SaveBlob | null {
  if (raw == null) return null;
  if (!isRecord(raw)) throw new SaveError('save.blob');
  if (raw.state == null) throw new SaveError('save.blob');
  return {
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
    label: typeof raw.label === 'string' ? raw.label : '',
    state: migrate(raw.state, context),
  };
}

function decodeKey(storage: Storage, key: string, context: SaveContext): SaveBlob | null {
  const text = storage.getItem(key);
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new SaveError('save.corrupt');
  }
  return decodeBlob(parsed, context);
}

export function emptyStore(): SaveStore {
  return { slots: [null, null, null], autosave: null, errors: [] };
}

/**
 * Best-effort one-way migration of the legacy v1 container into v2 keys.
 * Existing v2 entries win. Rejected or corrupt legacy records are skipped and
 * quarantined in place: the legacy key is kept and valid v2 slots stay usable.
 * A corrupt/invalid v2 key also keeps the legacy container as a backup.
 * Write failures roll back the keys written in this pass and propagate.
 */
function migrateLegacyIfNeeded(storage: Storage, context: SaveContext): SaveError[] {
  const issues: SaveError[] = [];
  const text = storage.getItem(LEGACY_SAVE_KEY);
  if (!text) return issues;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    issues.push(new SaveError('save.corrupt'));
    return issues;
  }
  if (!isRecord(parsed)) {
    issues.push(new SaveError('save.corrupt'));
    return issues;
  }
  const legacySlots = Array.isArray(parsed.slots) ? parsed.slots : [];
  const pending: [string, unknown][] = [
    [SAVE_SLOT_KEYS[0], legacySlots[0]],
    [SAVE_SLOT_KEYS[1], legacySlots[1]],
    [SAVE_SLOT_KEYS[2], legacySlots[2]],
    [SAVE_AUTO_KEY, parsed.autosave ?? null],
  ];
  const ready: [string, SaveBlob][] = [];
  let preserveLegacy = false;
  for (const [key, raw] of pending) {
    if (raw == null) continue;
    const hasV2 = storage.getItem(key) !== null;
    let legacyBlob: SaveBlob | null = null;
    try {
      legacyBlob = decodeBlob(raw, context);
    } catch (error) {
      preserveLegacy = true;
      issues.push(error instanceof SaveError ? error : new SaveError('save.corrupt'));
    }
    if (hasV2) {
      try {
        decodeKey(storage, key, context);
      } catch {
        // The v2 key is unreadable; keep the legacy data as a backup.
        preserveLegacy = true;
      }
      continue;
    }
    if (legacyBlob) ready.push([key, legacyBlob]);
  }
  const written: string[] = [];
  try {
    for (const [key, blob] of ready) {
      storage.setItem(key, JSON.stringify(blob));
      written.push(key);
    }
  } catch (error) {
    for (const key of written) storage.removeItem(key);
    throw error;
  }
  if (!preserveLegacy) storage.removeItem(LEGACY_SAVE_KEY);
  return issues;
}

function readV2Store(storage: Storage, context: SaveContext, issues: SaveError[]): SaveStore {
  const read = (key: string): SaveBlob | null => {
    try {
      return decodeKey(storage, key, context);
    } catch (error) {
      issues.push(error instanceof SaveError ? error : new SaveError('save.corrupt'));
      return null;
    }
  };
  const slots = SAVE_SLOT_KEYS.map((key) => read(key));
  return {
    slots: [slots[0] ?? null, slots[1] ?? null, slots[2] ?? null],
    autosave: read(SAVE_AUTO_KEY),
    errors: issues.slice(),
  };
}

export function readStore(storage: Storage, context: SaveContext): SaveStore {
  const issues = migrateLegacyIfNeeded(storage, context);
  return readV2Store(storage, context, issues);
}

export function saveToSlot(
  storage: Storage,
  slot: 0 | 1 | 2,
  state: GameState,
  label: string,
  context: SaveContext,
  now = new Date(),
): SaveBlob {
  const blob: SaveBlob = { savedAt: now.toISOString(), label, state: migrate(state, context) };
  migrateLegacyIfNeeded(storage, context);
  storage.setItem(SAVE_SLOT_KEYS[slot], JSON.stringify(blob));
  return blob;
}

export function loadSlot(storage: Storage, slot: 0 | 1 | 2, context: SaveContext): GameState | null {
  migrateLegacyIfNeeded(storage, context);
  return decodeKey(storage, SAVE_SLOT_KEYS[slot], context)?.state ?? null;
}

export function autosave(
  storage: Storage,
  state: GameState,
  label: string,
  context: SaveContext,
  now = new Date(),
): SaveBlob {
  const blob: SaveBlob = { savedAt: now.toISOString(), label, state: migrate(state, context) };
  migrateLegacyIfNeeded(storage, context);
  storage.setItem(SAVE_AUTO_KEY, JSON.stringify(blob));
  return blob;
}

export function loadAutosave(storage: Storage, context: SaveContext): GameState | null {
  migrateLegacyIfNeeded(storage, context);
  return decodeKey(storage, SAVE_AUTO_KEY, context)?.state ?? null;
}

export type SaveSlot = 0 | 1 | 2;
export type SaveTarget = SaveSlot | 'auto';

export function saveKeyFor(target: SaveTarget): string {
  return target === 'auto' ? SAVE_AUTO_KEY : SAVE_SLOT_KEYS[target];
}

/** Raw JSON stored for a slot/autosave, exactly as kept in `localStorage`. */
export function exportSaveText(storage: Storage, target: SaveTarget): string | null {
  return storage.getItem(saveKeyFor(target));
}

/** Manual slot deletion; the autosave cannot be deleted from the UI (03 §4.1). */
export function deleteSaveSlot(storage: Storage, target: SaveSlot): void {
  storage.removeItem(SAVE_SLOT_KEYS[target]);
}

/**
 * Parses an exported save file (blob `{savedAt,label,state}` or raw v1/v2/v3
 * `GameState`), migrates older versions to `SCHEMA_VERSION` and writes it into
 * a manual slot 1-3.
 * The autosave is never touched. Throws `SaveError` with `save.import.*` codes
 * for malformed files, unsupported versions and storage write failures.
 */
export function importSaveText(
  text: string,
  slot: SaveSlot,
  storage: Storage,
  context: SaveContext,
  now = new Date(),
): SaveBlob {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new SaveError('save.import.format');
  }
  if (!isRecord(parsed)) throw new SaveError('save.import.format');
  const rawState = isRecord(parsed.state) ? parsed.state : parsed;
  if (!('schemaVersion' in rawState)) throw new SaveError('save.import.format');
  const version = Number(rawState.schemaVersion);
  if (!IMPORTABLE_SAVE_VERSIONS.some((supported) => supported === version)) {
    throw new SaveError('save.import.version');
  }
  let state: GameState;
  try {
    state = migrate(rawState, context);
  } catch (error) {
    if (error instanceof SaveError && error.code.startsWith('save.schema:')) {
      throw new SaveError('save.import.version');
    }
    throw new SaveError('save.import.format');
  }
  const blob: SaveBlob = {
    savedAt: typeof parsed.savedAt === 'string' && parsed.savedAt ? parsed.savedAt : now.toISOString(),
    label: typeof parsed.label === 'string' ? parsed.label : '',
    state,
  };
  try {
    migrateLegacyIfNeeded(storage, context);
    storage.setItem(SAVE_SLOT_KEYS[slot], JSON.stringify(blob));
  } catch {
    throw new SaveError('save.import.write');
  }
  return blob;
}
