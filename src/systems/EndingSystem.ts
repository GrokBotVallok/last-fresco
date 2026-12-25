import type { ContentDB } from '../core/ContentLoader';
import { TRUTH_COUNT_COUNTER, TRUTH_COUNT_THRESHOLD } from '../core/finalConfig';
import type { EndingDef, GameState, TestSaveDef } from '../core/schemas';
import { setFlag } from './FlagSystem';
import { createNewGame } from './GameFactory';
import { killHero, regroupAt } from './PartySystem';
import { survivors } from '../core/state';

export const GAME_OVER_ENDING_ID = 'ending_0';
export const ENDING_1_ID = 'ending_1';
export const ENDING_2_ID = 'ending_2';
export const ENDING_3_ID = 'ending_3';
export const ENDING_4_ID = 'ending_4';
export const ENDING_5_ID = 'ending_5';

/** `ending_3` stays one id; text variants are selected from state (docs/FULL-DESIGN.md §4.4). */
export const ENDING_3_VARIANT_FINISHED = 1;
export const ENDING_3_VARIANT_LEFT_WITH_TRUTH = 2;
export const ENDING_3_VARIANT_UNFINISHED = 3;

const ENDING_3_MIN_SURVIVORS = 3;
const ENDING_3_MAX_SURVIVORS = 5;
const ENDING_4_SURVIVORS = 4;
const ENDING_5_SURVIVORS = 5;
const ENDING_2_SURVIVORS = 2;
const ENDING_1_SURVIVORS = 1;
const ENDING_3_VARIANT_FINISHED_SURVIVORS = 3;
const ENDING_3_MENTION_FALLEN_SURVIVORS = 4;

/** Canonical `endings.json` order (docs/FULL-DESIGN.md §4.3). Content texts ship in F6. */
export const CANONICAL_ENDING_RULES: ReadonlyArray<{ id: string; when: EndingDef['when'] }> = [
  { id: GAME_OVER_ENDING_ID, when: { survivors: 0 } },
  {
    id: ENDING_5_ID,
    when: { survivors: ENDING_5_SURVIVORS, truthMin: TRUTH_COUNT_THRESHOLD, finalChoice: 'finish' },
  },
  {
    id: ENDING_4_ID,
    when: { survivors: ENDING_4_SURVIVORS, truthMin: TRUTH_COUNT_THRESHOLD, finalChoice: 'finish' },
  },
  { id: ENDING_3_ID, when: { min: ENDING_3_MIN_SURVIVORS, max: ENDING_3_MAX_SURVIVORS } },
  { id: ENDING_2_ID, when: { survivors: ENDING_2_SURVIVORS } },
  { id: ENDING_1_ID, when: { survivors: ENDING_1_SURVIVORS } },
];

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

export interface EndingTextResolution {
  endingId: string;
  variant: number | null;
  mentionFallen: boolean;
  finishFaceDetail: boolean;
}

function usableEndings(endings: EndingDef[]): EndingDef[] {
  return endings.filter((ending) => !LEGACY_ENDING_IDS.includes(ending.id));
}

function truthCount(state: GameState): number {
  return state.counters[TRUTH_COUNT_COUNTER] ?? 0;
}

function whenMatches(when: EndingDef['when'], state: GameState, alive: number): boolean {
  if (when.survivors !== undefined && when.survivors !== alive) return false;
  if (when.min !== undefined && alive < when.min) return false;
  if (when.max !== undefined && alive > when.max) return false;
  if (when.truthMin !== undefined && truthCount(state) < when.truthMin) return false;
  if (when.truthMax !== undefined && truthCount(state) > when.truthMax) return false;
  if (when.finalChoice !== undefined && state.finalChoice !== when.finalChoice) return false;
  return true;
}

/**
 * Resolves the ending for the current state (docs/FULL-DESIGN.md §4.3):
 * 1. `ending_0` when no hero is alive, before the matrix;
 * 2. first matching rule in `endings.json` order (`ending_5` → `ending_4` → matrix);
 * 3. fallback `ending_0`.
 * Legacy slice endings are never selected.
 */
export function resolveEnding(endings: EndingDef[], state: GameState): EndingDef {
  const alive = survivors(state);
  const candidates = usableEndings(endings);
  if (alive === 0) {
    return candidates.find((ending) => ending.id === GAME_OVER_ENDING_ID) ?? GAME_OVER_ENDING;
  }
  const matched = candidates.find((ending) => whenMatches(ending.when, state, alive));
  if (matched) return matched;
  const fallback =
    candidates.find((ending) => ending.id === GAME_OVER_ENDING_ID) ?? candidates[0] ?? GAME_OVER_ENDING;
  return fallback;
}

function ending3Variant(state: GameState, alive: number): number {
  if (
    alive === ENDING_3_VARIANT_FINISHED_SURVIVORS &&
    state.finalChoice === 'finish' &&
    truthCount(state) >= TRUTH_COUNT_THRESHOLD
  ) {
    return ENDING_3_VARIANT_FINISHED;
  }
  if (truthCount(state) >= TRUTH_COUNT_THRESHOLD) return ENDING_3_VARIANT_LEFT_WITH_TRUTH;
  return ENDING_3_VARIANT_UNFINISHED;
}

/**
 * Text branch for EndingScene (UI wave). Does not change the ending id.
 * `ending_3` has three variants; `ending_1`/`ending_2` add a finish-face phrase.
 */
export function resolveEndingText(state: GameState, endings: EndingDef[] = []): EndingTextResolution {
  const ending = resolveEnding(
    endings.length > 0
      ? endings
      : CANONICAL_ENDING_RULES.map((rule) => ({
          id: rule.id,
          titleKey: rule.id,
          bodyKeys: [rule.id],
          when: rule.when,
        })),
    state,
  );
  const alive = survivors(state);
  if (ending.id === ENDING_3_ID) {
    const variant = ending3Variant(state, alive);
    return {
      endingId: ENDING_3_ID,
      variant,
      mentionFallen: variant === ENDING_3_VARIANT_LEFT_WITH_TRUTH && alive === ENDING_3_MENTION_FALLEN_SURVIVORS,
      finishFaceDetail: false,
    };
  }
  const finishFaceDetail =
    (ending.id === ENDING_1_ID || ending.id === ENDING_2_ID) && state.finalChoice === 'finish';
  return {
    endingId: ending.id,
    variant: null,
    mentionFallen: false,
    finishFaceDetail,
  };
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
