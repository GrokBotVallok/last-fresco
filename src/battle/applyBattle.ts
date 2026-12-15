import type { ContentDB } from '../core/ContentLoader';
import { signatureOf } from '../core/ContentLoader';
import type { GameState } from '../core/schemas';
import { mapHero } from '../core/state';
import { killHero } from '../systems/PartySystem';
import type { BattleResult } from './types';

export function applyBattleResult(state: GameState, result: BattleResult, content: ContentDB): GameState {
  let next: GameState = { ...state, rngState: result.rngState };
  for (const hero of result.heroes) {
    const signature = signatureOf(content, hero.id);
    let unique: string | null = null;
    const rest: string[] = [];
    const charges = { ...next.charges };
    for (const item of hero.items) {
      if (item.charges != null) charges[item.id] = item.charges;
      if (!unique && item.id === signature) unique = item.id;
      else rest.push(item.id);
    }
    const slots: [string | null, string | null] = [rest[0] ?? null, rest[1] ?? null];
    next = mapHero(next, hero.id, (current) => ({
      ...current,
      hp: hero.alive ? hero.hp : 0,
      prayer: hero.prayer,
      uniqueItem: unique,
      slots,
      alive: true,
    }));
    next = { ...next, charges };
    if (!hero.alive) next = killHero(next, hero.id);
  }
  return next;
}
