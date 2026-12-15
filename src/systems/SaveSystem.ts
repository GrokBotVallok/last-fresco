import { SCHEMA_VERSION, SAVE_KEY } from '../core/constants';
import { GameStateSchema, type GameState } from '../core/schemas';

export interface SaveBlob {
  savedAt: string;
  label: string;
  state: GameState;
}

export interface SaveStore {
  slots: [SaveBlob | null, SaveBlob | null, SaveBlob | null];
  autosave: SaveBlob | null;
}

type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

const MIGRATIONS: Record<number, Migration> = {
  0: (raw) => ({
    floorItems: [],
    stepsSinceEncounter: 0,
    charges: {},
    notesFound: [],
    roomsVisited: [],
    flags: {},
    ...raw,
    schemaVersion: SCHEMA_VERSION,
  }),
};

export function migrate(input: unknown): GameState {
  if (!input || typeof input !== 'object') throw new Error('save.bad');
  let raw: Record<string, unknown> = { ...(input as Record<string, unknown>) };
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
