import { SCHEMA_VERSION, SAVE_KEY } from '../core/constants';
import { GameStateSchema, type FloorItem, type GameState } from '../core/schemas';

export interface SaveBlob {
  savedAt: string;
  label: string;
  state: GameState;
}

export interface SaveStore {
  slots: [SaveBlob | null, SaveBlob | null, SaveBlob | null];
  autosave: SaveBlob | null;
}

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** v1 stored floor loot as a flat list `{ itemId, roomId, x, y }`; v2 keys it by room. */
function migrateFloorItems(raw: unknown): Record<string, FloorItem[]> {
  if (isRecord(raw)) {
    const out: Record<string, FloorItem[]> = {};
    for (const [roomId, list] of Object.entries(raw)) {
      if (!Array.isArray(list)) continue;
      const items: FloorItem[] = [];
      for (const entry of list) {
        if (!isRecord(entry)) continue;
        if (typeof entry.itemId !== 'string') continue;
        const x = Number(entry.x);
        const y = Number(entry.y);
        items.push({ itemId: entry.itemId, x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 });
      }
      if (items.length > 0) out[roomId] = items;
    }
    return out;
  }
  if (!Array.isArray(raw)) return {};
  const out: Record<string, FloorItem[]> = {};
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.itemId !== 'string') continue;
    const roomId = typeof entry.roomId === 'string' && entry.roomId.length > 0 ? entry.roomId : 'unknown';
    const x = Number(entry.x);
    const y = Number(entry.y);
    const item: FloorItem = { itemId: entry.itemId, x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
    const list = out[roomId] ?? [];
    list.push(item);
    out[roomId] = list;
  }
  return out;
}

/** v1 -> v2 migration. v1 fields `charges` and `stepsSinceEncounter` are dropped. */
function migrateToV2(input: RawRecord): RawRecord {
  const out: RawRecord = { ...input };
  out.floorItems = migrateFloorItems(input.floorItems);
  const storyBag = Array.isArray(input.storyBag)
    ? input.storyBag.filter((entry): entry is string => typeof entry === 'string')
    : [];
  out.storyBag = storyBag;
  const counters: Record<string, number> = {};
  if (isRecord(input.counters)) {
    for (const [key, value] of Object.entries(input.counters)) {
      if (typeof value === 'number' && Number.isFinite(value)) counters[key] = Math.trunc(value);
    }
  }
  if (counters.truth_count == null) counters.truth_count = 0;
  if (counters.encounter_cooldown == null) counters.encounter_cooldown = 0;
  out.counters = counters;
  out.timers = Array.isArray(input.timers) ? input.timers : [];
  out.repaint = isRecord(input.repaint) ? input.repaint : {};
  out.finalChoice = input.finalChoice ?? null;
  out.notesFound = Array.isArray(input.notesFound) ? input.notesFound : [];
  out.roomsVisited = Array.isArray(input.roomsVisited) ? input.roomsVisited : [];
  out.flags = isRecord(input.flags) ? input.flags : {};
  delete out.charges;
  delete out.stepsSinceEncounter;
  out.schemaVersion = SCHEMA_VERSION;
  return out;
}

type Migration = (raw: RawRecord) => RawRecord;

const MIGRATIONS: Record<number, Migration> = {
  0: migrateToV2,
  1: migrateToV2,
};

export function migrate(input: unknown): GameState {
  if (!input || typeof input !== 'object') throw new Error('save.bad');
  let raw: RawRecord = { ...(input as RawRecord) };
  let guard = 0;
  while ((raw.schemaVersion ?? 0) !== SCHEMA_VERSION) {
    const version = Number(raw.schemaVersion ?? 0);
    const migrateVersion = MIGRATIONS[version];
    if (!migrateVersion) throw new Error(`save.schema:${version}`);
    raw = migrateVersion(raw);
    guard += 1;
    if (guard > 8) throw new Error('save.loop');
  }
  return GameStateSchema.parse(raw);
}

function decodeBlob(raw: unknown): SaveBlob | null {
  if (!raw || typeof raw !== 'object') return null;
  const blob = raw as { savedAt?: unknown; label?: unknown; state?: unknown };
  if (!blob.state) return null;
  return {
    savedAt: typeof blob.savedAt === 'string' ? blob.savedAt : '',
    label: typeof blob.label === 'string' ? blob.label : '',
    state: migrate(blob.state),
  };
}

export function emptyStore(): SaveStore {
  return { slots: [null, null, null], autosave: null };
}

export function readStore(storage: Storage): SaveStore {
  const text = storage.getItem(SAVE_KEY);
  if (!text) return emptyStore();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return emptyStore();
  }
  if (!parsed || typeof parsed !== 'object') return emptyStore();
  const raw = parsed as { slots?: unknown; autosave?: unknown };
  const slots = Array.isArray(raw.slots) ? raw.slots : [];
  return {
    slots: [decodeBlob(slots[0]), decodeBlob(slots[1]), decodeBlob(slots[2])],
    autosave: decodeBlob(raw.autosave),
  };
}

function writeStore(storage: Storage, store: SaveStore): void {
  storage.setItem(SAVE_KEY, JSON.stringify(store));
}

export function saveToSlot(storage: Storage, slot: 0 | 1 | 2, state: GameState, label: string, now = new Date()): SaveBlob {
  const store = readStore(storage);
  const blob: SaveBlob = { savedAt: now.toISOString(), label, state: migrate(state) };
  store.slots[slot] = blob;
  writeStore(storage, store);
  return blob;
}

export function loadSlot(storage: Storage, slot: 0 | 1 | 2): GameState | null {
  return readStore(storage).slots[slot]?.state ?? null;
}

export function autosave(storage: Storage, state: GameState, label: string, now = new Date()): SaveBlob {
  const store = readStore(storage);
  const blob: SaveBlob = { savedAt: now.toISOString(), label, state: migrate(state) };
  store.autosave = blob;
  writeStore(storage, store);
  return blob;
}

export function loadAutosave(storage: Storage): GameState | null {
  return readStore(storage).autosave?.state ?? null;
}
