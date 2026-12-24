import { describe, expect, it } from 'vitest';
import { battleItems, buildBattle } from '../../src/battle/setup';
import { ItemSchema } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('battleItems contract mapping', () => {
  it('maps battleEffect/passive and tags unique, slot and storyBag sources', async () => {
    const db = await content();
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      storyBag: ['dictaphone', 'galoshes'],
      heroes: base.heroes.map((entry) =>
        entry.id === 'gleb'
          ? {
              ...entry,
              uniqueItem: 'restorer_kit',
              slots: ['lockpicks', 'medkit'] as [string | null, string | null],
            }
          : entry,
      ),
    };

    expect(battleItems(state, db, 'gleb')).toEqual([
      {
        id: 'restorer_kit',
        kind: 'none',
        power: 0,
        consume: false,
        source: 'unique',
        passive: { kitWeakBonus: 4, opensSeams: true },
      },
      {
        id: 'lockpicks',
        kind: 'lockDown',
        power: 4,
        consume: false,
        source: 'slot',
        lockAmount: 4,
        targets: 'enemy',
      },
      {
        id: 'medkit',
        kind: 'heal',
        power: 15,
        consume: true,
        source: 'slot',
        targets: 'ally',
      },
      {
        id: 'dictaphone',
        kind: 'dictaphone',
        power: 2,
        consume: false,
        source: 'bag',
        prayerBonus: 2,
        targets: 'self',
      },
      {
        id: 'galoshes',
        kind: 'none',
        power: 0,
        consume: false,
        source: 'bag',
      },
    ]);
    expect(battleItems(state, db, 'lera')[0]).toMatchObject({
      id: 'flash_camera',
      kind: 'flash',
      source: 'unique',
    });
    expect(
      battleItems(state, db, 'lera')
        .filter((entry) => entry.source === 'bag')
        .map((entry) => entry.id),
    ).toEqual(['dictaphone', 'galoshes']);
  });

  it('passes F1 battle contract fields through to BattleItem and EngineEnemy (#87)', async () => {
    const db = await content();
    const flashSpare = ItemSchema.parse({
      id: 'flash_camera_spare',
      nameKey: 'item.flash_camera.name',
      descKey: 'item.flash_camera.desc',
      icon: 0,
      category: 'spare',
      battleEffect: { type: 'flash', chancePercent: 50, targets: 'enemy' },
    });
    const dictSpare = ItemSchema.parse({
      id: 'dictaphone_spare',
      nameKey: 'item.dictaphone.name',
      descKey: 'item.dictaphone.desc',
      icon: 0,
      category: 'spare',
      battleEffect: { type: 'dictaphone', prayerBonus: 1, studioOnly: 'z4_studio', targets: 'self' },
    });
    const extendedItems = { ...db, items: [...db.items, flashSpare, dictSpare] };
    const base = createNewGame(db, 1);
    const state = { ...base, storyBag: ['flash_camera_spare', 'dictaphone_spare'] };
    const items = battleItems(state, extendedItems, 'gleb');
    expect(items.find((entry) => entry.id === 'flash_camera_spare')).toMatchObject({
      kind: 'flash',
      chancePercent: 50,
    });
    expect(items.find((entry) => entry.id === 'dictaphone_spare')).toMatchObject({
      kind: 'dictaphone',
      power: 1,
      prayerBonus: 1,
      studioOnly: 'z4_studio',
    });

    const vulnerableAfter = [{ flag: 'read_fresco_07' }, { cassetteHeard: 'cassette_01' }];
    const extendedMonsters = {
      ...db,
      monsters: db.monsters.map((monster) =>
        monster.id === 'boss_butler'
          ? {
              ...monster,
              pattern: 'seversky' as const,
              fog: true,
              summon: { monsterId: 'wet_shadow', count: 'aliveMinusOne' as const },
              vulnerableAfter,
            }
          : monster,
      ),
    };
    const config = buildBattle(base, extendedMonsters, 'enc_butler');
    expect(config.enemies[0]).toMatchObject({
      pattern: 'seversky',
      fog: true,
      summon: { monsterId: 'wet_shadow', count: 'aliveMinusOne' },
      vulnerableAfter,
    });
  });

  it('does not derive battle effects from deprecated ItemBattle.battle/power', async () => {
    const db = await content();
    const legacy = ItemSchema.parse({
      id: 'test_legacy',
      nameKey: 'item.restorer_kit.name',
      descKey: 'item.restorer_kit.desc',
      icon: 0,
      category: 'unique',
      battle: 'burn',
      power: 10,
    });
    const extended = { ...db, items: [...db.items, legacy] };
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      heroes: base.heroes.map((entry) =>
        entry.id === 'gleb' ? { ...entry, uniqueItem: 'test_legacy' } : entry,
      ),
    };
    expect(battleItems(state, extended, 'gleb')[0]).toMatchObject({
      id: 'test_legacy',
      kind: 'none',
      power: 0,
      source: 'unique',
    });
  });
});