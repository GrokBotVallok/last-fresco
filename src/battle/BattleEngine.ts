import { Rng } from '../core/Rng';
import { fleeChance, physicalDamage } from './formulas';
import { chooseEnemyAction } from './monsterAi';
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

type Phase = 'select' | 'execHero' | 'execEnemy' | 'over';

interface Planned {
  id: string;
  cmd: Command;
}

/**
 * Turn flow, matching the requested FSM:
 * PlayerSelect (every living hero) -> ResolveOrder (speed) -> ExecuteAction
 * -> CheckOutcome -> EnemyTurn -> CheckOutcome -> PlayerSelect.
 * Enemies act after the whole party. Speed orders each side on its own.
 * Each executed action is an anim the scene must ack, which is the promise boundary.
 */
export class BattleEngine {
  private rng: Rng;
  private heroes: Combatant[];
  private enemies: Combatant[];
  private flags: Record<string, boolean>;
  private god: boolean;
  private phase: Phase = 'select';
  private selectCursor = 0;
  private heroPlan: Planned[] = [];
  private enemyPlan: Planned[] = [];
  private execIndex = 0;
  private pending: AnimEvent | null = null;
  private endAfterAnim: BattleOutcome | null = null;
  private outcome: BattleOutcome | null = null;
  private log: BattleLogEntry[] = [];

  constructor(config: EngineConfig) {
    this.rng = new Rng(config.rngState);
    this.flags = { ...config.flags };
    this.god = config.god === true;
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
      ai: 'basic',
      stun: 0,
      defBuff: 0,
      items: hero.items.map((item) => ({ ...item })),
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
      boss: enemy.boss,
      ai: enemy.ai,
      stun: 0,
      defBuff: 0,
      items: [],
    }));
    if (this.enemies.some((enemy) => enemy.boss) && this.flags.fresco_truth_seen !== true) {
      this.log.push({ key: 'battle.retreat', actorId: 'ghost' });
      this.outcome = 'retreat';
      this.phase = 'over';
      return;
    }
    this.beginSelect();
  }

  status(): EngineStatus {
    if (this.phase === 'over' && this.outcome) return { kind: 'over', outcome: this.outcome };
    if (this.pending) return { kind: 'anim', anim: this.pending };
    const living = this.livingHeroes();
    const hero = living[this.selectCursor];
    if (!hero) {
      this.outcome = living.length === 0 ? 'groupWipe' : 'victory';
      this.phase = 'over';
      return { kind: 'over', outcome: this.outcome };
    }
    return { kind: 'input', heroId: hero.id, index: this.selectCursor, total: living.length };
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

  submit(command: Command): void {
    if (this.phase !== 'select' || this.pending || this.outcome) throw new Error('battle.not_input');
    const hero = this.livingHeroes()[this.selectCursor];
    if (!hero) throw new Error('battle.no_hero');
    this.heroPlan.push({ id: hero.id, cmd: command });
    this.selectCursor += 1;
    if (this.selectCursor >= this.livingHeroes().length) {
      this.heroPlan = this.orderPlans(this.heroPlan);
      this.phase = 'execHero';
      this.execIndex = 0;
      this.queueNext();
    }
  }

  ack(): void {
    if (!this.pending) throw new Error('battle.no_anim');
    this.pending = null;
    if (this.endAfterAnim) {
      this.outcome = this.endAfterAnim;
      this.phase = 'over';
      this.endAfterAnim = null;
      return;
    }
    this.queueNext();
  }

  logTail(count: number): BattleLogEntry[] {
    return this.log.slice(-count).map((entry) => ({ ...entry }));
  }

  result(): BattleResult {
    if (!this.outcome) throw new Error('battle.unfinished');
    return {
      outcome: this.outcome,
      heroes: this.heroes.map((hero) => ({
        id: hero.id,
        hp: hero.hp,
        prayer: hero.prayer,
        alive: hero.alive,
        items: hero.items.map((item) => ({ id: item.id, charges: item.charges })),
      })),
      log: this.log.map((entry) => ({ ...entry })),
      rngState: this.rng.getState(),
    };
  }

  /** Rolls tie-breaks once per actor before sorting. A comparator must not draw RNG. */
  private orderPlans(plans: Planned[]): Planned[] {
    const rolls = new Map(plans.map((plan) => [plan.id, this.rng.nextU32()]));
    return [...plans].sort((a, b) => {
      const speed = this.combatant(b.id).spd - this.combatant(a.id).spd;
      if (speed !== 0) return speed;
      return (rolls.get(a.id) ?? 0) - (rolls.get(b.id) ?? 0) || (a.id < b.id ? -1 : 1);
    });
  }

  private livingHeroes(): Combatant[] {
    return this.heroes.filter((hero) => hero.alive);
  }

  private livingEnemies(): Combatant[] {
    return this.enemies.filter((enemy) => enemy.alive);
  }

  private beginSelect(): void {
    if (this.livingHeroes().length === 0) {
      this.outcome = 'groupWipe';
      this.phase = 'over';
      return;
    }
    if (this.livingEnemies().length === 0) {
      this.outcome = 'victory';
      this.phase = 'over';
      return;
    }
    for (const hero of this.heroes) hero.defBuff = 0;
    this.phase = 'select';
    this.heroPlan = [];
    this.selectCursor = 0;
    this.pending = null;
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

  private queueNext(): void {
    if (this.phase === 'over') return;
    if (this.checkSides()) return;
    if (this.phase === 'execHero') {
      if (this.execIndex >= this.heroPlan.length) {
        this.phase = 'execEnemy';
        const living = this.livingEnemies();
        const order = this.orderPlans(living.map((enemy) => ({ id: enemy.id, cmd: { type: 'attack', targetIndex: 0 } })));
        this.enemyPlan = order.map((planned) => {
          const enemy = this.combatant(planned.id);
          return { id: enemy.id, cmd: chooseEnemyAction(enemy, this.heroes, this.rng) };
        });
        this.execIndex = 0;
        this.queueNext();
        return;
      }
      const step = this.heroPlan[this.execIndex];
      this.execIndex += 1;
      if (!step) return;
      const actor = this.heroes.find((hero) => hero.id === step.id);
      if (!actor?.alive) {
        this.queueNext();
        return;
      }
      this.pending = this.apply(actor, step.cmd);
      return;
    }
    if (this.execIndex >= this.enemyPlan.length) {
      this.beginSelect();
      return;
    }
    const step = this.enemyPlan[this.execIndex];
    this.execIndex += 1;
    if (!step) return;
    const actor = this.enemies.find((enemy) => enemy.id === step.id);
    if (!actor?.alive) {
      this.queueNext();
      return;
    }
    if (actor.stun > 0) {
      actor.stun -= 1;
      this.pending = this.push({ key: 'battle.stun', actorId: actor.id, sfx: 'ui' });
      return;
    }
    this.pending = this.apply(actor, step.cmd);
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

  private hurt(target: Combatant, amount: number, immune: boolean): number {
    if (immune) return 0;
    if (target.side === 'player' && this.god) return 0;
    const dealt = Math.max(0, amount);
    target.hp = Math.max(0, target.hp - dealt);
    if (target.hp === 0) target.alive = false;
    return dealt;
  }

  private immune(target: Combatant): boolean {
    return target.boss && this.flags.fresco_truth_seen !== true;
  }

  private apply(actor: Combatant, command: Command): AnimEvent {
    if (command.type === 'flee') {
      if (actor.side === 'enemy') {
        actor.alive = false;
        actor.hp = 0;
        return this.push({ key: 'battle.enemy_flee', actorId: actor.id, sfx: 'ui' });
      }
      if (this.enemies.some((enemy) => enemy.alive && enemy.boss)) {
        return this.push({ key: 'battle.noflee', actorId: actor.id, sfx: 'ui' });
      }
      const heroes = this.livingHeroes();
      const enemies = this.livingEnemies();
      const avg = (list: Combatant[]) => list.reduce((sum, entry) => sum + entry.spd, 0) / Math.max(1, list.length);
      const chance = fleeChance(avg(heroes), avg(enemies));
      if (this.rng.chance(chance)) {
        this.endAfterAnim = 'flee';
        return this.push({ key: 'battle.flee_ok', actorId: actor.id, sfx: 'ui' });
      }
      return this.push({ key: 'battle.flee_fail', actorId: actor.id, sfx: 'ui' });
    }
    if (command.type === 'pray') {
      if (actor.prayer <= 0) return this.push({ key: 'battle.pray_empty', actorId: actor.id, sfx: 'ui' });
      actor.prayer -= 1;
      const healed = Math.min(actor.maxHp - actor.hp, 12);
      actor.hp += healed;
      actor.defBuff += 3;
      const boss = this.livingEnemies().find((enemy) => enemy.boss);
      if (boss && this.flags.fresco_truth_seen === true) {
        const smite = Math.max(1, 16 + ((this.rng.nextU32() % 5) - 2));
        const dealt = this.hurt(boss, smite, false);
        this.push({ key: 'battle.pray', actorId: actor.id, targetId: actor.id, amount: healed, sfx: 'heal' });
        return this.push({ key: 'battle.smite', actorId: actor.id, targetId: boss.id, amount: dealt, sfx: 'hit' });
      }
      return this.push({ key: 'battle.pray', actorId: actor.id, targetId: actor.id, amount: healed, sfx: 'heal' });
    }
    if (command.type === 'item') {
      const index = actor.items.findIndex((item) => item.id === command.itemId);
      const item = index >= 0 ? actor.items[index] : undefined;
      if (!item || item.kind === 'none') return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      if (item.charges != null && item.charges <= 0) return this.push({ key: 'item.empty', actorId: actor.id, sfx: 'ui' });
      if (item.kind === 'heal') {
        const target = this.livingTarget(this.heroes, command.targetIndex) ?? actor;
        const gained = Math.min(target.maxHp - target.hp, item.power);
        target.hp += gained;
        if (item.charges != null) item.charges -= 1;
        if (item.consume) actor.items.splice(index, 1);
        return this.push({ key: 'battle.heal', actorId: actor.id, targetId: target.id, amount: gained, sfx: 'heal' });
      }
      if (item.kind === 'dictaphone') {
        const bonus = Math.max(0, item.prayerBonus ?? item.power);
        for (const hero of this.livingHeroes()) hero.prayer += bonus;
        if (item.consume) actor.items.splice(index, 1);
        return this.push({ key: 'battle.pray', actorId: actor.id, targetId: actor.id, amount: bonus, sfx: 'heal' });
      }
      const target = this.livingTarget(this.enemies, command.targetIndex);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      if (item.kind === 'flash') {
        if (!this.immune(target)) target.stun += 1;
        return this.push({
          key: this.immune(target) ? 'battle.immune' : 'battle.flash',
          actorId: actor.id,
          targetId: target.id,
          sfx: 'ui',
        });
      }
      if (item.kind === 'lockDown') {
        if (target.boss) {
          return this.push({ key: 'battle.immune', actorId: actor.id, targetId: target.id, sfx: 'ui' });
        }
        const amount = Math.max(0, item.lockAmount ?? item.power);
        target.def = Math.max(0, target.def - amount);
        if (item.consume) actor.items.splice(index, 1);
        return this.push({
          key: 'battle.hit',
          actorId: actor.id,
          targetId: target.id,
          amount: 0,
          sfx: 'hit',
        });
      }
      const bonus = item.kind === 'burn' ? item.power : item.kind === 'jab' || item.kind === 'suck' ? item.power : 0;
      const dealt = this.hurt(target, this.immune(target) ? 0 : physicalDamage(bonus, target.def, this.rng), this.immune(target));
      if (item.consume) actor.items.splice(index, 1);
      if (item.charges != null) item.charges -= 1;
      return this.push({
        key: this.immune(target) ? 'battle.immune' : 'battle.hit',
        actorId: actor.id,
        targetId: target.id,
        amount: dealt,
        sfx: 'hit',
      });
    }
    const foes = actor.side === 'player' ? this.enemies : this.heroes;
    const target = this.livingTarget(foes, command.targetIndex);
    if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
    const immune = this.immune(target);
    const dealt = immune ? 0 : this.hurt(target, physicalDamage(actor.atk, target.def + target.defBuff, this.rng), false);
    if (immune) this.hurt(target, 0, true);
    if (!target.alive) {
      this.push({ key: 'battle.hit', actorId: actor.id, targetId: target.id, amount: dealt, sfx: 'hit' });
      return this.push({ key: 'battle.die', actorId: target.id, sfx: 'hit' });
    }
    return this.push({
      key: immune ? 'battle.immune' : 'battle.hit',
      actorId: actor.id,
      targetId: target.id,
      amount: dealt,
      sfx: 'hit',
    });
  }
}

export function playBattle(config: EngineConfig, policy: (engine: BattleEngine) => Command): BattleResult {
  const engine = new BattleEngine(config);
  for (let guard = 0; guard < 800; guard += 1) {
    const status = engine.status();
    if (status.kind === 'over') return engine.result();
    if (status.kind === 'input') engine.submit(policy(engine));
    else engine.ack();
  }
  throw new Error('battle.timeout');
}
