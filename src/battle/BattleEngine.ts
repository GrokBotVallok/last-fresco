import { Rng } from '../core/Rng';
import {
  effectiveDef as computeEffectiveDef,
  enemyAttackDamage,
  fleeChance,
  heroAttackDamage,
  prayerDamage,
  prayerStunChance,
  prayerVariance,
} from './formulas';
import { butlerStep, chooseBasicTarget, chooseDustTarget, chooseTrayTarget } from './monsterAi';
import type {
  AnimEvent,
  BattleLogEntry,
  BattleOutcome,
  BattleResult,
  Combatant,
  Command,
  EngineConfig,
  EngineStatus,
} from './types';

type Phase = 'select' | 'exec' | 'over';

/**
 * Round flow:
 * 1. every living hero selects a command (group.members order);
 * 2. the round order is built from all living combatants by SPD desc, heroes
 *    before enemies on ties, then group members / enemy array order;
 * 3. each living actor executes in that order; stunned enemies skip a turn
 *    (the stun is cleared there and does not advance the butler cycle);
 * 4. the next round starts with freshly built order and statuses checked
 *    against the new round number.
 */
export class BattleEngine {
  private rng: Rng;
  private heroes: Combatant[];
  private enemies: Combatant[];
  private god: boolean;
  private noFlee: boolean;
  private encounterId: string;
  private tutorial: boolean | undefined;
  private truthCount: number;
  private phase: Phase = 'select';
  private selectCursor = 0;
  private heroPlan = new Map<string, Command>();
  private roundOrder: Combatant[] = [];
  private execIndex = 0;
  private pending: AnimEvent | null = null;
  private endAfterAnim: BattleOutcome | null = null;
  private outcome: BattleOutcome | null = null;
  private log: BattleLogEntry[] = [];
  private consumedFromBag: string[] = [];
  private lastTrayTargetId: string | null = null;

  /** Current round counter, starting at 1 after the first beginRound. */
  round = 0;
  /** Index of the next `boss_butler` action in its four-step cycle. */
  bossActIndex = 0;
  /** Group-wide dictaphone prayer bonus: max of applied bonuses, 0/1/2. */
  dictaphoneBonus = 0;

  constructor(config: EngineConfig) {
    this.rng = new Rng(config.rngState);
    this.god = config.god === true;
    this.encounterId = config.encounterId ?? '';
    this.tutorial = config.tutorial;
    this.truthCount = config.truthCount ?? 0;
    this.heroes = config.heroes.map((hero) => ({
      id: hero.id,
      defId: hero.id,
      nameKey: hero.nameKey,
      side: 'player',
      hp: hero.hp,
      maxHp: hero.maxHp,
      atk: hero.atk,
      def: hero.def,
      spd: hero.spd,
      prayer: hero.prayer,
      alive: hero.hp > 0,
      boss: false,
      pattern: 'basic',
      ghost: false,
      kitWeak: false,
      prayImmune: false,
      noFlee: false,
      stunned: false,
      dazed: false,
      seamsUntilRound: 0,
      items: hero.items.map((item) => ({
        ...item,
        passive: item.passive ? { ...item.passive } : undefined,
      })),
    }));
    this.enemies = config.enemies.map((enemy) => ({
      id: enemy.id,
      defId: enemy.defId,
      nameKey: enemy.nameKey,
      side: 'enemy',
      hp: enemy.hp,
      maxHp: enemy.maxHp,
      atk: enemy.atk,
      def: enemy.def,
      spd: enemy.spd,
      prayer: 0,
      alive: enemy.hp > 0,
      boss: enemy.boss === true,
      pattern: enemy.pattern ?? 'basic',
      ghost: enemy.ghost === true,
      kitWeak: enemy.kitWeak === true,
      prayImmune: enemy.prayImmune === true,
      noFlee: enemy.noFlee === true,
      stunned: false,
      dazed: false,
      seamsUntilRound: 0,
      items: [],
    }));
    this.noFlee = config.noFlee === true || this.enemies.some((enemy) => enemy.noFlee);
    this.beginRound();
  }

  status(): EngineStatus {
    if (this.phase === 'over' && this.outcome) return { kind: 'over', outcome: this.outcome };
    if (this.pending) return { kind: 'anim', anim: this.pending };
    if (this.phase === 'select') {
      const living = this.livingHeroes();
      const hero = living[this.selectCursor];
      if (!hero) {
        this.outcome = living.length === 0 ? 'groupWipe' : 'victory';
        this.phase = 'over';
        return { kind: 'over', outcome: this.outcome };
      }
      return { kind: 'input', heroId: hero.id, index: this.selectCursor, total: living.length };
    }
    if (this.outcome) return { kind: 'over', outcome: this.outcome };
    return { kind: 'over', outcome: 'victory' };
  }

  combatant(id: string): Combatant {
    const found = [...this.heroes, ...this.enemies].find((entry) => entry.id === id);
    if (!found) throw new Error(`combatant:${id}`);
    return found;
  }

  heroIndex(id: string): number {
    return this.heroes.findIndex((hero) => hero.id === id);
  }

  enemyIds(): string[] {
    return this.enemies.filter((enemy) => enemy.alive).map((enemy) => enemy.id);
  }

  livingHeroes(): Combatant[] {
    return this.heroes.filter((hero) => hero.alive);
  }

  livingEnemies(): Combatant[] {
    return this.enemies.filter((enemy) => enemy.alive);
  }

  /** Effective DEF of a combatant for the current round. */
  effectiveDef(target: Combatant | string): number {
    const combatant = typeof target === 'string' ? this.combatant(target) : target;
    return computeEffectiveDef(combatant, this.round);
  }

  /** Current RNG state (exported for deterministic-order checks and result snapshots). */
  rngState(): number {
    return this.rng.getState();
  }

  submit(command: Command): void {
    if (this.phase !== 'select' || this.pending || this.outcome) throw new Error('battle.not_input');
    const hero = this.livingHeroes()[this.selectCursor];
    if (!hero) throw new Error('battle.no_hero');
    this.heroPlan.set(hero.id, command);
    this.selectCursor += 1;
    if (this.selectCursor >= this.livingHeroes().length) {
      this.phase = 'exec';
      this.execIndex = 0;
      this.queueNext();
    }
  }

  ack(): void {
    if (!this.pending) throw new Error('battle.no_anim');
    this.pending = null;
    if (this.endAfterAnim) {
      this.outcome = this.endAfterAnim;
      this.endAfterAnim = null;
      this.phase = 'over';
      return;
    }
    this.queueNext();
  }

  logTail(count: number): BattleLogEntry[] {
    return this.log.slice(-count).map((entry) => ({ ...entry }));
  }

  result(): BattleResult {
    if (!this.outcome) throw new Error('battle.unfinished');
    const result: BattleResult = {
      outcome: this.outcome,
      encounterId: this.encounterId,
      noFlee: this.noFlee,
      heroes: this.heroes.map((hero) => ({
        id: hero.id,
        hp: hero.hp,
        prayer: hero.prayer,
        alive: hero.alive,
        items: hero.items.map((item) => ({ id: item.id, source: item.source })),
      })),
      log: this.log.map((entry) => ({ ...entry })),
      rngState: this.rng.getState(),
      consumedFromBag: [...this.consumedFromBag],
    };
    if (this.tutorial !== undefined) result.tutorial = this.tutorial;
    return result;
  }

  private checkSides(): boolean {
    if (this.livingHeroes().length === 0) {
      this.outcome = 'groupWipe';
      this.phase = 'over';
      this.pending = null;
      return true;
    }
    if (this.livingEnemies().length === 0) {
      this.outcome = 'victory';
      this.phase = 'over';
      this.pending = null;
      return true;
    }
    return false;
  }

  /** Deterministic initiative: SPD desc; heroes before enemies; members/array order. */
  private initiativeOrder(): Combatant[] {
    const entries = [
      ...this.livingHeroes().map((combatant, index) => ({ combatant, index, sideRank: 0 })),
      ...this.livingEnemies().map((combatant, index) => ({ combatant, index, sideRank: 1 })),
    ];
    entries.sort((a, b) => {
      const speed = b.combatant.spd - a.combatant.spd;
      if (speed !== 0) return speed;
      if (a.sideRank !== b.sideRank) return a.sideRank - b.sideRank;
      return a.index - b.index;
    });
    return entries.map((entry) => entry.combatant);
  }

  private beginRound(): void {
    this.heroPlan = new Map();
    this.selectCursor = 0;
    this.pending = null;
    if (this.checkSides()) return;
    this.round += 1;
    this.roundOrder = this.initiativeOrder();
    this.phase = 'select';
  }

  private queueNext(): void {
    if (this.phase === 'over') return;
    if (this.checkSides()) return;
    if (this.phase !== 'exec') return;
    while (this.execIndex < this.roundOrder.length) {
      const actor = this.roundOrder[this.execIndex];
      this.execIndex += 1;
      if (!actor || !actor.alive) continue;
      if (actor.side === 'player') {
        const command = this.heroPlan.get(actor.id);
        if (!command) continue;
        this.pending = this.applyHero(actor, command);
        return;
      }
      if (actor.stunned) {
        actor.stunned = false;
        this.pending = this.push({ key: 'battle.stun', actorId: actor.id, sfx: 'ui' });
        return;
      }
      this.pending = this.applyEnemy(actor);
      return;
    }
    this.beginRound();
  }

  private push(anim: AnimEvent): AnimEvent {
    this.log.push({ key: anim.key, actorId: anim.actorId, targetId: anim.targetId, amount: anim.amount });
    return anim;
  }

  private livingTarget(pool: Combatant[], index: number): Combatant | null {
    const picked = pool[index];
    if (picked?.alive) return picked;
    return pool.find((entry) => entry.alive) ?? null;
  }

  private hurt(target: Combatant, amount: number): number {
    if (target.side === 'player' && this.god) return 0;
    const dealt = Math.max(0, amount);
    target.hp = Math.max(0, target.hp - dealt);
    if (target.hp === 0) target.alive = false;
    return dealt;
  }

  private kitBonus(actor: Combatant, target: Combatant): number {
    if (!target.kitWeak) return 0;
    let best = 0;
    for (const item of actor.items) {
      const fallback = item.id === 'restorer_kit' ? 4 : item.id === 'restorer_kit_spare' ? 2 : 0;
      const bonus = item.passive?.kitWeakBonus ?? fallback;
      if (bonus > best) best = bonus;
    }
    return best;
  }

  private consumeItem(actor: Combatant, index: number): void {
    const item = actor.items[index];
    if (!item || !item.consume) return;
    if (item.source === 'bag') {
      this.consumedFromBag.push(item.id);
      for (const hero of this.heroes) {
        hero.items = hero.items.filter((entry) => !(entry.source === 'bag' && entry.id === item.id));
      }
      return;
    }
    actor.items.splice(index, 1);
  }

  private applyHero(actor: Combatant, command: Command): AnimEvent {
    if (command.type === 'flee') {
      if (this.noFlee) return this.push({ key: 'battle.noflee', actorId: actor.id, sfx: 'ui' });
      const heroes = this.livingHeroes();
      const enemies = this.livingEnemies();
      const average = (list: Combatant[]) =>
        list.reduce((sum, entry) => sum + entry.spd, 0) / Math.max(1, list.length);
      const chance = fleeChance(average(heroes), average(enemies));
      if (this.rng.chance(chance)) {
        this.endAfterAnim = 'fled';
        return this.push({ key: 'battle.flee_ok', actorId: actor.id, sfx: 'ui' });
      }
      return this.push({ key: 'battle.flee_fail', actorId: actor.id, sfx: 'ui' });
    }

    if (command.type === 'pray') {
      if (actor.prayer <= 0) return this.push({ key: 'battle.pray_empty', actorId: actor.id, sfx: 'ui' });
      const target = this.livingTarget(this.enemies, command.targetIndex ?? 0);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      const prayerBefore = actor.prayer;
      actor.prayer -= 1;
      if (target.prayImmune) {
        return this.push({ key: 'battle.pray_immune', actorId: actor.id, targetId: target.id, sfx: 'ui' });
      }
      const variance = prayerVariance(this.rng);
      const amount = prayerDamage(prayerBefore, this.truthCount, this.dictaphoneBonus, variance);
      const dealt = this.hurt(target, amount);
      const anim = this.push({
        key: 'battle.pray',
        actorId: actor.id,
        targetId: target.id,
        amount: dealt,
        sfx: 'heal',
      });
      if (target.alive) {
        const stunned = this.rng.chance(prayerStunChance(this.truthCount));
        if (stunned && !target.stunned) {
          target.stunned = true;
          this.log.push({ key: 'battle.stun', actorId: target.id });
        }
      }
      return anim;
    }

    if (command.type === 'item') {
      const index = actor.items.findIndex((item) => item.id === command.itemId);
      const item = index >= 0 ? actor.items[index] : undefined;
      if (!item || item.kind === 'none') {
        return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      }

      if (item.kind === 'heal') {
        const picked = this.heroes[command.targetIndex];
        let target: Combatant | null = null;
        if (picked?.alive) {
          if (picked.hp >= picked.maxHp) {
            return this.push({ key: 'battle.item_fail', actorId: actor.id, targetId: picked.id, sfx: 'ui' });
          }
          target = picked;
        } else {
          target = this.heroes.find((hero) => hero.alive && hero.hp < hero.maxHp) ?? null;
        }
        if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
        const power = item.power > 0 ? item.power : 15;
        const gained = Math.min(target.maxHp - target.hp, power);
        target.hp += gained;
        this.consumeItem(actor, index);
        return this.push({ key: 'battle.heal', actorId: actor.id, targetId: target.id, amount: gained, sfx: 'heal' });
      }

      if (item.kind === 'dictaphone') {
        const bonus = Math.max(0, item.prayerBonus ?? item.power);
        this.dictaphoneBonus = Math.max(this.dictaphoneBonus, bonus);
        this.consumeItem(actor, index);
        return this.push({
          key: 'battle.dictaphone',
          actorId: actor.id,
          targetId: actor.id,
          amount: bonus,
          sfx: 'heal',
        });
      }

      const target = this.livingTarget(this.enemies, command.targetIndex);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });

      if (item.kind === 'flash') {
        // 02 §5.4: flash_camera only stuns ghosts (wet_shadow); bosses and non-ghosts are immune.
        if (target.boss || !target.ghost) {
          this.consumeItem(actor, index);
          return this.push({ key: 'battle.immune', actorId: actor.id, targetId: target.id, sfx: 'ui' });
        }
        target.stunned = true;
        this.consumeItem(actor, index);
        return this.push({ key: 'battle.flash', actorId: actor.id, targetId: target.id, sfx: 'ui' });
      }

      if (item.kind === 'lockDown') {
        if (target.boss) {
          return this.push({ key: 'battle.thick_skin', actorId: actor.id, targetId: target.id, sfx: 'ui' });
        }
        const amount = Math.max(0, item.lockAmount ?? item.power);
        const untilRound = this.round + 1;
        const previous = target.lockDown;
        if (previous && this.round <= previous.untilRound) {
          target.lockDown = {
            amount: Math.max(previous.amount, amount),
            untilRound: Math.max(previous.untilRound, untilRound),
          };
        } else {
          target.lockDown = { amount, untilRound };
        }
        this.consumeItem(actor, index);
        return this.push({
          key: 'battle.lockdown',
          actorId: actor.id,
          targetId: target.id,
          amount,
          sfx: 'ui',
        });
      }

      return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
    }

    // Attack.
    const target = this.livingTarget(this.enemies, command.targetIndex);
    if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
    const defEff = this.effectiveDef(target);
    const kit = this.kitBonus(actor, target);
    const dazed = actor.dazed;
    actor.dazed = false;
    const rolled = heroAttackDamage(actor.atk, defEff, this.rng, { kitBonus: kit, dazed });
    const dealt = this.hurt(target, rolled.damage);
    const hit = this.push({
      key: 'battle.hit',
      actorId: actor.id,
      targetId: target.id,
      amount: dealt,
      sfx: 'hit',
    });
    if (kit > 0 && target.boss && target.alive) {
      const next = Math.max(target.seamsUntilRound, this.round + 1);
      if (next !== target.seamsUntilRound) {
        target.seamsUntilRound = next;
        this.log.push({ key: 'battle.seams_open', actorId: actor.id, targetId: target.id });
      }
    }
    if (!target.alive) return this.push({ key: 'battle.die', actorId: target.id, sfx: 'hit' });
    return hit;
  }

  private applyEnemy(actor: Combatant): AnimEvent {
    if (actor.pattern === 'butler') return this.applyButler(actor);
    const target = chooseBasicTarget(this.heroes, this.rng);
    if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
    const amount = enemyAttackDamage(actor.atk, target.def, this.rng);
    const dealt = this.hurt(target, amount);
    const hit = this.push({
      key: 'battle.hit',
      actorId: actor.id,
      targetId: target.id,
      amount: dealt,
      sfx: 'hit',
    });
    if (!target.alive) return this.push({ key: 'battle.die', actorId: target.id, sfx: 'hit' });
    return hit;
  }

  private applyButler(actor: Combatant): AnimEvent {
    const step = butlerStep(this.bossActIndex);
    this.bossActIndex = (this.bossActIndex + 1) % 4;
    if (step === 'tray') {
      const target = chooseTrayTarget(this.heroes, this.lastTrayTargetId, this.rng);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      this.lastTrayTargetId = target.id;
      const amount = enemyAttackDamage(actor.atk, target.def, this.rng);
      const dealt = this.hurt(target, amount);
      const hit = this.push({
        key: 'battle.butler_tray',
        actorId: actor.id,
        targetId: target.id,
        amount: dealt,
        sfx: 'hit',
      });
      if (!target.alive) return this.push({ key: 'battle.die', actorId: target.id, sfx: 'hit' });
      return hit;
    }
    if (step === 'dust') {
      const target = chooseDustTarget(this.heroes);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      target.dazed = true;
      return this.push({ key: 'battle.butler_dust', actorId: actor.id, targetId: target.id, sfx: 'ui' });
    }
    if (step === 'raise') return this.push({ key: 'battle.butler_raise', actorId: actor.id, sfx: 'ui' });
    return this.push({ key: 'battle.butler_creak', actorId: actor.id, sfx: 'ui' });
  }
}

export function playBattle(config: EngineConfig, policy: (engine: BattleEngine) => Command): BattleResult {
  const engine = new BattleEngine(config);
  for (let guard = 0; guard < 2000; guard += 1) {
    const status = engine.status();
    if (status.kind === 'over') return engine.result();
    if (status.kind === 'input') engine.submit(policy(engine));
    else engine.ack();
  }
  throw new Error('battle.timeout');
}
