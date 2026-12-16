import type { ContentDB } from '../core/ContentLoader';
import { signatureOf } from '../core/ContentLoader';
import type { GameState } from '../core/schemas';
import { mapHero } from '../core/state';
import { resetEncounterCooldown } from '../systems/EncounterSystem';
import { bagRemove } from '../systems/InventorySystem';
import type { PartyHooks } from '../systems/PartySystem';
import { killHero } from '../systems/PartySystem';
import type { BattleHeroResult, BattleResult, ItemSource } from './types';

export interface ApplyBattleOptions extends PartyHooks {
  hooks?: PartyHooks;
  /** Room where the battle happened; dead heroes drop their tools there. */
  roomId?: string;
}

function remainingCarried(
  result: BattleHeroResult,
  signature: string,
): { unique: string | null; slots: [string | null, string | null] } {
  const items = result.items as { id: string; source?: ItemSource }[];
  if (items.some((item) => item.source !== undefined)) {
    const unique = items.find((item) => item.source === 'unique')?.id ?? null;
    const slots = items.filter((item) => item.source === 'slot').map((item) => item.id);
    return { unique, slots: [slots[0] ?? null, slots[1] ?? null] };
  }
  // Legacy result shape without sources: match the signature item, then slots.
  let unique: string | null = null;
  const rest: string[] = [];
  for (const item of items) {
    if (!unique && item.id === signature) unique = item.id;
    else rest.push(item.id);
  }
  return { unique, slots: [rest[0] ?? null, rest[1] ?? null] };
}

/**
 * Applies a finished battle to the game state:
 * - updates heroes' hp/prayer/items/unique/slots;
 * - removes items consumed from `storyBag` (`consumedFromBag`);
 * - kills fallen heroes (`killHero`: drops carried items in the battle room,
 *   sets `hero_<id>_dead`, switches/removes groups, resets cooldown);
 * - resets `encounter_cooldown` to 20 after any outcome.
 */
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
  for (const consumed of result.consumedFromBag ?? []) {
    next = bagRemove(next, consumed);
  }
  for (const hero of result.heroes) {
    const signature = signatureOf(content, hero.id);
    const { unique, slots } = remainingCarried(hero, signature);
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
