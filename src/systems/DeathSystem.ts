import { BLOOD_DECAL_COUNT, DEATH_ANIMATION, corpseTextureKey } from '../core/deathConfig';
import { Rng } from '../core/Rng';
import type { DeathRecord, Dir, GameState } from '../core/schemas';

/** Tile point where a hero died (group tile or the room passed by battle/QTE/event). */
export interface DeathPoint {
  roomId: string;
  x: number;
  y: number;
  dir: Dir;
}

export type DeathFrameKind = 'hero' | 'corpse';

/** One frame of the 5–6 frame death animation (art bible §1.1/§8, 03 §4.12). */
export interface DeathAnimationFrame {
  index: number;
  kind: DeathFrameKind;
  texture: string;
  frame?: number;
  alpha: number;
  angleDeg: number;
}

export interface SpawnDeathResult {
  state: GameState;
  record: DeathRecord;
}

export const HERO_SHEET_TEXTURE = 'heroes';

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function hashText(text: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

/**
 * Stable seed for the blood decal roll. It deliberately does not touch
 * `state.rngState`: gameplay RNG order in battles/events/encounters stays
 * unchanged, while the choice is still deterministic through `Rng`.
 */
function decalSeed(state: GameState, heroId: string, point: DeathPoint): number {
  const deaths = state.deaths ?? [];
  const signature = `${heroId}|${point.roomId}|${point.x}|${point.y}|${deaths.length}`;
  return (state.seed ^ hashText(signature)) >>> 0;
}

/** Deterministic blood decal variant index (0..BLOOD_DECAL_COUNT-1) using `Rng`. */
export function pickBloodDecal(state: GameState, heroId: string, point: DeathPoint): number {
  const rng = new Rng(decalSeed(state, heroId, point));
  return rng.int(0, BLOOD_DECAL_COUNT - 1);
}

/** Stable identity of a death record for bus events and render caches. */
export function deathKey(record: DeathRecord): string {
  return `${record.heroId}@${record.roomId}:${record.x},${record.y}`;
}

/**
 * Records a hero's death on the room tile and picks a deterministic blood
 * decal. Repeated calls for the same hero return the existing record.
 */
export function spawnDeath(state: GameState, heroId: string, point: DeathPoint): SpawnDeathResult {
  const deaths = state.deaths ?? [];
  const existing = deaths.find((entry) => entry.heroId === heroId);
  if (existing) return { state, record: existing };
  const record: DeathRecord = {
    heroId,
    roomId: point.roomId,
    x: point.x,
    y: point.y,
    dir: point.dir,
    decal: pickBloodDecal(state, heroId, point),
  };
  return { state: { ...state, deaths: [...deaths, record] }, record };
}

/** Death records of one room in the order the heroes fell. */
export function deathsInRoom(state: GameState, roomId: string): DeathRecord[] {
  return (state.deaths ?? []).filter((entry) => entry.roomId === roomId);
}

/** Index of a death record among records sharing its tile (used to stack corpses). */
export function deathSlotIndex(deaths: readonly DeathRecord[], record: DeathRecord): number {
  let slot = 0;
  for (const entry of deaths) {
    if (entry === record) return slot;
    if (entry.roomId === record.roomId && entry.x === record.x && entry.y === record.y) slot += 1;
  }
  return slot;
}

/**
 * Six-frame death animation plan (art bible §1.1/§8):
 * five frames tip the hero sprite over, the last frame is `hero_<id>_corpse`.
 */
export function deathAnimationFrames(heroId: string, spriteFrame: number): DeathAnimationFrame[] {
  const total = DEATH_ANIMATION.frames;
  const heroFrames = total - 1;
  const frames: DeathAnimationFrame[] = [];
  for (let index = 0; index < heroFrames; index += 1) {
    const progress = (index + 1) / total;
    frames.push({
      index,
      kind: 'hero',
      texture: HERO_SHEET_TEXTURE,
      frame: spriteFrame,
      alpha: 1 - (1 - DEATH_ANIMATION.endAlpha) * progress,
      angleDeg: DEATH_ANIMATION.fallAngleDeg * progress,
    });
  }
  frames.push({
    index: heroFrames,
    kind: 'corpse',
    texture: corpseTextureKey(heroId),
    alpha: 1,
    angleDeg: 0,
  });
  return frames;
}

/** Total duration of the corpse animation in milliseconds. */
export function deathAnimationDurationMs(): number {
  return DEATH_ANIMATION.frames * DEATH_ANIMATION.frameMs;
}
