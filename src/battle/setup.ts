import type { ContentDB } from '../core/ContentLoader';
import type { GameState, ItemDef } from '../core/schemas';
import { activeGroup, heroById } from '../core/state';
import { carriedItems } from '../systems/InventorySystem';
import type { BattleItem, EngineConfig, EngineEnemy, ItemKind } from './types';

function mapItem(def: ItemDef): { kind: ItemKind; power: number; lockAmount?: number; prayerBonus?: number } {
  const effect = def.battleEffect;
  if (effect && effect.type !== 'none') {
    if (effect.type === 'heal') return { kind: 'heal', power: effect.power ?? 0 };
    if (effect.type === 'flash') return { kind: 'flash', power: effect.power ?? 0 };
    if (effect.type === 'lockDown') {
      const amount = effect.lockAmount ?? effect.power ?? 0;
      return { kind: 'lockDown', power: amount, lockAmount: amount };
    }
    if (effect.type === 'dictaphone') {
      const bonus = effect.prayerBonus ?? effect.power ?? 0;
      return { kind: 'dictaphone', power: bonus, prayerBonus: bonus };
    }
  }
  if (def.battle) return { kind: def.battle, power: def.power ?? effect?.power ?? 0 };
  if (effect) return { kind: 'none', power: effect.power ?? 0 };
  return { kind: 'none', power: 0 };
}

export function battleItems(state: GameState, content: ContentDB, heroId: string): BattleItem[] {
  const hero = heroById(state, heroId);
  return carriedItems(hero).map((id) => {
    const def = content.items.find((item) => item.id === id);
    if (!def) throw new Error(`item:${id}`);
    const mapped = mapItem(def);
    const item: BattleItem = {
      id,
      kind: mapped.kind,
      power: mapped.power,
      consume: def.consume === true || def.consumeOnUse === true,
    };
    if (mapped.lockAmount != null) item.lockAmount = mapped.lockAmount;
    if (mapped.prayerBonus != null) item.prayerBonus = mapped.prayerBonus;
    return item;
  });
}

export function buildBattle(
  state: GameState,
  content: ContentDB,
  monsterIds: string[],
  boss: boolean,
  meta?: { encounterId?: string; noFlee?: boolean; tutorial?: boolean },
): EngineConfig {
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
  const config: EngineConfig = {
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
  if (meta?.encounterId !== undefined) config.encounterId = meta.encounterId;
  if (meta?.noFlee !== undefined) config.noFlee = meta.noFlee;
  if (meta?.tutorial !== undefined) config.tutorial = meta.tutorial;
  return config;
}
