import type { ContentDB } from '../core/ContentLoader';
import type { GameState } from '../core/schemas';
import { activeGroup, heroById } from '../core/state';
import { carriedItems } from '../systems/InventorySystem';
import type { BattleItem, EngineConfig, EngineEnemy, ItemKind } from './types';

export function battleItems(state: GameState, content: ContentDB, heroId: string): BattleItem[] {
  const hero = heroById(state, heroId);
  return carriedItems(hero).map((id) => {
    const def = content.items.find((item) => item.id === id);
    if (!def) throw new Error(`item:${id}`);
    const effect = def.battleEffect;
    let kind: ItemKind = 'none';
    let power = 0;
    if (effect?.type === 'heal') {
      kind = 'heal';
      power = effect.power ?? 0;
    } else if (effect?.type === 'flash') {
      kind = 'flash';
    }
    const item: BattleItem = {
      id,
      kind,
      power,
      consume: def.consume === true || def.consumeOnUse === true,
    };
    return item;
  });
}

export function buildBattle(state: GameState, content: ContentDB, monsterIds: string[], boss: boolean): EngineConfig {
  const group = activeGroup(state);
  if (!group) throw new Error('battle.no_group');
  const counts = new Map<string, number>();
  const enemies: EngineEnemy[] = monsterIds.map((defId) => {
    const def = content.monsters.find((monster) => monster.id === defId);
    if (!def) throw new Error(`monster:${defId}`);
    const n = (counts.get(defId) ?? 0) + 1;
    counts.set(defId, n);
    return {
      id: n === 1 ? defId : `${defId}#${n}`,
      defId,
      nameKey: def.nameKey,
      hp: def.hp,
      maxHp: def.hp,
      atk: def.atk,
      def: def.def,
      spd: def.spd,
      boss: boss || def.boss === true,
      ai: def.pattern === 'butler' ? 'boss' : 'basic',
    };
  });
  return {
    rngState: state.rngState,
    flags: { ...state.flags },
    god: false,
    heroes: group.members.map((id) => {
      const hero = heroById(state, id);
      return {
        id: hero.id,
        nameKey: content.heroes.find((def) => def.id === hero.id)?.nameKey ?? hero.id,
        hp: hero.hp,
        maxHp: hero.maxHp,
        atk: hero.atk,
        def: hero.def,
        spd: hero.spd,
        prayer: hero.prayer,
        items: battleItems(state, content, hero.id),
      };
    }),
    enemies,
  };
}
