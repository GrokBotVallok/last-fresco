import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { applyBattleResult } from '../../src/battle/applyBattle';
import { BattleEngine } from '../../src/battle/BattleEngine';
import { buildBattle } from '../../src/battle/setup';
import type { BattleHeroItemResult, BattleResult } from '../../src/battle/types';
import { loadContent, type ContentDB } from '../../src/core/ContentLoader';
import type { GameState } from '../../src/core/schemas';
import { heroById } from '../../src/core/state';
import { createNewGame } from '../../src/systems/GameFactory';
import { validatePartyInvariants } from '../../src/systems/PartySystem';

const publicRoot = path.resolve('public');

let cachedContent: Promise<ContentDB> | null = null;

function shippedContent(): Promise<ContentDB> {
  if (!cachedContent) {
    cachedContent = loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
  }
  return cachedContent;
}

function carriedItems(state: GameState, heroId: string): BattleHeroItemResult[] {
  const hero = heroById(state, heroId);
  const items: BattleHeroItemResult[] = [];
  if (hero.uniqueItem) items.push({ id: hero.uniqueItem, source: 'unique' });
  for (const slot of hero.slots) if (slot) items.push({ id: slot, source: 'slot' });
  return items;
}

function battleResult(
  state: GameState,
  outcome: BattleResult['outcome'],
  deadIds: string[],
  encounterId = 'enc_tutorial_shadow',
  noFlee = false,
): BattleResult {
  const dead = new Set(deadIds);
  return {
    outcome,
    encounterId,
    noFlee,
    heroes: state.heroes.map((hero) =>
      dead.has(hero.id)
        ? { id: hero.id, hp: 0, prayer: 0, alive: false, items: carriedItems(state, hero.id) }
        : { id: hero.id, hp: hero.hp, prayer: hero.prayer, alive: true, items: carriedItems(state, hero.id) },
    ),
    log: [],
    rngState: state.rngState,
    consumedFromBag: [],
  };
}

describe('adaptive battle branches', () => {
  it('applies the battle death of each of the five heroes and drops their tools in the battle room', async () => {
    const db = await shippedContent();
    for (const def of db.heroes) {
      const base = createNewGame(db, 61);
      const next = applyBattleResult(base, battleResult(base, 'victory', [def.id]), db, {
        roomId: 'z2_kitchen',
      });
      const hero = heroById(next, def.id);
      expect(hero.alive, def.id).toBe(false);
      expect(hero.uniqueItem, def.id).toBeNull();
      expect(next.flags[`hero_${def.id}_dead`], def.id).toBe(true);
      expect(next.groups.some((group) => group.members.includes(def.id)), def.id).toBe(false);
      expect(next.floorItems.z2_kitchen, def.id).toEqual(
        expect.arrayContaining([expect.objectContaining({ itemId: def.uniqueItem })]),
      );
      if (def.id === 'gleb') {
        expect(next.floorItems.z2_kitchen).toEqual(
          expect.arrayContaining([expect.objectContaining({ itemId: 'medkit' })]),
        );
      }
      expect(next.counters.encounter_cooldown).toBe(20);
      expect(validatePartyInvariants(next), def.id).toEqual([]);
    }
  });

  it('resets a boss GroupWipe, keeps boss_butler_dead unset and rebuilds the boss for the second group', async () => {
    const db = await shippedContent();
    const base = createNewGame(db, 62);
    const groupA = base.groups.find((group) => group.id === 'group_a');
    if (!groupA) throw new Error('group_a');
    const onGroupWipe = vi.fn();
    const onBecomeActive = vi.fn();

    const next = applyBattleResult(
      base,
      battleResult(base, 'groupWipe', groupA.members, 'enc_butler', true),
      db,
      { hooks: { onGroupWipe, onBecomeActive }, roomId: 'z3_dining' },
    );

    expect(next.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(next.activeGroupId).toBe('group_b');
    expect(next.flags.boss_butler_dead).toBeUndefined();
    expect(next.flags.boss_butler_intro_seen).toBeUndefined();
    expect((next.floorItems.z3_dining ?? []).map((item) => item.itemId)).toEqual(
      expect.arrayContaining(['thermal_lamp', 'flash_camera', 'lockpicks', 'medkit']),
    );
    expect(next.counters.encounter_cooldown).toBe(20);
    expect(onGroupWipe).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_a', activatedGroupId: 'group_b' }),
    );
    expect(onBecomeActive).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_b', previousGroupId: 'group_a' }),
    );
    expect(validatePartyInvariants(next)).toEqual([]);

    const config = buildBattle(next, db, 'enc_butler');
    expect(config.heroes.map((hero) => hero.id)).toEqual(['timur', 'mark']);
    expect(config.noFlee).toBe(true);
    expect(config.enemies[0]).toMatchObject({
      id: 'boss_butler',
      hp: 70,
      maxHp: 70,
      atk: 9,
      def: 4,
      spd: 4,
    });
    const engine = new BattleEngine(config);
    expect(engine.round).toBe(1);
    expect(engine.combatant('boss_butler').hp).toBe(70);
    expect(engine.combatant('boss_butler').seamsUntilRound).toBe(0);
    expect(engine.combatant('boss_butler').stunned).toBe(false);
  });
});
