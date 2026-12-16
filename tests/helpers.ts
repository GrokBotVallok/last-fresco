import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { ContentDB } from '../src/core/ContentLoader';
import { loadContent } from '../src/core/ContentLoader';
import { DIRS } from '../src/core/dir';
import { Rng } from '../src/core/Rng';
import type { Dir, GameState } from '../src/core/schemas';
import { activeGroup } from '../src/core/state';
import { findInteract, planMove, transitionTo } from '../src/systems/MovementSystem';
import { fixtureContent } from './fixtures';

const root = path.resolve('public');
let cached: Promise<ContentDB> | null = null;
let shipped: Promise<ContentDB> | null = null;

/** In-memory content used by unit tests, independent of the shipped JSON files. */
export function content(): Promise<ContentDB> {
  if (!cached) cached = Promise.resolve(fixtureContent());
  return cached;
}

/** Loads the real `public/` content tree (used by content validation tests). */
export function shippedContent(): Promise<ContentDB> {
  if (!shipped) {
    shipped = loadContent(async (file) => readFileSync(path.join(root, file), 'utf8'));
  }
  return shipped;
}

export function walkTo(state: GameState, db: ContentDB, tx: number, ty: number): GameState {
  const start = activeGroup(state);
  if (!start) throw new Error('no group');
  const room = start.roomId;
  const queue: { x: number; y: number; state: GameState }[] = [{ x: start.x, y: start.y, state }];
  const seen = new Set([`${start.x},${start.y}`]);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) break;
    if (cur.x === tx && cur.y === ty) return cur.state;
    for (const dir of DIRS) {
      const rng = Rng.fromState(cur.state.rngState);
      const plan = planMove(cur.state, db, dir, rng, { encounters: false });
      if (!plan.moved || plan.blocked) continue;
      const group = activeGroup(plan.state);
      if (!group || group.roomId !== room) continue;
      const key = `${group.x},${group.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ x: group.x, y: group.y, state: plan.state });
    }
  }
  throw new Error(`no path to ${tx},${ty} in ${room} from ${start.x},${start.y}`);
}

/** Interacts with the current/front tile and follows the exit transition. */
export function interactExit(state: GameState, db: ContentDB): GameState {
  const found = findInteract(state, db);
  if (!found?.exit) throw new Error('no exit to interact with');
  return transitionTo(state, db, found.exit.to, found.exit.spawn);
}

export function face(state: GameState, dir: Dir): GameState {
  const group = activeGroup(state);
  if (!group) return state;
  return {
    ...state,
    groups: state.groups.map((entry) => (entry.id === group.id ? { ...entry, dir } : entry)),
  };
}
