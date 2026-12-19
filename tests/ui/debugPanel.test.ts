import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import type { I18nTree } from '../../src/core/schemas';
import { debugBattleMonster, debugEndingOptions, debugRoomOptions } from '../../src/ui/debugPanel';
import { content } from '../helpers';

function syntheticContent(): ContentDB {
  return {
    monsters: [
      { id: 'wet_shadow', pattern: 'basic' },
      { id: 'mold_rat', pattern: 'basic' },
      { id: 'rag_doll', pattern: 'basic' },
      { id: 'boss_butler', pattern: 'butler', boss: true },
    ],
    encounters: [
      { id: 'enc_z2_rats', kind: 'random', enemies: [{ monsterId: 'mold_rat', count: 1 }] },
      { id: 'enc_tutorial_shadow', kind: 'scripted', tutorial: true, enemies: [{ monsterId: 'wet_shadow', count: 1 }] },
      { id: 'enc_butler', kind: 'boss', enemies: [{ monsterId: 'boss_butler', count: 1 }] },
    ],
    rooms: [
      { id: 'z1_porch', nameKey: 'room.z1_porch' },
      { id: 'z4_corridor', nameKey: 'room.z4_corridor' },
    ],
    endings: [{ id: 'ending_0', titleKey: 'ending.zero.title' }],
    testSaves: [
      { id: 'ending_0', endingId: 'ending_0', alive: [], flags: [] },
      { id: 'orphan', endingId: 'missing', alive: [], flags: [] },
    ],
    i18n: {
      room: { z1_porch: 'Крыльцо', z4_corridor: 'Восточный коридор' },
      ending: { zero: { title: 'Работа не закончена' } },
    },
  } as unknown as ContentDB;
}

function syntheticI18n(): I18nTree {
  return syntheticContent().i18n;
}

describe('debugPanel prototype adaptation', () => {
  it('picks the tutorial non-boss monster from synthetic content and a non-boss monster from shipped content', async () => {
    expect(debugBattleMonster(syntheticContent())).toBe('wet_shadow');
    const db = await content();
    const picked = debugBattleMonster(db);
    expect(picked).toBeTruthy();
    expect(db.monsters.find((monster) => monster.id === picked)?.boss).not.toBe(true);
  });

  it('builds warp and test-save options from content.rooms, testSaves and endings', () => {
    expect(debugRoomOptions(syntheticContent(), syntheticI18n())).toEqual([
      { value: 'z1_porch', label: 'Крыльцо' },
      { value: 'z4_corridor', label: 'Восточный коридор' },
    ]);
    expect(debugEndingOptions(syntheticContent(), syntheticI18n())).toEqual([
      { value: 'ending_0', label: 'Работа не закончена' },
      { value: 'orphan', label: 'orphan' },
    ]);
  });
});
