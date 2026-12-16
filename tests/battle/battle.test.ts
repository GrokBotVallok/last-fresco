import { describe, expect, it, vi } from 'vitest';
import { applyBattleResult } from '../../src/battle/applyBattle';
import { BattleEngine, playBattle } from '../../src/battle/BattleEngine';
import { heroAttackDamage } from '../../src/battle/formulas';
import { battleItems, buildBattle } from '../../src/battle/setup';
import type {
  BattleItem,
  BattleResult,
  Command,
  EngineConfig,
  EngineEnemy,
  EngineHero,
} from '../../src/battle/types';
import { Rng } from '../../src/core/Rng';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

function hero(id: string, overrides: Partial<EngineHero> = {}): EngineHero {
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

function enemy(id: string, overrides: Partial<EngineEnemy> = {}): EngineEnemy {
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

function item(id: string, overrides: Partial<BattleItem> = {}): BattleItem {
  return {
    id,
    kind: 'none',
    power: 0,
    consume: false,
    source: 'unique',
    ...overrides,
  };
}

function advance(seed: number, draws: number): number {
  const rng = new Rng(seed);
  for (let i = 0; i < draws; i += 1) rng.nextU32();
  return rng.getState();
}

function attackPolicy(_engine: BattleEngine, _heroId: string): Command {
  return { type: 'attack', targetIndex: 0 };
}

function playRound(engine: BattleEngine, policy: (engine: BattleEngine, heroId: string) => Command): void {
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

function digest(config: EngineConfig, policy: (engine: BattleEngine, heroId: string) => Command): string {
  const result = playBattle(config, (engine) => {
    const status = engine.status();
    if (status.kind !== 'input') throw new Error(status.kind);
    return policy(engine, status.heroId);
  });
  const lines = result.log.map((entry) => `${entry.key}:${entry.actorId}:${entry.targetId ?? ''}:${entry.amount ?? ''}`);
  return `${result.outcome}|${result.encounterId}|${result.noFlee}|${result.heroes
    .map((entry) => `${entry.id}:${entry.hp}:${entry.prayer}:${entry.alive}`)
    .join(',')}|${lines.join('|')}|${result.rngState}`;
}

describe('BattleEngine v2', () => {
  it('replays a seeded fight exactly and is deterministic', () => {
    const config = (seed: number): EngineConfig => ({
      rngState: seed,
      encounterId: 'enc_z2_shadow',
      noFlee: false,
      heroes: [hero('h1', { atk: 12, hp: 60, maxHp: 60, def: 3 }), hero('h2', { atk: 8, hp: 40, maxHp: 40, spd: 8 })],
      enemies: [enemy('e1', { hp: 40, maxHp: 40, atk: 6, def: 2, spd: 7 })],
    });
    const first = digest(config(42), attackPolicy);
    const second = digest(config(42), attackPolicy);
    expect(first).toBe(second);
    expect(digest(config(43), attackPolicy)).not.toBe(first);
    expect(first.startsWith('victory|enc_z2_shadow|false|')).toBe(true);
    expect(first).toContain('battle.die:e1');
    expect(first).not.toContain('battle.retreat');
    expect(first).not.toContain('battle.enemy_flee');
  });

  it('orders turns by SPD desc, heroes before enemies on ties, then members/array order', () => {
    const engine = new BattleEngine({
      rngState: 5,
      heroes: [hero('h1', { spd: 5 }), hero('h2', { spd: 10 })],
      enemies: [enemy('e1', { spd: 10, hp: 500, maxHp: 500, atk: 1 }), enemy('e2', { spd: 1, hp: 500, maxHp: 500, atk: 1 })],
    });
    // Selection order follows group.members, not speed.
    const first = engine.status();
    expect(first.kind).toBe('input');
    if (first.kind === 'input') expect(first.heroId).toBe('h1');
    engine.submit({ type: 'attack', targetIndex: 0 });
    const second = engine.status();
    expect(second.kind).toBe('input');
    if (second.kind === 'input') expect(second.heroId).toBe('h2');
    engine.submit({ type: 'attack', targetIndex: 0 });

    const actors: string[] = [];
    for (let guard = 0; guard < 20; guard += 1) {
      const status = engine.status();
      if (status.kind !== 'anim') break;
      actors.push(status.anim.actorId);
      engine.ack();
    }
    expect(actors).toEqual(['h2', 'e1', 'h1', 'e2']);

    const tied = new BattleEngine({
      rngState: 5,
      heroes: [hero('a', { spd: 5 }), hero('b', { spd: 5 })],
      enemies: [enemy('x', { spd: 5, hp: 500, maxHp: 500, atk: 1 }), enemy('y', { spd: 5, hp: 500, maxHp: 500, atk: 1 })],
    });
    tied.submit({ type: 'attack', targetIndex: 0 });
    tied.submit({ type: 'attack', targetIndex: 0 });
    const order: string[] = [];
    for (let guard = 0; guard < 20; guard += 1) {
      const status = tied.status();
      if (status.kind !== 'anim') break;
      order.push(status.anim.actorId);
      tied.ack();
    }
    expect(order).toEqual(['a', 'b', 'x', 'y']);
  });

  it('draws RNG in a fixed order: variance then crit for heroes, target then variance for enemies', () => {
    const seed = 7;
    const oneHero = new BattleEngine({
      rngState: seed,
      heroes: [hero('h')],
      enemies: [enemy('e', { hp: 1000, atk: 1, spd: 1 })],
    });
    expect(oneHero.rngState()).toBe(seed);
    oneHero.submit({ type: 'attack', targetIndex: 0 });
    expect(oneHero.rngState()).toBe(advance(seed, 2)); // hero variance + crit
    oneHero.ack(); // enemy turn: single hero target uses no draw, then variance
    expect(oneHero.rngState()).toBe(advance(seed, 3));

    const twoHeroes = new BattleEngine({
      rngState: seed,
      heroes: [hero('h1', { spd: 1 }), hero('h2', { spd: 1 })],
      enemies: [enemy('e', { hp: 1000, atk: 1, spd: 20 })],
    });
    twoHeroes.submit({ type: 'attack', targetIndex: 0 });
    twoHeroes.submit({ type: 'attack', targetIndex: 0 });
    // Enemy acts first: one target pick (2 living heroes) + one variance draw.
    expect(twoHeroes.rngState()).toBe(advance(seed, 2));
  });

  it('draws RNG for butler steps exactly per 02 §5.10: tray pick+variance, dust/raise/creak zero', () => {
    const seed = 73;
    const galoshes = item('galoshes', { source: 'slot', kind: 'none' });
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [
        hero('h1', { hp: 500, maxHp: 500, spd: 10, items: [galoshes] }),
        hero('h2', { hp: 500, maxHp: 500, spd: 9, items: [galoshes] }),
      ],
      enemies: [
        enemy('boss_butler', {
          hp: 5000,
          maxHp: 5000,
          atk: 1,
          def: 4,
          spd: 1,
          boss: true,
          pattern: 'butler',
          prayImmune: true,
          noFlee: true,
        }),
      ],
    });
    const inert: Command = { type: 'item', itemId: 'galoshes', targetIndex: 0 };
    const policy = (): Command => inert;

    // Round 1 tray: 2 living heroes -> 1 target pick + 1 variance draw = 2 draws.
    playRound(engine, policy);
    expect(engine.bossActIndex).toBe(1);
    expect(engine.rngState()).toBe(advance(seed, 2));
    // Round 2 dust: 0 draws.
    playRound(engine, policy);
    expect(engine.bossActIndex).toBe(2);
    expect(engine.rngState()).toBe(advance(seed, 2));
    // Round 3 raise: 0 draws.
    playRound(engine, policy);
    expect(engine.bossActIndex).toBe(3);
    expect(engine.rngState()).toBe(advance(seed, 2));
    // Round 4 creak: 0 draws.
    playRound(engine, policy);
    expect(engine.bossActIndex).toBe(0);
    expect(engine.rngState()).toBe(advance(seed, 2));
    // Round 5 tray: last tray target is excluded, so only 1 eligible target (0 pick draws) + 1 variance.
    playRound(engine, policy);
    expect(engine.bossActIndex).toBe(1);
    expect(engine.rngState()).toBe(advance(seed, 3));
  });

  it('prays: damage formula, stun roll, immunity without RNG draw, and kill skips the stun roll', () => {
    const seed = 11;
    const prayerHero = hero('h', { prayer: 4, spd: 10 });
    const engine = new BattleEngine({
      rngState: seed,
      truthCount: 2,
      heroes: [prayerHero],
      enemies: [enemy('e', { hp: 100, maxHp: 100, spd: 1 })],
    });
    const probe = new Rng(seed);
    const variance = probe.int(0, 2);
    const stunned = probe.chance(Math.min(95, 40 + 5 * 2) / 100);
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.combatant('h').prayer).toBe(3);
    expect(engine.combatant('e').hp).toBe(100 - (6 + 4 + 1 + variance));
    expect(engine.rngState()).toBe(advance(seed, 2)); // variance + stun roll
    expect(engine.combatant('e').stunned).toBe(stunned);

    const immuneSeed = 13;
    const immune = new BattleEngine({
      rngState: immuneSeed,
      truthCount: 3,
      heroes: [hero('h', { prayer: 2 })],
      enemies: [enemy('e', { hp: 50, maxHp: 50, prayImmune: true })],
    });
    immune.submit({ type: 'pray', targetIndex: 0 });
    expect(immune.combatant('h').prayer).toBe(1);
    expect(immune.combatant('e').hp).toBe(50);
    expect(immune.rngState()).toBe(immuneSeed); // 0 RNG draws
    expect(immune.logTail(1)[0]?.key).toBe('battle.pray_immune');
    immune.ack();
    expect(immune.logTail(2).some((entry) => entry.key === 'battle.pray')).toBe(false);

    const killSeed = 17;
    const killer = new BattleEngine({
      rngState: killSeed,
      heroes: [hero('h', { prayer: 4 })],
      enemies: [enemy('e', { hp: 1, maxHp: 10 })],
    });
    killer.submit({ type: 'pray', targetIndex: 0 });
    expect(killer.combatant('e').alive).toBe(false);
    expect(killer.rngState()).toBe(advance(killSeed, 1)); // only prayer variance, no stun draw
  });

  it('flees with clamped SPD formula and refuses when noFlee is set without drawing RNG', () => {
    const noFleeSeed = 23;
    const locked = new BattleEngine({
      rngState: noFleeSeed,
      noFlee: true,
      heroes: [hero('h', { spd: 100 })],
      enemies: [enemy('e', { spd: 1 })],
    });
    locked.submit({ type: 'flee' });
    expect(locked.rngState()).toBe(noFleeSeed);
    expect(locked.logTail(1)[0]?.key).toBe('battle.noflee');
    locked.ack();
    expect(locked.status().kind).not.toBe('over');

    let successSeed = 1;
    while (!new Rng(successSeed).chance(0.9)) successSeed += 1;
    const escaped = new BattleEngine({
      rngState: successSeed,
      heroes: [hero('h', { spd: 20 })],
      enemies: [enemy('e', { spd: 1 })],
    });
    escaped.submit({ type: 'flee' });
    expect(escaped.rngState()).toBe(advance(successSeed, 1));
    escaped.ack();
    const successStatus = escaped.status();
    expect(successStatus.kind).toBe('over');
    if (successStatus.kind === 'over') expect(successStatus.outcome).toBe('fled');

    let failSeed = 1;
    while (new Rng(failSeed).chance(0.9)) failSeed += 1;
    const failed = new BattleEngine({
      rngState: failSeed,
      heroes: [hero('h', { spd: 20 })],
      enemies: [enemy('e', { spd: 1, hp: 1000, atk: 1 })],
    });
    failed.submit({ type: 'flee' });
    expect(failed.rngState()).toBe(advance(failSeed, 1));
    expect(failed.logTail(1)[0]?.key).toBe('battle.flee_fail');
  });

  it('opens and extends butler seams with kitBonus, deals damage to current DEF, and lets seams expire', () => {
    const kit = item('restorer_kit', {
      source: 'unique',
      passive: { kitWeakBonus: 4, opensSeams: true },
    });
    const seed = 31;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { atk: 10, spd: 10, items: [kit] })],
      enemies: [
        enemy('boss_butler', {
          hp: 500,
          maxHp: 500,
          atk: 1,
          def: 4,
          spd: 1,
          boss: true,
          kitWeak: true,
        }),
      ],
    });
    expect(engine.effectiveDef('boss_butler')).toBe(4);
    engine.submit({ type: 'attack', targetIndex: 0 });
    const probe1 = new Rng(seed);
    const expected1 = heroAttackDamage(10, 4, probe1, { kitBonus: 4 });
    expect(engine.combatant('boss_butler').hp).toBe(500 - expected1.damage);
    expect(engine.combatant('boss_butler').def).toBe(4); // base DEF is not mutated
    expect(engine.combatant('boss_butler').seamsUntilRound).toBe(2);
    expect(engine.effectiveDef('boss_butler')).toBe(1);
    expect(engine.logTail(3).some((entry) => entry.key === 'battle.seams_open')).toBe(true);
    engine.ack(); // enemy basic attack
    engine.ack(); // end round 1

    // Round 2: pray instead of attacking, so seams are not extended and expire before round 3.
    engine.submit({ type: 'pray', targetIndex: 0 });
    engine.ack(); // prayer anim
    engine.ack(); // enemy turn
    expect(engine.round).toBe(3);
    expect(engine.effectiveDef('boss_butler')).toBe(4);

    const hpBeforeRound3 = engine.combatant('boss_butler').hp;
    const seed3 = engine.rngState();
    engine.submit({ type: 'attack', targetIndex: 0 });
    const probe3 = new Rng(seed3);
    const expected3 = heroAttackDamage(10, 4, probe3, { kitBonus: 4 });
    expect(engine.combatant('boss_butler').hp).toBe(hpBeforeRound3 - expected3.damage);
    expect(engine.combatant('boss_butler').seamsUntilRound).toBe(4);
    expect(engine.effectiveDef('boss_butler')).toBe(1);
  });

  it('a spare restorer kit gives +2 damage on kitWeak and still opens seams', () => {
    const spare = item('restorer_kit_spare', {
      source: 'bag',
      passive: { kitWeakBonus: 2, opensSeams: true },
    });
    const seed = 37;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { atk: 10, items: [spare] })],
      enemies: [enemy('rag_doll', { hp: 100, maxHp: 100, def: 2, spd: 1, boss: true, kitWeak: true })],
    });
    engine.submit({ type: 'attack', targetIndex: 0 });
    const expected = heroAttackDamage(10, 2, new Rng(seed), { kitBonus: 2 });
    expect(engine.combatant('rag_doll').hp).toBe(100 - expected.damage);
    expect(engine.combatant('rag_doll').seamsUntilRound).toBe(2);
    expect(engine.combatant('rag_doll').alive).toBe(true);
  });

  it('runs the deterministic four-step butler cycle, dusts the highest-ATK hero, and never repeats tray target', () => {
    const seed = 41;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [
        hero('h1', { hp: 500, maxHp: 500, atk: 12, def: 0, spd: 10 }),
        hero('h2', { hp: 500, maxHp: 500, atk: 8, def: 0, spd: 9 }),
      ],
      enemies: [
        enemy('boss_butler', {
          hp: 10000,
          maxHp: 10000,
          atk: 9,
          def: 4,
          spd: 1,
          boss: true,
          pattern: 'butler',
          kitWeak: true,
          prayImmune: true,
          noFlee: true,
        }),
      ],
    });

    playRound(engine, attackPolicy); // round 1: tray
    expect(engine.bossActIndex).toBe(1);
    playRound(engine, attackPolicy); // round 2: dust
    expect(engine.bossActIndex).toBe(2);
    expect(engine.combatant('h1').dazed).toBe(true);
    expect(engine.combatant('h2').dazed).toBe(false);
    expect(engine.effectiveDef('boss_butler')).toBe(4);
    expect(engine.combatant('boss_butler').seamsUntilRound).toBe(0);
    playRound(engine, attackPolicy); // round 3: h1 attacks dazed, then clears
    expect(engine.combatant('h1').dazed).toBe(false);
    expect(engine.bossActIndex).toBe(3);
    playRound(engine, attackPolicy); // round 4: creak
    expect(engine.bossActIndex).toBe(0);
    playRound(engine, attackPolicy); // round 5: tray again
    expect(engine.bossActIndex).toBe(1);

    const bossLog = engine
      .logTail(10000)
      .filter((entry) => entry.actorId === 'boss_butler' && entry.key.startsWith('battle.butler_'));
    expect(bossLog.map((entry) => entry.key)).toEqual([
      'battle.butler_tray',
      'battle.butler_dust',
      'battle.butler_raise',
      'battle.butler_creak',
      'battle.butler_tray',
    ]);
    const trays = bossLog.filter((entry) => entry.key === 'battle.butler_tray');
    expect(trays.length).toBe(2);
    expect(trays[0]?.targetId).toBeTruthy();
    expect(trays[1]?.targetId).toBeTruthy();
    expect(trays[1]?.targetId).not.toBe(trays[0]?.targetId);
  });

  it('dust tie-break picks the first hero in members order', () => {
    const engine = new BattleEngine({
      rngState: 43,
      heroes: [
        hero('first', { hp: 500, maxHp: 500, atk: 10, spd: 10 }),
        hero('second', { hp: 500, maxHp: 500, atk: 10, spd: 9 }),
      ],
      enemies: [
        enemy('boss_butler', {
          hp: 10000,
          maxHp: 10000,
          atk: 1,
          def: 4,
          spd: 1,
          boss: true,
          pattern: 'butler',
          prayImmune: true,
        }),
      ],
    });
    playRound(engine, attackPolicy);
    playRound(engine, attackPolicy);
    expect(engine.combatant('first').dazed).toBe(true);
    expect(engine.combatant('second').dazed).toBe(false);
  });

  it('a stunned butler skips its turn without advancing the cycle or drawing RNG', () => {
    const seed = 47;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { spd: 10, atk: 5 })],
      enemies: [
        enemy('boss_butler', {
          hp: 10000,
          maxHp: 10000,
          atk: 1,
          def: 4,
          spd: 1,
          boss: true,
          pattern: 'butler',
        }),
      ],
    });
    engine.combatant('boss_butler').stunned = true;
    engine.submit({ type: 'attack', targetIndex: 0 });
    expect(engine.rngState()).toBe(advance(seed, 2)); // hero variance + crit
    engine.ack(); // butler turn: stunned skip, no RNG
    expect(engine.rngState()).toBe(advance(seed, 2));
    expect(engine.bossActIndex).toBe(0);
    expect(engine.combatant('boss_butler').stunned).toBe(false);
    expect(engine.logTail(1)[0]?.key).toBe('battle.stun');
    engine.ack(); // round 2 starts
    expect(engine.round).toBe(2);
    playRound(engine, attackPolicy);
    expect(engine.bossActIndex).toBe(1);
    expect(engine.logTail(1000).some((entry) => entry.key === 'battle.butler_tray')).toBe(true);
  });

  it('lockDown reduces effective DEF for two rounds, repeats with max, expires, and fails on bosses', () => {
    const lockpicks = item('lockpicks', { source: 'slot', kind: 'lockDown', power: 4, lockAmount: 4 });
    const spare = item('lockpicks_spare', { source: 'slot', kind: 'lockDown', power: 2, lockAmount: 2 });
    const galoshes = item('galoshes', { source: 'slot', kind: 'none' });
    const seed = 53;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [lockpicks, spare, galoshes] })],
      enemies: [enemy('e', { hp: 500, maxHp: 500, def: 6, atk: 1, spd: 1 })],
    });
    engine.submit({ type: 'item', itemId: 'lockpicks', targetIndex: 0 });
    expect(engine.rngState()).toBe(seed); // no RNG
    expect(engine.combatant('e').def).toBe(6); // base DEF untouched
    expect(engine.combatant('e').lockDown).toEqual({ amount: 4, untilRound: 2 });
    expect(engine.effectiveDef('e')).toBe(2);
    engine.ack(); // enemy turn
    engine.ack(); // round 2

    engine.submit({ type: 'item', itemId: 'lockpicks_spare', targetIndex: 0 });
    expect(engine.combatant('e').lockDown).toEqual({ amount: 4, untilRound: 3 });
    expect(engine.effectiveDef('e')).toBe(2);
    engine.ack();
    engine.ack();
    expect(engine.round).toBe(3);
    expect(engine.effectiveDef('e')).toBe(2); // untilRound = 3 is still active
    const beforeGaloshes = engine.rngState();
    engine.submit({ type: 'item', itemId: 'galoshes', targetIndex: 0 });
    expect(engine.rngState()).toBe(beforeGaloshes); // galoshes has no effect and no draw
    engine.ack(); // enemy turn (draws 1 variance, target single hero = 0)
    engine.ack();
    expect(engine.round).toBe(4);
    expect(engine.effectiveDef('e')).toBe(6); // expired

    const bossEngine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [item('lockpicks', { kind: 'lockDown', lockAmount: 4 })] })],
      enemies: [enemy('boss_butler', { hp: 500, maxHp: 500, def: 4, boss: true, pattern: 'butler' })],
    });
    bossEngine.submit({ type: 'item', itemId: 'lockpicks', targetIndex: 0 });
    expect(bossEngine.rngState()).toBe(seed);
    expect(bossEngine.combatant('boss_butler').lockDown).toBeUndefined();
    expect(bossEngine.effectiveDef('boss_butler')).toBe(4);
    expect(bossEngine.logTail(1)[0]?.key).toBe('battle.thick_skin');
  });

  it('flash_camera stuns only ghosts (wet_shadow), has no effect on non-ghosts or bosses, and does not stack', () => {
    const flash = item('flash_camera', { source: 'unique', kind: 'flash' });
    const seed = 59;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [flash] })],
      enemies: [enemy('wet_shadow', { hp: 100, maxHp: 100, atk: 9, spd: 1, ghost: true })],
    });
    engine.submit({ type: 'item', itemId: 'flash_camera', targetIndex: 0 });
    expect(engine.rngState()).toBe(seed);
    expect(engine.combatant('wet_shadow').stunned).toBe(true);
    engine.ack(); // hero anim
    expect(engine.combatant('wet_shadow').stunned).toBe(false);
    expect(engine.logTail(1)[0]?.key).toBe('battle.stun');
    expect(engine.logTail(1)[0]?.actorId).toBe('wet_shadow');
    expect(engine.combatant('h').hp).toBe(50); // skipped turn dealt no damage
    engine.ack(); // round 2

    // 02 §5.4: non-ghosts (mold_rat, rag_doll, ...) are not stunned; the action is still spent.
    const nonGhost = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [flash] })],
      enemies: [enemy('rag_doll', { hp: 100, maxHp: 100, atk: 7, spd: 1, ghost: false, kitWeak: true, prayImmune: true })],
    });
    nonGhost.submit({ type: 'item', itemId: 'flash_camera', targetIndex: 0 });
    expect(nonGhost.rngState()).toBe(seed);
    expect(nonGhost.combatant('rag_doll').stunned).toBe(false);
    expect(nonGhost.logTail(1)[0]?.key).toBe('battle.immune');
    nonGhost.ack(); // hero action is spent; the rag_doll acts normally on its turn
    expect(nonGhost.status().kind).toBe('anim');
    expect(nonGhost.combatant('h').hp).toBeLessThan(50);

    const bossEngine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { items: [item('flash_camera', { kind: 'flash' })] })],
      enemies: [enemy('boss_butler', { hp: 500, maxHp: 500, boss: true, pattern: 'butler' })],
    });
    bossEngine.submit({ type: 'item', itemId: 'flash_camera', targetIndex: 0 });
    expect(bossEngine.combatant('boss_butler').stunned).toBe(false);
    expect(bossEngine.logTail(1)[0]?.key).toBe('battle.immune');
  });

  it('dazed penalizes only the next attack, clears after it, and survives prayer/item actions', () => {
    const seed = 61;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { atk: 10, spd: 10, prayer: 2 })],
      enemies: [enemy('e', { hp: 500, maxHp: 500, def: 2, spd: 1, atk: 1 })],
    });
    engine.combatant('h').dazed = true;
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.combatant('h').dazed).toBe(true);
    engine.ack();
    engine.ack(); // enemy turn; round 2
    const hpBeforeAttack = engine.combatant('e').hp;
    const seed2 = engine.rngState();
    engine.submit({ type: 'attack', targetIndex: 0 });
    const expected = heroAttackDamage(10, 2, new Rng(seed2), { dazed: true });
    expect(engine.combatant('e').hp).toBe(hpBeforeAttack - expected.damage);
    expect(engine.combatant('h').dazed).toBe(false);
  });

  it('dictaphone raises group prayer damage by +2 without stacking and does not modify hero prayer', () => {
    const dict = item('dictaphone', { source: 'unique', kind: 'dictaphone', power: 2, prayerBonus: 2 });
    const seed = 67;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [hero('h', { prayer: 3, items: [dict] })],
      enemies: [enemy('e', { hp: 500, maxHp: 500, spd: 1, atk: 1 })],
    });
    engine.submit({ type: 'item', itemId: 'dictaphone', targetIndex: 0 });
    expect(engine.dictaphoneBonus).toBe(2);
    expect(engine.combatant('h').prayer).toBe(3);
    engine.ack();
    engine.ack(); // enemy turn, round 2
    engine.submit({ type: 'item', itemId: 'dictaphone', targetIndex: 0 });
    expect(engine.dictaphoneBonus).toBe(2);
    engine.ack();
    engine.ack(); // enemy turn, round 3

    const seed3 = engine.rngState();
    const variance = new Rng(seed3).int(0, 2);
    engine.submit({ type: 'pray', targetIndex: 0 });
    expect(engine.combatant('e').hp).toBe(500 - (6 + 3 + 0 + 2 + variance));
    expect(engine.combatant('h').prayer).toBe(2);
  });

  it('a butler fight ends in groupWipe directly when the party falls (no retreat outcome)', () => {
    const config: EngineConfig = {
      rngState: 71,
      encounterId: 'enc_butler',
      noFlee: true,
      heroes: [hero('gleb', { hp: 1, maxHp: 44, atk: 1, def: 0, spd: 1, prayer: 0 })],
      enemies: [
        enemy('boss_butler', {
          hp: 100,
          maxHp: 100,
          atk: 9,
          def: 4,
          spd: 10,
          boss: true,
          pattern: 'butler',
          kitWeak: true,
          prayImmune: true,
          noFlee: true,
        }),
      ],
    };
    const result = playBattle(config, () => ({ type: 'attack', targetIndex: 0 }));
    expect(result.outcome).toBe('groupWipe');
    expect(result.encounterId).toBe('enc_butler');
    expect(result.noFlee).toBe(true);
    expect(result.log.some((entry) => entry.key === 'battle.retreat')).toBe(false);
    expect(result.log.some((entry) => entry.key === 'battle.butler_tray')).toBe(true);
  });

  it('buildBattle scales enemies by living group size and carries encounterId/noFlee/tutorial', async () => {
    const db = await content();
    const base = createNewGame(db, 90);
    const extended = {
      ...db,
      encounters: [
        ...db.encounters,
        {
          id: 'enc_tutorial_shadow',
          kind: 'scripted' as const,
          rooms: ['z1_vestibule'],
          noFlee: false,
          tutorial: true,
          enemies: [{ monsterId: 'wet_shadow', count: 1 }],
        },
      ],
    };

    const tutorial = buildBattle(base, extended, 'enc_tutorial_shadow');
    expect(tutorial.encounterId).toBe('enc_tutorial_shadow');
    expect(tutorial.noFlee).toBe(false);
    expect(tutorial.tutorial).toBe(true);
    expect(tutorial.heroes.map((h) => h.id)).toEqual(['gleb', 'lera', 'sonya']);
    // n = 3 living heroes: wet_shadow 12/5 stays at full values, DEF/SPD untouched.
    expect(tutorial.enemies[0]).toMatchObject({
      id: 'wet_shadow',
      hp: 12,
      maxHp: 12,
      atk: 5,
      def: 1,
      spd: 4,
      ghost: true,
      pattern: 'basic',
    });
    expect(tutorial.enemies[0]?.boss).toBe(false);

    const withDead = {
      ...base,
      heroes: base.heroes.map((entry) => (entry.id === 'lera' ? { ...entry, alive: false, hp: 0 } : entry)),
    };
    const butler = buildBattle(withDead, db, 'enc_butler');
    expect(butler.encounterId).toBe('enc_butler');
    expect(butler.noFlee).toBe(true);
    expect(butler.tutorial).toBeUndefined();
    expect(butler.heroes.map((h) => h.id)).toEqual(['gleb', 'sonya']);
    // n = 2 living heroes: fixture boss_butler 60/7 -> HP ceil(0.70 * 60) = 42, ATK ceil(0.90 * 7) = 7.
    expect(butler.enemies[0]).toMatchObject({
      id: 'boss_butler',
      defId: 'boss_butler',
      hp: 42,
      maxHp: 42,
      atk: 7,
      def: 2,
      spd: 4,
      boss: true,
      pattern: 'butler',
      kitWeak: true,
      prayImmune: true,
      noFlee: true,
    });
  });

  it('applyBattleResult consumes slot/bag medkits, drops dead heroes items and passes hooks/room', async () => {
    const db = await content();
    const base = createNewGame(db, 11);
    const withKit = {
      ...base,
      storyBag: ['medkit'],
      heroes: base.heroes.map((entry) =>
        entry.id === 'gleb'
          ? { ...entry, slots: ['medkit', 'galoshes'] as [string | null, string | null], hp: 20 }
          : entry,
      ),
    };
    const next = applyBattleResult(
      withKit,
      {
        outcome: 'victory',
        encounterId: 'enc_porch_shadow',
        noFlee: false,
        heroes: [
          {
            id: 'gleb',
            hp: 35,
            prayer: 2,
            alive: true,
            items: [
              { id: 'thermal_lamp', source: 'unique' },
              { id: 'galoshes', source: 'slot' },
            ],
          },
          { id: 'lera', hp: 32, prayer: 4, alive: true, items: [{ id: 'flash_camera', source: 'unique' }] },
          {
            id: 'sonya',
            hp: 0,
            prayer: 0,
            alive: false,
            items: [{ id: 'lockpicks', source: 'unique' }],
          },
        ],
        log: [],
        rngState: 1234,
        consumedFromBag: ['medkit'],
      },
      db,
      { roomId: 'z3_dining' },
    );
    expect(next.rngState).toBe(1234);
    expect(next.storyBag).toEqual([]);
    expect(next.counters.encounter_cooldown).toBe(20);
    const gleb = next.heroes.find((h) => h.id === 'gleb');
    expect(gleb).toMatchObject({
      hp: 35,
      prayer: 2,
      alive: true,
      uniqueItem: 'thermal_lamp',
      slots: ['galoshes', null],
    });
    expect(next.heroes.find((h) => h.id === 'sonya')).toMatchObject({
      alive: false,
      hp: 0,
      uniqueItem: null,
      slots: [null, null],
    });
    expect(next.flags.hero_sonya_dead).toBe(true);
    expect(next.floorItems.z3_dining?.map((entry) => entry.itemId).sort()).toEqual(['lockpicks']);
    expect(next.groups.find((g) => g.id === 'group_a')?.members).toEqual(['gleb', 'lera']);
  });

  it('a fallen kit hero drops restorer_kit and the survivors lose the kit bonus/seams', async () => {
    const db = await content();
    const base = createNewGame(db, 11);
    const next = applyBattleResult(
      base,
      {
        outcome: 'victory',
        encounterId: 'enc_butler',
        noFlee: true,
        heroes: [
          { id: 'timur', hp: 0, prayer: 0, alive: false, items: [{ id: 'restorer_kit', source: 'unique' }] },
          { id: 'mark', hp: 28, prayer: 10, alive: true, items: [{ id: 'dictaphone', source: 'unique' }] },
        ],
        log: [],
        rngState: base.rngState,
        consumedFromBag: [],
      },
      db,
      { roomId: 'z3_dining' },
    );
    expect(next.flags.hero_timur_dead).toBe(true);
    expect(next.floorItems.z3_dining?.map((entry) => entry.itemId)).toContain('restorer_kit');
    expect(next.groups.find((g) => g.id === 'group_b')?.members).toEqual(['mark']);
    expect(battleItems(next, db, 'mark').some((entry) => entry.id === 'restorer_kit')).toBe(false);

    const mark = next.heroes.find((entry) => entry.id === 'mark');
    if (!mark) throw new Error('hero');
    const seed = 99;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [
        {
          id: 'mark',
          nameKey: 'hero.mark.name',
          hp: mark.hp,
          maxHp: mark.maxHp,
          atk: mark.atk,
          def: mark.def,
          spd: mark.spd,
          prayer: mark.prayer,
          items: battleItems(next, db, 'mark'),
        },
      ],
      enemies: [enemy('boss_butler', { hp: 500, maxHp: 500, def: 4, atk: 1, spd: 1, boss: true, kitWeak: true })],
    });
    engine.submit({ type: 'attack', targetIndex: 0 });
    const expected = heroAttackDamage(mark.atk, 4, new Rng(seed), { kitBonus: 0 });
    expect(engine.combatant('boss_butler').hp).toBe(500 - expected.damage);
    expect(engine.combatant('boss_butler').seamsUntilRound).toBe(0);
    expect(engine.logTail(5).some((entry) => entry.key === 'battle.seams_open')).toBe(false);
  });

  it('Timur death keeps already opened seams; another hero extends them with restorer_kit_spare from storyBag', async () => {
    const db = await content();
    const extended = {
      ...db,
      items: [
        ...db.items,
        {
          id: 'restorer_kit_spare',
          nameKey: 'item.restorer_kit_spare.name',
          descKey: 'item.restorer_kit_spare.desc',
          icon: 0,
          category: 'spare' as const,
          battleEffect: { type: 'none' as const },
          passive: { kitWeakBonus: 2, opensSeams: true },
        },
      ],
    };
    const base = createNewGame(db, 21);
    const state = { ...base, storyBag: ['restorer_kit_spare'] };
    expect(battleItems(state, extended, 'gleb').find((entry) => entry.id === 'restorer_kit_spare')).toMatchObject({
      source: 'bag',
      passive: { kitWeakBonus: 2, opensSeams: true },
    });
    const timur = state.heroes.find((entry) => entry.id === 'timur');
    const gleb = state.heroes.find((entry) => entry.id === 'gleb');
    if (!timur || !gleb) throw new Error('hero');

    const seed = 83;
    const engine = new BattleEngine({
      rngState: seed,
      heroes: [
        {
          id: 'timur',
          nameKey: 'hero.timur.name',
          hp: timur.hp,
          maxHp: timur.maxHp,
          atk: timur.atk,
          def: timur.def,
          spd: timur.spd,
          prayer: timur.prayer,
          items: battleItems(state, extended, 'timur'),
        },
        {
          id: 'gleb',
          nameKey: 'hero.gleb.name',
          hp: gleb.hp,
          maxHp: gleb.maxHp,
          atk: gleb.atk,
          def: gleb.def,
          spd: gleb.spd,
          prayer: gleb.prayer,
          items: battleItems(state, extended, 'gleb'),
        },
      ],
      enemies: [
        enemy('boss_butler', {
          hp: 1000,
          maxHp: 1000,
          atk: 1,
          def: 4,
          spd: 1,
          boss: true,
          pattern: 'butler',
          kitWeak: true,
          prayImmune: true,
          noFlee: true,
        }),
      ],
    });
    playRound(engine, attackPolicy); // Timur's kit opens seams; Gleb's spare hit does not extend past round 2 yet.
    expect(engine.round).toBe(2);
    const boss = engine.combatant('boss_butler');
    expect(boss.seamsUntilRound).toBe(2);
    expect(engine.effectiveDef('boss_butler')).toBe(1);

    // Timur dies after the seams are opened: the opened seams are not reset.
    engine.combatant('timur').alive = false;
    engine.combatant('timur').hp = 0;
    expect(boss.seamsUntilRound).toBe(2);
    expect(engine.effectiveDef('boss_butler')).toBe(1);

    const hpBefore = boss.hp;
    const seed2 = engine.rngState();
    const status = engine.status();
    expect(status.kind).toBe('input');
    if (status.kind === 'input') expect(status.heroId).toBe('gleb');
    engine.submit({ type: 'attack', targetIndex: 0 });
    const expected = heroAttackDamage(gleb.atk, 1, new Rng(seed2), { kitBonus: 2 });
    expect(boss.hp).toBe(hpBefore - expected.damage); // struck against current DEF 1
    expect(boss.seamsUntilRound).toBe(3); // spare from storyBag extended seams in round 2
    expect(engine.effectiveDef('boss_butler')).toBe(1);
    expect(engine.logTail(5).some((entry) => entry.key === 'battle.seams_open')).toBe(true);
  });

  it('a new battle after GroupWipe starts the boss at full HP/state (no battle state carry-over)', async () => {
    const db = await content();
    const base = createNewGame(db, 11);
    const withGroupB = { ...base, activeGroupId: 'group_b' };
    const firstConfig = buildBattle(withGroupB, db, 'enc_butler');
    expect(firstConfig.heroes.map((entry) => entry.id)).toEqual(['timur', 'mark']);
    // n = 2 living heroes: boss HP ceil(0.70 * 60) = 42, ATK ceil(0.90 * 7) = 7.
    expect(firstConfig.enemies[0]).toMatchObject({ id: 'boss_butler', hp: 42, maxHp: 42, atk: 7 });

    const engine = new BattleEngine(firstConfig);
    playRound(engine, attackPolicy); // Timur opens seams and damages the boss.
    const foughtBoss = engine.combatant('boss_butler');
    expect(foughtBoss.hp).toBeLessThan(42);
    expect(foughtBoss.seamsUntilRound).toBeGreaterThan(0);

    const wipeResult: BattleResult = {
      outcome: 'groupWipe',
      encounterId: 'enc_butler',
      noFlee: true,
      heroes: [
        { id: 'timur', hp: 0, prayer: 0, alive: false, items: [{ id: 'restorer_kit', source: 'unique' }] },
        { id: 'mark', hp: 0, prayer: 0, alive: false, items: [{ id: 'dictaphone', source: 'unique' }] },
      ],
      log: [],
      rngState: engine.rngState(),
      consumedFromBag: [],
    };
    const next = applyBattleResult(withGroupB, wipeResult, db, { roomId: 'z3_dining' });
    expect(next.groups.map((entry) => entry.id)).toEqual(['group_a']);
    expect(next.activeGroupId).toBe('group_a');

    const secondConfig = buildBattle(next, db, 'enc_butler');
    expect(secondConfig.heroes.map((entry) => entry.id)).toEqual(['gleb', 'lera', 'sonya']);
    // n = 3: the boss is rebuilt from MonsterDef at full 60/7/2/4, not from the previous fight.
    expect(secondConfig.enemies[0]).toMatchObject({ hp: 60, maxHp: 60, atk: 7, def: 2, spd: 4 });
    const fresh = new BattleEngine(secondConfig);
    const freshBoss = fresh.combatant('boss_butler');
    expect(freshBoss.hp).toBe(60);
    expect(freshBoss.seamsUntilRound).toBe(0);
    expect(freshBoss.lockDown).toBeUndefined();
    expect(freshBoss.stunned).toBe(false);
    expect(freshBoss.dazed).toBe(false);
    expect(fresh.bossActIndex).toBe(0);
    expect(fresh.round).toBe(1);
  });

  it('applyBattleResult resolves a full group wipe with boss hooks and switches group', async () => {
    const db = await content();
    const state = createNewGame(db, 11);
    const onGroupWipe = vi.fn();
    const onBecomeActive = vi.fn();
    const group = state.groups.find((entry) => entry.id === 'group_a');
    if (!group) throw new Error('group');
    const heroes = group.members.map((id) => ({
      id,
      hp: 0,
      prayer: 0,
      alive: false,
      items: [
        { id: db.heroes.find((heroDef) => heroDef.id === id)?.uniqueItem ?? '', source: 'unique' as const },
      ],
    }));
    const next = applyBattleResult(
      state,
      {
        outcome: 'groupWipe',
        encounterId: 'enc_butler',
        noFlee: true,
        heroes,
        log: [],
        rngState: state.rngState,
        consumedFromBag: [],
      },
      db,
      { hooks: { onGroupWipe, onBecomeActive }, roomId: 'gallery' },
    );
    expect(next.groups.map((entry) => entry.id)).toEqual(['group_b']);
    expect(next.activeGroupId).toBe('group_b');
    expect(next.counters.encounter_cooldown).toBe(20);
    expect(next.floorItems.gallery?.map((entry) => entry.itemId).sort()).toEqual(
      ['flash_camera', 'lockpicks', 'thermal_lamp'].sort(),
    );
    expect(next.floorItems[group.roomId]).toBeUndefined();
    expect(next.flags.hero_gleb_dead).toBe(true);
    expect(next.flags.hero_lera_dead).toBe(true);
    expect(next.flags.hero_sonya_dead).toBe(true);
    expect(onGroupWipe).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_a', activatedGroupId: 'group_b' }),
    );
    expect(onBecomeActive).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_b', previousGroupId: 'group_a' }),
    );
  });
});
