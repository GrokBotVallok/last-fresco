import type { ContentDB } from '../core/ContentLoader';
import { TRUTH_COUNT_COUNTER } from '../core/finalConfig';
import type { EndingDef, GameState, TestSaveDef } from '../core/schemas';
import { setFlag } from './FlagSystem';
import { createNewGame } from './GameFactory';
import { killHero, regroupAt } from './PartySystem';
import { survivors } from '../core/state';

export const GAME_OVER_ENDING_ID = 'ending_0';

/** Ending ids of the old vertical slice removed by the prototype rework (PLAN §0.1). */
export const LEGACY_ENDING_IDS: readonly string[] = [
  'ending_five',
  'ending_some',
  'ending_one',
  'ending_none',
];

/** Built-in `ending_0` contract (PLAN §2.9, §5.8) used when content does not ship it. */
export const GAME_OVER_ENDING: EndingDef = {
  id: GAME_OVER_ENDING_ID,
  titleKey: 'ending.zero.title',
  bodyKeys: ['ending.zero.p1', 'ending.zero.p2'],
  when: { survivors: 0 },
};

function usableEndings(endings: EndingDef[]): EndingDef[] {
  return endings.filter((ending) => !LEGACY_ENDING_IDS.includes(ending.id));
}

/**
 * Resolves the ending for the current state:
 * - `ending_0` wins whenever no hero is alive (before the ending matrix; truth_count/finalChoice ignored);
 * - otherwise exact `survivors`, then `min..max` range;
 * - fallback: `ending_0` if present, else the first non-legacy ending, else the built-in `ending_0`.
 * Legacy slice endings (`ending_five/some/one/none`) are never selected.
 */
export function resolveEnding(endings: EndingDef[], state: GameState): EndingDef {
  const alive = survivors(state);
  const candidates = usableEndings(endings);
  if (alive === 0) {
    return candidates.find((ending) => ending.id === GAME_OVER_ENDING_ID) ?? GAME_OVER_ENDING;
  }
  const exact = candidates.find((ending) => ending.when.survivors === alive);
  if (exact) return exact;
  const ranged = candidates.find((ending) => {
    const min = ending.when.min ?? -1;
    const max = ending.when.max ?? -1;
    return min >= 0 && max >= 0 && alive >= min && alive <= max;
  });
  if (ranged) return ranged;
  const fallback =
    candidates.find((ending) => ending.id === GAME_OVER_ENDING_ID) ?? candidates[0] ?? GAME_OVER_ENDING;
  return fallback;
}

function testSaveSpawn(content: ContentDB): { roomId: string; x: number; y: number } {
  const preferred: Array<{ roomId: string; spawn: string }> = [
    { roomId: 'z3_east_hall', spawn: 'before_exit' },
    { roomId: 'atelier', spawn: 'before_exit' },
  ];
  for (const entry of preferred) {
    const spawn = content.spawns[entry.roomId]?.[entry.spawn];
    if (spawn) return { roomId: entry.roomId, x: spawn.x, y: spawn.y };
  }
  for (const room of content.rooms) {
    const table = content.spawns[room.id];
    const name = Object.keys(table)[0];
    if (name) {
      const spawn = table[name];
      return { roomId: room.id, x: spawn.x, y: spawn.y };
    }
  }
  throw new Error('spawn:ending_0');
}

export function materializeTestSave(content: ContentDB, spec: TestSaveDef): GameState {
  let state = createNewGame(content, 1);
  for (const flag of spec.flags) state = setFlag(state, flag, true);
  if (spec.truthCount !== undefined) {
    state = { ...state, counters: { ...state.counters, [TRUTH_COUNT_COUNTER]: spec.truthCount } };
  }
  if (spec.finalChoice !== undefined) state = { ...state, finalChoice: spec.finalChoice };
  const dead = state.heroes.map((hero) => hero.id).filter((id) => !spec.alive.includes(id));
  for (const id of dead) state = killHero(state, id);
  if (state.heroes.every((hero) => !hero.alive)) return state;
  const point = testSaveSpawn(content);
  return regroupAt(state, point.roomId, { x: point.x, y: point.y });
}
