import { describe, expect, it } from 'vitest';
import { battleItems } from '../../src/battle/setup';
import { ItemSchema } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

function item(raw: Parameters<typeof ItemSchema.parse>[0]) {
  return ItemSchema.parse(raw);
}

const newItems = [
  item({
    id: 'restorer_kit',
    nameKey: 'item.restorer_kit.name',
    descKey: 'item.restorer_kit.desc',
    icon: 0,
    category: 'unique',
    battleEffect: { type: 'none' },
    passive: { kitWeakBonus: 4, opensSeams: true },
  }),
  item({
    id: 'restorer_kit_spare',
    nameKey: 'item.restorer_kit_spare.name',
    descKey: 'item.restorer_kit_spare.desc',
    icon: 0,
    category: 'spare',
    battleEffect: { type: 'none' },
    passive: { kitWeakBonus: 2, opensSeams: true },
  }),
  item({
    id: 'flash_camera',
    nameKey: 'item.flash_camera.name',
    descKey: 'item.flash_camera.desc',
    icon: 0,
    category: 'unique',
    battleEffect: { type: 'flash', targets: 'enemy' },
  }),
  item({
    id: 'lockpicks',
    nameKey: 'item.lockpicks.name',
    descKey: 'item.lockpicks.desc',
    icon: 0,
    category: 'unique',
    battleEffect: { type: 'lockDown', lockAmount: 4, targets: 'enemy' },
  }),
  item({
    id: 'lockpicks_spare',
    nameKey: 'item.lockpicks_spare.name',
    descKey: 'item.lockpicks_spare.desc',
    icon: 0,
    category: 'spare',
    battleEffect: { type: 'lockDown', lockAmount: 2, targets: 'enemy' },
  }),
  item({
    id: 'dictaphone',
    nameKey: 'item.dictaphone.name',
    descKey: 'item.dictaphone.desc',
    icon: 0,
    category: 'unique',
    battleEffect: { type: 'dictaphone', prayerBonus: 2, targets: 'self' },
  }),
  item({
    id: 'medkit',
    nameKey: 'item.medkit.name',
    descKey: 'item.medkit.desc',
    icon: 0,
    category: 'normal',
    consume: true,
    battleEffect: { type: 'heal', power: 15, targets: 'ally' },
  }),
  item({
    id: 'galoshes',
    nameKey: 'item.galoshes.name',
    descKey: 'item.galoshes.desc',
    icon: 0,
    category: 'normal',
    battleEffect: { type: 'none', targets: 'none' },
    passive: { revealsWeakness: false },
  }),
  item({
    id: 'thermal_lamp',
    nameKey: 'item.thermal_lamp.name',
    descKey: 'item.thermal_lamp.desc',
    icon: 0,
    category: 'unique',
    battleEffect: { type: 'none' },
    passive: { revealsWeakness: true },
  }),
];

describe('battleItems contract mapping', () => {
  it('maps battleEffect/passive and tags unique, slot and storyBag sources', async () => {
    const db = await content();
    const extended = { ...db, items: [...db.items.filter((entry) => entry.id !== 'medkit'), ...newItems] };
    const base = createNewGame(db, 1);
    const state = {
      ...base,
      storyBag: ['dictaphone', 'galoshes'],
      heroes: base.heroes.map((entry) => {
        if (entry.id === 'lev') {
          return {
            ...entry,
            uniqueItem: 'restorer_kit',
            slots: ['lockpicks', 'medkit'] as [string | null, string | null],
          };
        }
        if (entry.id === 'asya') return { ...entry, uniqueItem: 'flash_camera' };
        return entry;
      }),
    };

    expect(battleItems(state, extended, 'lev')).toEqual([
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
        targets: 'none',
        passive: { revealsWeakness: false },
      },
    ]);
    expect(battleItems(state, extended, 'asya')[0]).toMatchObject({
      id: 'flash_camera',
      kind: 'flash',
      source: 'unique',
    });
    expect(
      battleItems(state, extended, 'nina')
        .filter((entry) => entry.source === 'bag')
        .map((entry) => entry.id),
    ).toEqual(['dictaphone', 'galoshes']);
  });

  it('does not derive battle effects from deprecated ItemBattle.battle/power', async () => {
    const db = await content();
    const state = createNewGame(db, 1);
    expect(battleItems(state, db, 'lev')[0]).toMatchObject({
      id: 'lighter',
      kind: 'none',
      power: 0,
      source: 'unique',
    });
  });
});