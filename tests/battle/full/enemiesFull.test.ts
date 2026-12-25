import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../../src/battle/BattleEngine';
import { scaleAtk, scaleHp } from '../../../src/battle/EnemyScaling';
import {
  GARDEN_SCARECROW_ATK,
  GARDEN_SCARECROW_HP,
  WALL_CRAWLER_ATK,
  WALL_CRAWLER_HP,
  scarecrowCountForGroup,
} from '../../../src/battle/fullBattleConfig';
import { hero, scarecrow, wallCrawler } from './helpers';

describe('full-version ordinary enemies (#100)', () => {
  it('wall_crawler is kitWeak and prayImmune; scarecrow is noFlee and prayImmune', () => {
    const crawler = new BattleEngine({
      rngState: 3,
      heroes: [hero('h', { prayer: 2, spd: 20 })],
      enemies: [wallCrawler({ hp: 80, maxHp: 80, spd: 1 })],
    });
    expect(crawler.combatant('wall_crawler').kitWeak).toBe(true);
    crawler.submit({ type: 'pray', targetIndex: 0 });
    expect(crawler.logTail(1)[0]?.key).toBe('battle.pray_immune');

    const scare = new BattleEngine({
      rngState: 3,
      heroes: [hero('h', { prayer: 2 })],
      enemies: [scarecrow()],
    });
    scare.submit({ type: 'flee' });
    expect(scare.logTail(1)[0]?.key).toBe('battle.noflee');
  });

  it('scales scarecrow HP/ATK and counts 1/2/3 bodies by group size', () => {
    expect(scarecrowCountForGroup(1)).toBe(1);
    expect(scarecrowCountForGroup(2)).toBe(2);
    expect(scarecrowCountForGroup(3)).toBe(3);
    expect(scaleHp(GARDEN_SCARECROW_HP, 1, false)).toBe(12);
    expect(scaleHp(GARDEN_SCARECROW_HP, 2, false)).toBe(17);
    expect(scaleHp(GARDEN_SCARECROW_HP, 3, false)).toBe(20);
    expect(scaleAtk(GARDEN_SCARECROW_ATK, 1)).toBe(6);
    expect(scaleHp(WALL_CRAWLER_HP, 1, false)).toBe(15);
    expect(scaleAtk(WALL_CRAWLER_ATK, 1)).toBe(6);
    expect(scaleHp(WALL_CRAWLER_HP, 2, false)).toBe(21);
  });

  it('each scarecrow acts on its own turn', () => {
    const engine = new BattleEngine({
      rngState: 5,
      noFlee: true,
      heroes: [hero('h', { hp: 200, maxHp: 200, spd: 1, def: 0 })],
      enemies: [
        scarecrow({ id: 'garden_scarecrow', spd: 20, atk: 4 }),
        scarecrow({ id: 'garden_scarecrow#2', spd: 19, atk: 4 }),
        scarecrow({ id: 'garden_scarecrow#3', spd: 18, atk: 4 }),
      ],
    });
    engine.submit({ type: 'attack', targetIndex: 0 });
    const hits: string[] = [];
    for (let guard = 0; guard < 12; guard += 1) {
      const status = engine.status();
      if (status.kind !== 'anim') break;
      if (status.anim.key === 'battle.hit' && status.anim.actorId.startsWith('garden_scarecrow')) {
        hits.push(status.anim.actorId);
      }
      engine.ack();
    }
    expect(hits).toEqual(['garden_scarecrow', 'garden_scarecrow#2', 'garden_scarecrow#3']);
  });
});
