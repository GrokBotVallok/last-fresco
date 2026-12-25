import { BattleEngine, playBattle } from '../../../src/battle/BattleEngine';
import {
  BOSS_DAMP_ATK,
  BOSS_DAMP_DEF,
  BOSS_DAMP_HP,
  BOSS_DAMP_ID,
  BOSS_DAMP_SPD,
  BOSS_KEEPER_ATK,
  BOSS_KEEPER_DEF,
  BOSS_KEEPER_HP,
  BOSS_KEEPER_ID,
  BOSS_KEEPER_SPD,
  BOSS_SEVERSKY_ATK,
  BOSS_SEVERSKY_DEF,
  BOSS_SEVERSKY_HP,
  BOSS_SEVERSKY_ID,
  BOSS_SEVERSKY_SPD,
  FLASH_CAMERA_SPARE_CHANCE_PERCENT,
  FLASH_CAMERA_SPARE_ITEM_ID,
  GARDEN_SCARECROW_ATK,
  GARDEN_SCARECROW_DEF,
  GARDEN_SCARECROW_HP,
  GARDEN_SCARECROW_ID,
  GARDEN_SCARECROW_SPD,
  KNIGHT_MANNEQUIN_ATK,
  KNIGHT_MANNEQUIN_DEF,
  KNIGHT_MANNEQUIN_HP,
  KNIGHT_MANNEQUIN_ID,
  KNIGHT_MANNEQUIN_SPD,
  SEVERSKY_SUMMON_MONSTER_ID,
  SEVERSKY_VULNERABLE_AFTER,
  WALL_CRAWLER_ATK,
  WALL_CRAWLER_DEF,
  WALL_CRAWLER_HP,
  WALL_CRAWLER_ID,
  WALL_CRAWLER_SPD,
  WET_SHADOW_ATK,
  WET_SHADOW_DEF,
  WET_SHADOW_HP,
  WET_SHADOW_SPD,
} from '../../../src/battle/fullBattleConfig';
import type {
  BattleItem,
  BattleResult,
  Command,
  EngineConfig,
  EngineEnemy,
  EngineHero,
} from '../../../src/battle/types';
import { Rng } from '../../../src/core/Rng';
import { STUDIO_ROOM_ID } from '../../../src/core/cassetteConfig';

export function hero(id: string, overrides: Partial<EngineHero> = {}): EngineHero {
  return {
    id,
    nameKey: `hero.${id}.name`,
    hp: 50,
    maxHp: 50,
    atk: 10,
    def: 2,
    spd: 10,
    prayer: 3,
    items: [],
    ...overrides,
  };
}

export function enemy(id: string, overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return {
    id,
    defId: id,
    nameKey: `monster.${id}.name`,
    hp: 1000,
    maxHp: 1000,
    atk: 5,
    def: 0,
    spd: 1,
    boss: false,
    pattern: 'basic',
    ...overrides,
  };
}

export function item(id: string, overrides: Partial<BattleItem> = {}): BattleItem {
  return {
    id,
    kind: 'none',
    power: 0,
    consume: false,
    source: 'unique',
    ...overrides,
  };
}

export function flashCamera(): BattleItem {
  return item('flash_camera', { kind: 'flash', targets: 'enemy' });
}

export function flashSpare(): BattleItem {
  return item(FLASH_CAMERA_SPARE_ITEM_ID, {
    kind: 'flash',
    chancePercent: FLASH_CAMERA_SPARE_CHANCE_PERCENT,
    targets: 'enemy',
    source: 'slot',
  });
}

export function dampBoss(overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return enemy(BOSS_DAMP_ID, {
    hp: BOSS_DAMP_HP,
    maxHp: BOSS_DAMP_HP,
    atk: BOSS_DAMP_ATK,
    def: BOSS_DAMP_DEF,
    spd: BOSS_DAMP_SPD,
    boss: true,
    pattern: 'damp',
    noFlee: true,
    fog: true,
    ...overrides,
  });
}

export function keeperBoss(overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return enemy(BOSS_KEEPER_ID, {
    hp: BOSS_KEEPER_HP,
    maxHp: BOSS_KEEPER_HP,
    atk: BOSS_KEEPER_ATK,
    def: BOSS_KEEPER_DEF,
    spd: BOSS_KEEPER_SPD,
    boss: true,
    pattern: 'keeper',
    kitWeak: true,
    noFlee: true,
    ...overrides,
  });
}

export function severskyBoss(overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return enemy(BOSS_SEVERSKY_ID, {
    hp: BOSS_SEVERSKY_HP,
    maxHp: BOSS_SEVERSKY_HP,
    atk: BOSS_SEVERSKY_ATK,
    def: BOSS_SEVERSKY_DEF,
    spd: BOSS_SEVERSKY_SPD,
    boss: true,
    pattern: 'seversky',
    noFlee: true,
    fog: true,
    summon: { monsterId: SEVERSKY_SUMMON_MONSTER_ID, count: 'aliveMinusOne' },
    vulnerableAfter: [...SEVERSKY_VULNERABLE_AFTER],
    ...overrides,
  });
}

export function wetShadowTemplate(): EngineEnemy {
  return enemy(SEVERSKY_SUMMON_MONSTER_ID, {
    hp: WET_SHADOW_HP,
    maxHp: WET_SHADOW_HP,
    atk: WET_SHADOW_ATK,
    def: WET_SHADOW_DEF,
    spd: WET_SHADOW_SPD,
    ghost: true,
    pattern: 'basic',
  });
}

export function wallCrawler(overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return enemy(WALL_CRAWLER_ID, {
    hp: WALL_CRAWLER_HP,
    maxHp: WALL_CRAWLER_HP,
    atk: WALL_CRAWLER_ATK,
    def: WALL_CRAWLER_DEF,
    spd: WALL_CRAWLER_SPD,
    kitWeak: true,
    prayImmune: true,
    ...overrides,
  });
}

export function scarecrow(overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return enemy(GARDEN_SCARECROW_ID, {
    hp: GARDEN_SCARECROW_HP,
    maxHp: GARDEN_SCARECROW_HP,
    atk: GARDEN_SCARECROW_ATK,
    def: GARDEN_SCARECROW_DEF,
    spd: GARDEN_SCARECROW_SPD,
    prayImmune: true,
    noFlee: true,
    ...overrides,
  });
}

export function mannequin(overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return enemy(KNIGHT_MANNEQUIN_ID, {
    hp: KNIGHT_MANNEQUIN_HP,
    maxHp: KNIGHT_MANNEQUIN_HP,
    atk: KNIGHT_MANNEQUIN_ATK,
    def: KNIGHT_MANNEQUIN_DEF,
    spd: KNIGHT_MANNEQUIN_SPD,
    prayImmune: true,
    ...overrides,
  });
}

export function advance(seed: number, draws: number): number {
  const rng = new Rng(seed);
  for (let i = 0; i < draws; i += 1) rng.nextU32();
  return rng.getState();
}

export function playRound(
  engine: BattleEngine,
  policy: (engine: BattleEngine, heroId: string) => Command,
): void {
  const round = engine.round;
  for (let guard = 0; guard < 80; guard += 1) {
    const status = engine.status();
    if (status.kind === 'over') return;
    if (status.kind === 'input') {
      engine.submit(policy(engine, status.heroId));
      continue;
    }
    engine.ack();
    if (engine.round !== round) return;
  }
  throw new Error('round guard');
}

export function digest(config: EngineConfig, policy: (engine: BattleEngine, heroId: string) => Command): string {
  const result = playBattle(config, (engine) => {
    const status = engine.status();
    if (status.kind !== 'input') throw new Error(status.kind);
    return policy(engine, status.heroId);
  });
  return snapshot(result);
}

export function snapshot(result: BattleResult): string {
  const lines = result.log.map((entry) => `${entry.key}:${entry.actorId}:${entry.targetId ?? ''}:${entry.amount ?? ''}`);
  return `${result.outcome}|${result.heroes
    .map((entry) => `${entry.id}:${entry.hp}:${entry.prayer}:${entry.alive}`)
    .join(',')}|${lines.join('|')}|${result.rngState}`;
}

export function findFlashSeed(success: boolean): number {
  for (let seed = 1; seed < 5000; seed += 1) {
    const rng = new Rng(seed);
    if (rng.chance(FLASH_CAMERA_SPARE_CHANCE_PERCENT / 100) === success) return seed;
  }
  throw new Error('no flash seed');
}

export { STUDIO_ROOM_ID };
