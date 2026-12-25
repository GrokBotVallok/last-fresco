import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../../src/battle/BattleEngine';
import { KNIGHT_MANNEQUIN_DEF, KNIGHT_MANNEQUIN_LOCKPICKS_DEF } from '../../../src/battle/fullBattleConfig';
import { hero, item, mannequin } from './helpers';

describe('knight_mannequin armour and lockpicks (#98)', () => {
  it('lockpicks drop DEF by 4 (to 4) and spare by 2; prayer is immune', () => {
    const lockpicks = item('lockpicks', { kind: 'lockDown', lockAmount: 4, power: 4 });
    const spare = item('lockpicks_spare', { kind: 'lockDown', lockAmount: 2, power: 2, source: 'slot' });
    const engine = new BattleEngine({
      rngState: 53,
      heroes: [hero('sonya', { items: [lockpicks, spare], prayer: 3, spd: 20 })],
      enemies: [mannequin({ hp: 200, maxHp: 200, spd: 1 })],
    });
    expect(engine.effectiveDef('knight_mannequin')).toBe(KNIGHT_MANNEQUIN_DEF);
    engine.submit({ type: 'item', itemId: 'lockpicks', targetIndex: 0 });
    expect(engine.effectiveDef('knight_mannequin')).toBe(KNIGHT_MANNEQUIN_LOCKPICKS_DEF);
    engine.ack();
    engine.ack();
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.logTail(1)[0]?.key).toBe('battle.pray_immune');
    expect(engine.combatant('knight_mannequin').hp).toBe(200);

    const spareEngine = new BattleEngine({
      rngState: 53,
      heroes: [hero('sonya', { items: [spare], spd: 20 })],
      enemies: [mannequin({ hp: 200, maxHp: 200, spd: 1 })],
    });
    spareEngine.submit({ type: 'item', itemId: 'lockpicks_spare', targetIndex: 0 });
    expect(spareEngine.effectiveDef('knight_mannequin')).toBe(KNIGHT_MANNEQUIN_DEF - 2);
  });

  it('attacks a living hero with a basic strike', () => {
    const engine = new BattleEngine({
      rngState: 59,
      heroes: [hero('h', { hp: 80, maxHp: 80, spd: 1, def: 2 })],
      enemies: [mannequin({ spd: 20 })],
    });
    engine.submit({ type: 'attack', targetIndex: 0 });
    engine.ack();
    expect(engine.combatant('h').hp).toBeLessThan(80);
    expect(engine.logTail(4).some((entry) => entry.key === 'battle.hit' && entry.actorId === 'knight_mannequin')).toBe(
      true,
    );
  });
});
