import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../../src/battle/BattleEngine';
import {
  BATTLE_LOG_DICTAPHONE_STUDIO,
  BATTLE_LOG_FLASH_MISS,
  DICTAPHONE_SPARE_ITEM_ID,
  DICTAPHONE_SPARE_PRAYER_BONUS,
  FLASH_CAMERA_SPARE_ITEM_ID,
} from '../../../src/battle/fullBattleConfig';
import { prayerDamage } from '../../../src/battle/formulas';
import { Rng } from '../../../src/core/Rng';
import {
  advance,
  enemy,
  findFlashSeed,
  flashSpare,
  hero,
  item,
  STUDIO_ROOM_ID,
} from './helpers';

describe('flash_camera_spare and dictaphone_spare (#100)', () => {
  it('spare flash draws one RNG; failure spends the action and does not stun', () => {
    const miss = findFlashSeed(false);
    const ghost = enemy('wet_shadow', { ghost: true, hp: 40, maxHp: 40, spd: 1 });
    const engine = new BattleEngine({
      rngState: miss,
      heroes: [hero('h', { items: [flashSpare()], spd: 20 })],
      enemies: [ghost],
    });
    engine.submit({ type: 'item', itemId: FLASH_CAMERA_SPARE_ITEM_ID, targetIndex: 0 });
    expect(engine.rngState()).toBe(advance(miss, 1));
    expect(engine.combatant('wet_shadow').stunned).toBe(false);
    expect(engine.logTail(1)[0]?.key).toBe(BATTLE_LOG_FLASH_MISS);

    const hit = findFlashSeed(true);
    const ok = new BattleEngine({
      rngState: hit,
      heroes: [hero('h', { items: [flashSpare()], spd: 20 })],
      enemies: [enemy('wet_shadow', { ghost: true, hp: 40, maxHp: 40, spd: 1 })],
    });
    ok.submit({ type: 'item', itemId: FLASH_CAMERA_SPARE_ITEM_ID, targetIndex: 0 });
    expect(ok.rngState()).toBe(advance(hit, 1));
    expect(ok.combatant('wet_shadow').stunned).toBe(true);
  });

  it('dictaphone_spare adds +1 only in z4_studio', () => {
    const spare = item(DICTAPHONE_SPARE_ITEM_ID, {
      kind: 'dictaphone',
      prayerBonus: DICTAPHONE_SPARE_PRAYER_BONUS,
      power: DICTAPHONE_SPARE_PRAYER_BONUS,
      studioOnly: STUDIO_ROOM_ID,
      source: 'bag',
    });
    const outside = new BattleEngine({
      rngState: 11,
      roomId: 'z3_dining',
      heroes: [hero('h', { items: [spare], prayer: 3, spd: 20 })],
      enemies: [enemy('e', { hp: 80, maxHp: 80, spd: 1 })],
    });
    outside.submit({ type: 'item', itemId: DICTAPHONE_SPARE_ITEM_ID, targetIndex: 0 });
    expect(outside.dictaphoneBonus).toBe(0);
    expect(outside.logTail(1)[0]?.key).toBe(BATTLE_LOG_DICTAPHONE_STUDIO);

    const seed = 13;
    const inside = new BattleEngine({
      rngState: seed,
      roomId: STUDIO_ROOM_ID,
      truthCount: 0,
      heroes: [hero('mark', { items: [spare], prayer: 4, spd: 20 })],
      enemies: [enemy('e', { hp: 80, maxHp: 80, spd: 1, def: 0 })],
    });
    inside.submit({ type: 'item', itemId: DICTAPHONE_SPARE_ITEM_ID, targetIndex: 0 });
    expect(inside.dictaphoneBonus).toBe(DICTAPHONE_SPARE_PRAYER_BONUS);
    inside.ack();
    inside.ack();
    const hpBeforePray = inside.combatant('e').hp;
    const praySeed = inside.rngState();
    inside.submit({ type: 'pray', targetIndex: 0 });
    const varianceRng = new Rng(praySeed);
    const variance = varianceRng.int(0, 2);
    const expected = prayerDamage(4, 0, DICTAPHONE_SPARE_PRAYER_BONUS, variance);
    expect(inside.combatant('e').hp).toBe(hpBeforePray - expected);
  });
});
