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

export interface SaveBlob {
  savedAt: string;
  label: string;
  state: GameState;
}

export interface SaveStore {
  slots: [SaveBlob | null, SaveBlob | null, SaveBlob | null];
  autosave: SaveBlob | null;
}

export interface SaveContext {
  /** Hero ids from the current content (`content.heroes`). Unknown heroes reject the save. */
  knownHeroIds?: Iterable<string>;
  /** Entry tile per room, used to place legacy string floor items. */
  roomEntry?: Record<string, { x: number; y: number }>;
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

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isPreV2State(raw: unknown): boolean {
  return isRecord(raw) && Number(raw.schemaVersion ?? 0) !== SCHEMA_VERSION;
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

/**
 * v1 stored floor loot as a flat list `{ itemId, roomId, x, y }`; v2 keys it by room.
 * Legacy string entries become items on the room entry tile.
 */
function migrateFloorItems(
  raw: unknown,
  roomEntry?: Record<string, { x: number; y: number }>,
): Record<string, FloorItem[]> {
  const tileFor = (roomId: string) => roomEntry?.[roomId] ?? { x: 0, y: 0 };
  const out: Record<string, FloorItem[]> = {};

  if (isRecord(raw)) {
    for (const [roomId, list] of Object.entries(raw)) {
      const fallback = tileFor(roomId);
      if (typeof list === 'string') {
        migrateFloorEntry(out, roomId, list, undefined, undefined, fallback);
        continue;
      }
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (typeof entry === 'string') {
          migrateFloorEntry(out, roomId, entry, undefined, undefined, fallback);
          continue;
        }
        if (!isRecord(entry) || typeof entry.itemId !== 'string') continue;
        migrateFloorEntry(out, roomId, entry.itemId, entry.x, entry.y, fallback);
      }
    }
    return out;
  }

  if (!Array.isArray(raw)) return out;
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const fallback = tileFor('unknown');
      migrateFloorEntry(out, 'unknown', entry, undefined, undefined, fallback);
      continue;
    }
    if (!isRecord(entry) || typeof entry.itemId !== 'string') continue;
    const roomId = typeof entry.roomId === 'string' && entry.roomId.length > 0 ? entry.roomId : 'unknown';
    migrateFloorEntry(out, roomId, entry.itemId, entry.x, entry.y, tileFor(roomId));
  }
  return out;
}

/** v1 -> v2 migration. v1 fields `charges` and `stepsSinceEncounter` are dropped. */
function migrateToV2(input: RawRecord, context?: SaveContext): RawRecord {
  const out: RawRecord = { ...input };

  out.floorItems = migrateFloorItems(input.floorItems, context?.roomEntry);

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

  out.timers = Array.isArray(input.timers) ? input.timers : [];
  out.repaint = isRecord(input.repaint) ? input.repaint : {};
  out.finalChoice = input.finalChoice ?? null;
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
  out.schemaVersion = SCHEMA_VERSION;
  return out;
}

type Migration = (raw: RawRecord, context?: SaveContext) => RawRecord;

const MIGRATIONS: Record<number, Migration> = {
  0: migrateToV2,
  1: migrateToV2,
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
 * v1 snapshots are also moved to the canonical `group_a`/`group_b` ids.
 */
function normalizeState(state: GameState, canonicalGroupIds: boolean, context?: SaveContext): GameState {
  const known = context?.knownHeroIds ? new Set(context.knownHeroIds) : null;
  const heroIds = new Set<string>();
  for (const hero of state.heroes) {
    if (heroIds.has(hero.id)) throw new SaveError('save.heroes');
    if (known && !known.has(hero.id)) throw new SaveError(`save.heroes:${hero.id}`);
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

export function migrate(input: unknown, context?: SaveContext): GameState {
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
  // Re-parse only after the v1 -> v2 rewrite, so the returned contract is guaranteed v2.
  return parseState(normalized as unknown as RawRecord);
}

function decodeBlob(raw: unknown, context?: SaveContext): SaveBlob | null {
  if (raw == null) return null;
  if (!isRecord(raw)) throw new SaveError('save.blob');
  if (raw.state == null) throw new SaveError('save.blob');
  // Old slices stored before schema v2 must be checked against current content heroes.
  if (isPreV2State(raw.state) && !context?.knownHeroIds) throw new SaveError('save.heroes');
  return {
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
    label: typeof raw.label === 'string' ? raw.label : '',
    state: migrate(raw.state, context),
  };
}

function decodeKey(storage: Storage, key: string, context?: SaveContext): SaveBlob | null {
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
  return { slots: [null, null, null], autosave: null };
}

function hasV2Keys(storage: Storage): boolean {
  return SAVE_KEYS.some((key) => storage.getItem(key) !== null);
}

interface LegacyStore {
  slots: unknown[];
  autosave: unknown;
}

function readLegacyStore(storage: Storage): LegacyStore | null {
  const text = storage.getItem(LEGACY_SAVE_KEY);
  if (!text) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new SaveError('save.corrupt');
  }
  if (!isRecord(parsed)) throw new SaveError('save.corrupt');
  return {
    slots: Array.isArray(parsed.slots) ? parsed.slots : [],
    autosave: parsed.autosave ?? null,
  };
}

function readV2Store(storage: Storage, context?: SaveContext): SaveStore {
  const slots = SAVE_SLOT_KEYS.map((key) => decodeKey(storage, key, context));
  return {
    slots: [slots[0] ?? null, slots[1] ?? null, slots[2] ?? null],
    autosave: decodeKey(storage, SAVE_AUTO_KEY, context),
  };
}

/** One-time shape migration from `poslednyaya-freska:v1` into the four v2 keys. */
function migrateLegacyStore(storage: Storage, legacy: LegacyStore, context?: SaveContext): SaveStore {
  // Decode everything before writing: a rejected slice leaves the legacy store intact.
  const slots: [SaveBlob | null, SaveBlob | null, SaveBlob | null] = [
    decodeBlob(legacy.slots[0], context),
    decodeBlob(legacy.slots[1], context),
    decodeBlob(legacy.slots[2], context),
  ];
  const autosave = decodeBlob(legacy.autosave, context);
  const entries: [string, SaveBlob | null][] = [
    [SAVE_SLOT_KEYS[0], slots[0]],
    [SAVE_SLOT_KEYS[1], slots[1]],
    [SAVE_SLOT_KEYS[2], slots[2]],
    [SAVE_AUTO_KEY, autosave],
  ];
  const written: string[] = [];
  try {
    for (const [key, blob] of entries) {
      if (!blob) continue;
      storage.setItem(key, JSON.stringify(blob));
      written.push(key);
    }
  } catch (error) {
    for (const key of written) storage.removeItem(key);
    throw error;
  }
  storage.removeItem(LEGACY_SAVE_KEY);
  return { slots, autosave };
}

export function readStore(storage: Storage, context?: SaveContext): SaveStore {
  if (!hasV2Keys(storage)) {
    const legacy = readLegacyStore(storage);
    if (legacy) return migrateLegacyStore(storage, legacy, context);
  }
  return readV2Store(storage, context);
}

export function saveToSlot(
  storage: Storage,
  slot: 0 | 1 | 2,
  state: GameState,
  label: string,
  now = new Date(),
  context?: SaveContext,
): SaveBlob {
  const blob: SaveBlob = { savedAt: now.toISOString(), label, state: migrate(state, context) };
  storage.setItem(SAVE_SLOT_KEYS[slot], JSON.stringify(blob));
  return blob;
}

export function loadSlot(storage: Storage, slot: 0 | 1 | 2, context?: SaveContext): GameState | null {
  if (!hasV2Keys(storage)) {
    return readStore(storage, context).slots[slot]?.state ?? null;
  }
  return decodeKey(storage, SAVE_SLOT_KEYS[slot], context)?.state ?? null;
}

export function autosave(
  storage: Storage,
  state: GameState,
  label: string,
  now = new Date(),
  context?: SaveContext,
): SaveBlob {
  const blob: SaveBlob = { savedAt: now.toISOString(), label, state: migrate(state, context) };
  storage.setItem(SAVE_AUTO_KEY, JSON.stringify(blob));
  return blob;
}

export function loadAutosave(storage: Storage, context?: SaveContext): GameState | null {
  if (!hasV2Keys(storage)) {
    return readStore(storage, context).autosave?.state ?? null;
  }
  return decodeKey(storage, SAVE_AUTO_KEY, context)?.state ?? null;
}
