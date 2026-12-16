import type { ContentDB } from '../core/ContentLoader';
import { signatureOf } from '../core/ContentLoader';
import type { GameState } from '../core/schemas';
import { mapHero } from '../core/state';
import { resetEncounterCooldown } from '../systems/EncounterSystem';
import type { PartyHooks } from '../systems/PartySystem';
import { killHero } from '../systems/PartySystem';
import type { BattleResult } from './types';

export interface ApplyBattleOptions extends PartyHooks {
  hooks?: PartyHooks;
  /** Room where the battle happened; dead heroes drop their tools there. */
  roomId?: string;
}

export function applyBattleResult(
  state: GameState,
  result: BattleResult,
  content: ContentDB,
  options: ApplyBattleOptions = {},
): GameState {
  const hooks: PartyHooks = {
    onBecomeActive: options.hooks?.onBecomeActive ?? options.onBecomeActive,
    onGroupWipe: options.hooks?.onGroupWipe ?? options.onGroupWipe,
  };
  let next: GameState = { ...state, rngState: result.rngState };
  for (const hero of result.heroes) {
    const signature = signatureOf(content, hero.id);
    let unique: string | null = null;
    const rest: string[] = [];
    for (const item of hero.items) {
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
    if (!hero.alive) next = killHero(next, hero.id, { hooks, roomId: options.roomId });
  }
  return resetEncounterCooldown(next);
}
