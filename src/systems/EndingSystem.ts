import type { ContentDB } from '../core/ContentLoader';
import type { EndingDef, GameState, TestSaveDef } from '../core/schemas';
import { setFlag } from './FlagSystem';
import { createNewGame } from './GameFactory';
import { killHero, regroupAt } from './PartySystem';
import { survivors } from '../core/state';

export function resolveEnding(endings: EndingDef[], state: GameState): EndingDef {
  const alive = survivors(state);
  const exact = endings.find((ending) => ending.when.survivors === alive);
  if (exact) return exact;
  const ranged = endings.find((ending) => {
    const min = ending.when.min ?? -1;
    const max = ending.when.max ?? -1;
    return min >= 0 && max >= 0 && alive >= min && alive <= max;
  });
  if (ranged) return ranged;
  const fallback = endings.find((ending) => ending.id === 'ending_none') ?? endings[0];
  if (!fallback) throw new Error('ending:missing');
  return fallback;
}

export function materializeTestSave(content: ContentDB, spec: TestSaveDef): GameState {
  let state = createNewGame(content, 1);
  for (const flag of spec.flags) state = setFlag(state, flag, true);
  const dead = state.heroes.map((hero) => hero.id).filter((id) => !spec.alive.includes(id));
  for (const id of dead) state = killHero(state, id);
  if (spec.alive.length === 0) return state;
  const spawn = content.spawns.atelier?.before_exit;
  if (!spawn) throw new Error('spawn:atelier:before_exit');
  return regroupAt(state, 'atelier', spawn);
}
