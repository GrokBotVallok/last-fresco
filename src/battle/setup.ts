import type { ContentDB } from '../core/ContentLoader';
import type { GameState, ItemDef, ItemPassive } from '../core/schemas';
import { activeGroup, heroById } from '../core/state';
import { scaleByGroupSize } from './EnemyScaling';
import { GARDEN_SCARECROW_ID, scarecrowCountForGroup } from './fullBattleConfig';
import type { BattleItem, EngineConfig, EngineEnemy, ItemKind, ItemSource } from './types';

function mapItem(def: ItemDef, source: ItemSource): BattleItem {
  const effect = def.battleEffect;
  let kind: ItemKind = 'none';
  let power = 0;
  let lockAmount: number | undefined;
  let prayerBonus: number | undefined;
  let targets: BattleItem['targets'];

  if (effect) {
    targets = effect.targets;
    if (effect.type === 'heal') {
      kind = 'heal';
      power = effect.power ?? 0;
    } else if (effect.type === 'flash') {
      kind = 'flash';
      power = effect.power ?? 0;
    } else if (effect.type === 'lockDown') {
      const amount = effect.lockAmount ?? effect.power ?? 0;
      kind = 'lockDown';
      power = amount;
      lockAmount = amount;
    } else if (effect.type === 'dictaphone') {
      const bonus = effect.prayerBonus ?? effect.power ?? 0;
      kind = 'dictaphone';
      power = bonus;
      prayerBonus = bonus;
    }
  }

  const item: BattleItem = {
    id: def.id,
    kind,
    power,
    consume: def.consume === true || def.consumeOnUse === true,
    source,
  };
  if (lockAmount != null) item.lockAmount = lockAmount;
  if (prayerBonus != null) item.prayerBonus = prayerBonus;
  if (effect?.chancePercent != null) item.chancePercent = effect.chancePercent;
  if (effect?.studioOnly != null) item.studioOnly = effect.studioOnly;
  if (targets != null) item.targets = targets;
  if (def.passive) {
    const passive: ItemPassive = { ...def.passive };
    item.passive = passive;
  }
  return item;
}

/**
 * Items available to a hero in battle: their `uniqueItem`, their non-empty
 * `slots` and every item in the shared `storyBag`, each tagged with its source.
 */
export function battleItems(state: GameState, content: ContentDB, heroId: string): BattleItem[] {
  const hero = heroById(state, heroId);
  const entries: { id: string; source: ItemSource }[] = [];
  const unique = hero.uniqueItem;
  if (unique) entries.push({ id: unique, source: 'unique' });
  for (const slot of hero.slots) {
    if (slot) entries.push({ id: slot, source: 'slot' });
  }
  for (const bagItem of state.storyBag) entries.push({ id: bagItem, source: 'bag' });

  return entries.map(({ id, source }) => {
    const def = content.items.find((item) => item.id === id);
    if (!def) throw new Error(`item:${id}`);
    return mapItem(def, source);
  });
}

/**
 * Builds a battle config for an encounter id: living members of the active
 * group (members order), enemies expanded from `EncounterDef.enemies` and
 * scaled by the number of living heroes.
 */
export function buildBattle(state: GameState, content: ContentDB, encounterId: string): EngineConfig {
  const encounter = content.encounters.find((entry) => entry.id === encounterId);
  if (!encounter) throw new Error(`encounter:${encounterId}`);
  const group = activeGroup(state);
  if (!group) throw new Error('battle.no_group');
  const livingIds = group.members.filter((id) => heroById(state, id).alive);
  const groupSize = livingIds.length;

  const counts = new Map<string, number>();
  const enemies: EngineEnemy[] = [];
  for (const entry of encounter.enemies) {
    const def = content.monsters.find((monster) => monster.id === entry.monsterId);
    if (!def) throw new Error(`monster:${entry.monsterId}`);
    const scaled = scaleByGroupSize(def, groupSize);
    // FULL-DESIGN §6.1: garden_scarecrow bodies equal living group size (1/2/3).
    const count = def.id === GARDEN_SCARECROW_ID ? scarecrowCountForGroup(groupSize) : entry.count;
    for (let i = 0; i < count; i += 1) {
      const n = (counts.get(def.id) ?? 0) + 1;
      counts.set(def.id, n);
      const enemy: EngineEnemy = {
        id: n === 1 ? def.id : `${def.id}#${n}`,
        defId: def.id,
        nameKey: def.nameKey,
        hp: scaled.hp,
        maxHp: scaled.hp,
        atk: scaled.atk,
        def: def.def,
        spd: def.spd,
        boss: def.boss === true,
        pattern: def.pattern,
      };
      if (def.ghost === true) enemy.ghost = true;
      if (def.kitWeak === true) enemy.kitWeak = true;
      if (def.prayImmune === true) enemy.prayImmune = true;
      if (def.noFlee === true) enemy.noFlee = true;
      if (def.fog === true) enemy.fog = true;
      if (def.summon) enemy.summon = def.summon;
      if (def.vulnerableAfter) enemy.vulnerableAfter = def.vulnerableAfter;
      enemies.push(enemy);
    }
  }

  const summonTemplates: Record<string, EngineEnemy> = {};
  for (const enemy of enemies) {
    if (!enemy.summon) continue;
    const summonDef = content.monsters.find((monster) => monster.id === enemy.summon?.monsterId);
    if (!summonDef) throw new Error(`monster:${enemy.summon.monsterId}`);
    if (summonTemplates[summonDef.id]) continue;
    const scaledSummon = scaleByGroupSize(summonDef, groupSize);
    const template: EngineEnemy = {
      id: summonDef.id,
      defId: summonDef.id,
      nameKey: summonDef.nameKey,
      hp: scaledSummon.hp,
      maxHp: scaledSummon.hp,
      atk: scaledSummon.atk,
      def: summonDef.def,
      spd: summonDef.spd,
      boss: summonDef.boss === true,
      pattern: summonDef.pattern,
    };
    if (summonDef.ghost === true) template.ghost = true;
    if (summonDef.kitWeak === true) template.kitWeak = true;
    if (summonDef.prayImmune === true) template.prayImmune = true;
    if (summonDef.noFlee === true) template.noFlee = true;
    summonTemplates[summonDef.id] = template;
  }

  const noFlee = encounter.noFlee === true || enemies.some((enemy) => enemy.noFlee === true);
  const config: EngineConfig = {
    rngState: state.rngState,
    flags: { ...state.flags },
    god: false,
    encounterId: encounter.id,
    noFlee,
    truthCount: state.counters.truth_count ?? 0,
    roomId: group.roomId,
    heroes: livingIds.map((id) => {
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
  if (encounter.tutorial === true) config.tutorial = true;
  if (Object.keys(summonTemplates).length > 0) config.summonTemplates = summonTemplates;
  return config;
}
