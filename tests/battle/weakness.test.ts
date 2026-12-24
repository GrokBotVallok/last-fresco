import { describe, expect, it } from 'vitest';
import { playBattle, type BattleEngine } from '../../src/battle/BattleEngine';
import { battleItems } from '../../src/battle/setup';
import type {
  BattleItem,
  BattleResult,
  Command,
  Combatant,
  EngineConfig,
  EngineEnemy,
  EngineHero,
} from '../../src/battle/types';
import { detectWeaknesses, hasWeaknessReveal, revealedWeaknesses } from '../../src/battle/weakness';
import { ItemSchema } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

function item(id: string, overrides: Partial<BattleItem> = {}): BattleItem {
  return { id, kind: 'none', power: 0, consume: false, source: 'unique', ...overrides };
}

const lamp = item('thermal_lamp', { passive: { revealsWeakness: true } });
const lampSpare = item('thermal_lamp_spare', { source: 'slot' });
const kit = item('restorer_kit', { passive: { kitWeakBonus: 4, opensSeams: true } });
const kitSpare = item('restorer_kit_spare', {
  source: 'bag',
  passive: { kitWeakBonus: 2, opensSeams: true },
});
const flash = item('flash_camera', { kind: 'flash' });

function target(
  flags: Partial<Pick<Combatant, 'kitWeak' | 'ghost' | 'boss' | 'prayImmune'>> = {},
): Pick<Combatant, 'kitWeak' | 'ghost' | 'boss' | 'prayImmune'> {
  return { kitWeak: false, ghost: false, boss: false, prayImmune: false, ...flags };
}

describe('thermal_lamp weakness highlight rules (02 §1.3, #78)', () => {
  it('is active only with passive.revealsWeakness; thermal_lamp_spare does not enable it', () => {
    expect(hasWeaknessReveal([lamp])).toBe(true);
    expect(hasWeaknessReveal([kit, lamp])).toBe(true);
    expect(hasWeaknessReveal([lampSpare])).toBe(false);
    expect(hasWeaknessReveal([item('thermal_lamp_spare')])).toBe(false);
    expect(hasWeaknessReveal([item('x', { passive: { revealsWeakness: false } })])).toBe(false);
    expect(hasWeaknessReveal([])).toBe(false);
  });

  it('returns no revealed weaknesses without thermal_lamp even for an exploitable target', () => {
    const ragDoll = target({ kitWeak: true, prayImmune: true });
    expect(detectWeaknesses([kit], ragDoll)).toEqual([{ kind: 'kit', itemIds: ['restorer_kit'] }]);
    expect(revealedWeaknesses([kit], ragDoll)).toEqual([]);
    expect(revealedWeaknesses([kitSpare], ragDoll)).toEqual([]);
    expect(revealedWeaknesses([lampSpare, kit], ragDoll)).toEqual([]);
  });

  it('reports kit weakness for kitWeak targets with restorer_kit / restorer_kit_spare, including boss_butler', () => {
    const butler = target({ kitWeak: true, prayImmune: true, boss: true });
    expect(revealedWeaknesses([lamp, kit], butler)).toEqual([
      { kind: 'kit', itemIds: ['restorer_kit'] },
    ]);
    const ragDoll = target({ kitWeak: true, prayImmune: true });
    expect(revealedWeaknesses([lamp, kitSpare], ragDoll)).toEqual([
      { kind: 'kit', itemIds: ['restorer_kit_spare'] },
    ]);
    // Without a kit in the hero's reach, kitWeak alone is not actionable.
    expect(revealedWeaknesses([lamp], butler)).toEqual([]);
  });

  it('reports flash and prayer for wet_shadow, prayer only without a flash camera, and nothing for mold_rat', () => {
    const wetShadow = target({ ghost: true });
    expect(revealedWeaknesses([lamp, flash], wetShadow)).toEqual([
      { kind: 'flash', itemIds: ['flash_camera'] },
      { kind: 'pray', itemIds: [] },
    ]);
    expect(revealedWeaknesses([lamp], wetShadow)).toEqual([{ kind: 'pray', itemIds: [] }]);

    // Bosses are immune to flash_camera in BattleEngine, so a ghost boss is not marked.
    const ghostBoss = target({ ghost: true, boss: true, prayImmune: true });
    expect(revealedWeaknesses([lamp, flash], ghostBoss)).toEqual([]);

    const moldRat = target({ prayImmune: true });
    expect(revealedWeaknesses([lamp, kit, flash], moldRat)).toEqual([]);
  });

  it('activates via thermal_lamp in unique, slot and storyBag sources, and not via thermal_lamp_spare', async () => {
    const baseDb = await content();
    const spareDef = ItemSchema.parse({
      id: 'thermal_lamp_spare',
      nameKey: 'item.thermal_lamp_spare.name',
      descKey: 'item.thermal_lamp_spare.desc',
      icon: 8,
      category: 'spare',
    });
    const db = { ...baseDb, items: [...baseDb.items, spareDef] };
    const base = createNewGame(baseDb, 1);
    const withUnique = battleItems(base, db, 'gleb');
    expect(withUnique.find((entry) => entry.id === 'thermal_lamp')).toMatchObject({
      source: 'unique',
      passive: { revealsWeakness: true },
    });
    expect(hasWeaknessReveal(withUnique)).toBe(true);

    const noLampHeroes = base.heroes.map((entry) =>
      entry.id === 'lera'
        ? { ...entry, uniqueItem: null, slots: ['thermal_lamp', null] as [string | null, string | null] }
        : entry,
    );
    const withSlot = battleItems({ ...base, heroes: noLampHeroes, storyBag: [] }, db, 'lera');
    expect(withSlot.find((entry) => entry.id === 'thermal_lamp')).toMatchObject({ source: 'slot' });
    expect(hasWeaknessReveal(withSlot)).toBe(true);

    const withBag = battleItems({ ...base, storyBag: ['thermal_lamp'] }, db, 'sonya');
    expect(withBag.find((entry) => entry.id === 'thermal_lamp')).toMatchObject({ source: 'bag' });
    expect(hasWeaknessReveal(withBag)).toBe(true);

    const spareHeroes = base.heroes.map((entry) =>
      entry.id === 'sonya'
        ? { ...entry, uniqueItem: null, slots: ['thermal_lamp_spare', null] as [string | null, string | null] }
        : entry,
    );
    const withSpare = battleItems({ ...base, heroes: spareHeroes, storyBag: ['thermal_lamp_spare'] }, db, 'sonya');
    expect(withSpare.filter((entry) => entry.id === 'thermal_lamp_spare')).toHaveLength(2);
    expect(withSpare.find((entry) => entry.id === 'thermal_lamp_spare')).toMatchObject({ source: 'slot' });
    expect(withSpare.find((entry) => entry.id === 'thermal_lamp_spare')).not.toHaveProperty('passive');
    expect(hasWeaknessReveal(withSpare)).toBe(false);
  });
});

function hero(withLamp: boolean): EngineHero {
  const medkit = item('medkit', {
    source: 'slot',
    kind: 'heal',
    power: 15,
    consume: true,
    targets: 'ally',
  });
  return {
    id: 'h',
    nameKey: 'hero.gleb.name',
    hp: 40,
    maxHp: 40,
    atk: 8,
    def: 2,
    spd: 6,
    prayer: 2,
    items: withLamp ? [lamp, medkit] : [medkit],
  };
}

function config(withLamp: boolean): EngineConfig {
  const enemy: EngineEnemy = {
    id: 'boss_butler',
    defId: 'boss_butler',
    nameKey: 'monster.boss_butler.name',
    hp: 90,
    maxHp: 90,
    atk: 7,
    def: 4,
    spd: 4,
    boss: true,
    pattern: 'butler',
    kitWeak: true,
    prayImmune: true,
    noFlee: true,
  };
  return {
    rngState: 123,
    encounterId: 'enc_butler',
    noFlee: true,
    heroes: [hero(withLamp)],
    enemies: [enemy],
  };
}

function comparable(result: BattleResult) {
  return {
    outcome: result.outcome,
    encounterId: result.encounterId,
    noFlee: result.noFlee,
    heroes: result.heroes.map(({ id, hp, prayer, alive }) => ({ id, hp, prayer, alive })),
    log: result.log,
    rngState: result.rngState,
    consumedFromBag: result.consumedFromBag,
  };
}

describe('thermal_lamp does not change battle math (#78)', () => {
  it('gives the same outcome, log, damage, HP, prayer and rngState with and without thermal_lamp', () => {
    const policy = (engine: BattleEngine): Command => {
      const status = engine.status();
      if (status.kind !== 'input') throw new Error(status.kind);
      if (engine.round === 2) return { type: 'pray', targetIndex: 0 };
      return { type: 'attack', targetIndex: 0 };
    };
    const withLamp = playBattle(config(true), policy);
    const withoutLamp = playBattle(config(false), policy);

    expect(comparable(withLamp)).toEqual(comparable(withoutLamp));
    expect(withLamp.rngState).toBe(withoutLamp.rngState);
    expect(withLamp.log.some((entry) => entry.key === 'battle.hit')).toBe(true);
    expect(withLamp.log.some((entry) => entry.key === 'battle.pray_immune')).toBe(true);
    // The inventory snapshot differs only by the lamp itself.
    expect(withLamp.heroes[0]?.items.map((entry) => entry.id)).toEqual(['thermal_lamp', 'medkit']);
    expect(withoutLamp.heroes[0]?.items.map((entry) => entry.id)).toEqual(['medkit']);
  });
});
