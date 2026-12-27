import { Rng } from '../core/Rng';
import {
  BATTLE_LOG_DAMP_GRIP,
  BATTLE_LOG_DAMP_INHALE,
  BATTLE_LOG_DAMP_WIND,
  BATTLE_LOG_DICTAPHONE_STUDIO,
  BATTLE_LOG_FLASH_MISS,
  BATTLE_LOG_FOG_BLOCK,
  BATTLE_LOG_FOG_CLEAR,
  BATTLE_LOG_FOG_CLEAR_PRAY,
  BATTLE_LOG_KEEPER_CHUNK,
  BATTLE_LOG_KEEPER_LAYERS,
  BATTLE_LOG_KEEPER_SETTLE,
  BATTLE_LOG_KEEPER_SQUEEZE,
  BATTLE_LOG_LAYERS,
  BATTLE_LOG_PHASE,
  BATTLE_LOG_SEVERSKY_BRUSH,
  BATTLE_LOG_SEVERSKY_CANVAS,
  BATTLE_LOG_SEVERSKY_PAINT,
  BATTLE_LOG_SUMMON,
  CHANCE_PERCENT_DIVISOR,
  DAMP_CYCLE_LENGTH,
  KEEPER_CYCLE_LENGTH,
  RESTORER_KIT_BONUS,
  RESTORER_KIT_ITEM_ID,
  RESTORER_KIT_SPARE_BONUS,
  RESTORER_KIT_SPARE_ITEM_ID,
  SEVERSKY_CYCLE_LENGTH,
  SEVERSKY_PHASE2_MAX_ROUNDS,
  SEVERSKY_PHASE_FOG,
  SEVERSKY_PHASE_OPEN,
  SEVERSKY_PHASE_SUMMON,
  summonCountAliveMinusOne,
} from './fullBattleConfig';
import {
  effectiveDef as computeEffectiveDef,
  enemyAttackDamage,
  fleeChance,
  heroAttackDamage,
  prayerDamage,
  prayerStunChance,
  prayerVariance,
} from './formulas';
import {
  butlerStep,
  chooseBasicTarget,
  chooseDustTarget,
  chooseMaxAtkTarget,
  chooseTrayTarget,
  dampStep,
  keeperStep,
  severskyStep,
} from './monsterAi';
import type {
  AnimEvent,
  BattleLogEntry,
  BattleOutcome,
  BattleResult,
  Combatant,
  Command,
  EngineConfig,
  EngineEnemy,
  EngineStatus,
} from './types';
import { isVulnerableAfter } from './vulnerability';

type Phase = 'select' | 'exec' | 'over';

const BUTLER_CYCLE_LENGTH = 4;
const NO_BOSS_PHASE = 0;

/**
 * Round flow:
 * 1. every living hero selects a command (group.members order);
 * 2. the round order is built from all living combatants by SPD desc, heroes
 *    before enemies on ties, then group members / enemy array order;
 * 3. each living actor executes in that order; stunned enemies skip a turn
 *    (the stun is cleared there and does not advance a boss cycle);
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
  private flags: Record<string, boolean>;
  private roomId: string | undefined;
  private summonTemplates: Record<string, EngineEnemy>;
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
  private summonedSerial = 0;
  private summonedIds = new Set<string>();
  private phase2StartRound = 0;

  /** Current round counter, starting at 1 after the first beginRound. */
  round = 0;
  /** Index of the next patterned-boss action in its cycle. */
  bossActIndex = 0;
  /** Group-wide dictaphone prayer bonus: max of applied bonuses, 0/1/2. */
  dictaphoneBonus = 0;

  constructor(config: EngineConfig) {
    this.rng = new Rng(config.rngState);
    this.god = config.god === true;
    this.encounterId = config.encounterId ?? '';
    this.tutorial = config.tutorial;
    this.truthCount = config.truthCount ?? 0;
    this.flags = { ...(config.flags ?? {}) };
    this.roomId = config.roomId;
    this.summonTemplates = { ...(config.summonTemplates ?? {}) };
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
      fog: false,
      vulnerable: true,
      bossPhase: NO_BOSS_PHASE,
    }));
    this.enemies = config.enemies.map((enemy) => this.combatantFromEnemy(enemy));
    this.noFlee = config.noFlee === true || this.enemies.some((enemy) => enemy.noFlee);
    this.refreshVulnerability();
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

  /** All enemy combatants, including summoned shadows and the fallen. */
  enemyList(): Combatant[] {
    return [...this.enemies];
  }

  /** True when this combatant was spawned by a boss summon this fight. */
  isSummoned(id: string): boolean {
    return this.summonedIds.has(id);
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

  private combatantFromEnemy(enemy: EngineEnemy): Combatant {
    const combatant: Combatant = {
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
      fog: enemy.fog === true,
      vulnerable: true,
      bossPhase: enemy.pattern === 'seversky' ? SEVERSKY_PHASE_FOG : NO_BOSS_PHASE,
    };
    if (enemy.summon) combatant.summon = enemy.summon;
    if (enemy.vulnerableAfter) combatant.vulnerableAfter = enemy.vulnerableAfter;
    return combatant;
  }

  /** Initiative / phase-transition check (FULL-DESIGN §6.2). */
  private refreshVulnerability(): void {
    for (const enemy of this.enemies) {
      enemy.vulnerable = isVulnerableAfter(this.flags, enemy.vulnerableAfter, this.truthCount);
    }
  }

  private damageBlocked(target: Combatant): boolean {
    return target.fog || !target.vulnerable;
  }

  private blockedLogKey(target: Combatant): string {
    if (target.fog) return BATTLE_LOG_FOG_BLOCK;
    return BATTLE_LOG_LAYERS;
  }

  private clearFog(target: Combatant): void {
    if (!target.fog) return;
    target.fog = false;
    if (target.pattern === 'seversky' && target.bossPhase === SEVERSKY_PHASE_FOG) {
      this.enterSeverskySummon(target);
    }
  }

  private enterSeverskySummon(boss: Combatant): void {
    this.refreshVulnerability();
    boss.bossPhase = SEVERSKY_PHASE_SUMMON;
    this.phase2StartRound = this.round;
    this.log.push({ key: BATTLE_LOG_PHASE, actorId: boss.id, amount: SEVERSKY_PHASE_SUMMON });
    this.summonShadows(boss);
    this.maybeEndSeverskySummon(boss);
  }

  private summonShadows(boss: Combatant): void {
    const summon = boss.summon;
    if (!summon) return;
    const template = this.summonTemplates[summon.monsterId];
    if (!template) return;
    const count = summonCountAliveMinusOne(this.livingHeroes().length);
    for (let i = 0; i < count; i += 1) {
      this.summonedSerial += 1;
      const id = `${template.defId}#${this.summonedSerial}`;
      const spawned = this.combatantFromEnemy({ ...template, id, fog: false });
      spawned.bossPhase = NO_BOSS_PHASE;
      this.enemies.push(spawned);
      this.summonedIds.add(id);
      this.log.push({ key: BATTLE_LOG_SUMMON, actorId: boss.id, targetId: id });
    }
  }

  private livingSummons(): Combatant[] {
    return this.enemies.filter((enemy) => enemy.alive && this.summonedIds.has(enemy.id));
  }

  private maybeEndSeverskySummon(boss: Combatant): void {
    if (boss.bossPhase !== SEVERSKY_PHASE_SUMMON || !boss.alive) return;
    const expired =
      this.phase2StartRound > 0 && this.round >= this.phase2StartRound + SEVERSKY_PHASE2_MAX_ROUNDS;
    if (this.livingSummons().length > 0 && !expired) return;
    this.refreshVulnerability();
    boss.bossPhase = SEVERSKY_PHASE_OPEN;
    this.bossActIndex = 0;
    this.log.push({ key: BATTLE_LOG_PHASE, actorId: boss.id, amount: SEVERSKY_PHASE_OPEN });
  }

  private severskyBoss(): Combatant | undefined {
    return this.enemies.find((enemy) => enemy.pattern === 'seversky' && enemy.alive);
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
    this.refreshVulnerability();
    const seversky = this.severskyBoss();
    if (seversky && seversky.bossPhase === SEVERSKY_PHASE_FOG && !seversky.fog) {
      this.enterSeverskySummon(seversky);
    } else if (seversky) {
      this.maybeEndSeverskySummon(seversky);
    }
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
        const seversky = this.severskyBoss();
        if (seversky) this.maybeEndSeverskySummon(seversky);
        return;
      }
      if (actor.stunned) {
        actor.stunned = false;
        this.pending = this.push({ key: 'battle.stun', actorId: actor.id, sfx: 'ui' });
        return;
      }
      this.pending = this.applyEnemy(actor);
      const seversky = this.severskyBoss();
      if (seversky) this.maybeEndSeverskySummon(seversky);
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
      const fallback =
        item.id === RESTORER_KIT_ITEM_ID
          ? RESTORER_KIT_BONUS
          : item.id === RESTORER_KIT_SPARE_ITEM_ID
            ? RESTORER_KIT_SPARE_BONUS
            : 0;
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

  private flashSucceeds(item: { chancePercent?: number }): boolean {
    if (item.chancePercent == null) return true;
    return this.rng.chance(item.chancePercent / CHANCE_PERCENT_DIVISOR);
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
      if (target.fog) {
        this.clearFog(target);
        return this.push({
          key: BATTLE_LOG_FOG_CLEAR_PRAY,
          actorId: actor.id,
          targetId: target.id,
          sfx: 'ui',
        });
      }
      if (target.prayImmune) {
        return this.push({ key: 'battle.pray_immune', actorId: actor.id, targetId: target.id, sfx: 'ui' });
      }
      if (!target.vulnerable) {
        return this.push({ key: BATTLE_LOG_LAYERS, actorId: actor.id, targetId: target.id, sfx: 'ui' });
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
        if (item.studioOnly != null && this.roomId !== item.studioOnly) {
          return this.push({
            key: BATTLE_LOG_DICTAPHONE_STUDIO,
            actorId: actor.id,
            sfx: 'ui',
          });
        }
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
        if (!this.flashSucceeds(item)) {
          this.consumeItem(actor, index);
          return this.push({
            key: BATTLE_LOG_FLASH_MISS,
            actorId: actor.id,
            targetId: target.id,
            sfx: 'ui',
          });
        }
        if (target.fog) {
          this.clearFog(target);
          this.consumeItem(actor, index);
          return this.push({
            key: BATTLE_LOG_FOG_CLEAR,
            actorId: actor.id,
            targetId: target.id,
            sfx: 'ui',
          });
        }
        // 02 §5.4: flash_camera only stuns ghosts (wet_shadow); bosses and non-ghosts are immune.
        if (target.boss || !target.ghost) {
          this.consumeItem(actor, index);
          return this.push({ key: 'battle.immune', actorId: actor.id, targetId: target.id, sfx: 'ui' });
        }
        if (!target.vulnerable) {
          this.consumeItem(actor, index);
          return this.push({ key: BATTLE_LOG_LAYERS, actorId: actor.id, targetId: target.id, sfx: 'ui' });
        }
        target.stunned = true;
        this.consumeItem(actor, index);
        return this.push({ key: 'battle.flash', actorId: actor.id, targetId: target.id, sfx: 'ui' });
      }

      if (item.kind === 'lockDown') {
        if (target.boss) {
          return this.push({ key: 'battle.thick_skin', actorId: actor.id, targetId: target.id, sfx: 'ui' });
        }
        if (this.damageBlocked(target)) {
          return this.push({
            key: this.blockedLogKey(target),
            actorId: actor.id,
            targetId: target.id,
            sfx: 'ui',
          });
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
    const dazed = actor.dazed;
    actor.dazed = false;
    if (this.damageBlocked(target)) {
      return this.push({
        key: this.blockedLogKey(target),
        actorId: actor.id,
        targetId: target.id,
        sfx: 'ui',
      });
    }
    const defEff = this.effectiveDef(target);
    const kit = this.kitBonus(actor, target);
    const rolled = heroAttackDamage(actor.atk, defEff, this.rng, { kitBonus: kit, dazed });
    const dealt = this.hurt(target, rolled.damage);
    const hit = this.push({
      key: 'battle.hit',
      actorId: actor.id,
      targetId: target.id,
      amount: dealt,
      sfx: 'hit',
    });
    // Keeper takes the kit damage bonus but does not open seams (FULL-DESIGN §6.2).
    if (kit > 0 && target.boss && target.pattern !== 'keeper' && target.alive) {
      const next = Math.max(target.seamsUntilRound, this.round + 1);
      if (next !== target.seamsUntilRound) {
        target.seamsUntilRound = next;
        this.log.push({ key: 'battle.seams_open', actorId: actor.id, targetId: target.id });
      }
    }
    if (!target.alive) return this.push({ key: 'battle.die', actorId: target.id, sfx: 'hit' });
    return hit;
  }

  private strike(
    actor: Combatant,
    target: Combatant,
    logKey: string,
  ): AnimEvent {
    const amount = enemyAttackDamage(actor.atk, target.def, this.rng);
    const dealt = this.hurt(target, amount);
    const hit = this.push({
      key: logKey,
      actorId: actor.id,
      targetId: target.id,
      amount: dealt,
      sfx: 'hit',
    });
    if (!target.alive) return this.push({ key: 'battle.die', actorId: target.id, sfx: 'hit' });
    return hit;
  }

  private applyEnemy(actor: Combatant): AnimEvent {
    if (actor.pattern === 'butler') return this.applyButler(actor);
    if (actor.pattern === 'damp') return this.applyDamp(actor);
    if (actor.pattern === 'keeper') return this.applyKeeper(actor);
    if (actor.pattern === 'seversky') return this.applySeversky(actor);
    const target = chooseBasicTarget(this.heroes, this.rng);
    if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
    return this.strike(actor, target, 'battle.hit');
  }

  private applyButler(actor: Combatant): AnimEvent {
    const step = butlerStep(this.bossActIndex);
    this.bossActIndex = (this.bossActIndex + 1) % BUTLER_CYCLE_LENGTH;
    if (step === 'tray') {
      const target = chooseTrayTarget(this.heroes, this.lastTrayTargetId, this.rng);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      this.lastTrayTargetId = target.id;
      return this.strike(actor, target, 'battle.butler_tray');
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

  private applyDamp(actor: Combatant): AnimEvent {
    const step = dampStep(this.bossActIndex);
    this.bossActIndex = (this.bossActIndex + 1) % DAMP_CYCLE_LENGTH;
    if (step === 'wind') {
      const target = chooseBasicTarget(this.heroes, this.rng);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, BATTLE_LOG_DAMP_WIND);
    }
    if (step === 'grip') {
      const target = chooseMaxAtkTarget(this.heroes);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, BATTLE_LOG_DAMP_GRIP);
    }
    return this.push({ key: BATTLE_LOG_DAMP_INHALE, actorId: actor.id, sfx: 'ui' });
  }

  private applyKeeper(actor: Combatant): AnimEvent {
    const step = keeperStep(this.bossActIndex);
    this.bossActIndex = (this.bossActIndex + 1) % KEEPER_CYCLE_LENGTH;
    if (step === 'chunk') {
      const target = chooseBasicTarget(this.heroes, this.rng);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, BATTLE_LOG_KEEPER_CHUNK);
    }
    if (step === 'squeeze') {
      const target = chooseMaxAtkTarget(this.heroes);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, BATTLE_LOG_KEEPER_SQUEEZE);
    }
    if (step === 'layers') return this.push({ key: BATTLE_LOG_KEEPER_LAYERS, actorId: actor.id, sfx: 'ui' });
    return this.push({ key: BATTLE_LOG_KEEPER_SETTLE, actorId: actor.id, sfx: 'ui' });
  }

  private applySeversky(actor: Combatant): AnimEvent {
    if (actor.bossPhase === SEVERSKY_PHASE_FOG || actor.fog) {
      const target = chooseBasicTarget(this.heroes, this.rng);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, 'battle.hit');
    }
    if (actor.bossPhase === SEVERSKY_PHASE_SUMMON) {
      const target = chooseBasicTarget(this.heroes, this.rng);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, 'battle.hit');
    }
    const step = severskyStep(this.bossActIndex);
    this.bossActIndex = (this.bossActIndex + 1) % SEVERSKY_CYCLE_LENGTH;
    if (step === 'brush') {
      const target = chooseBasicTarget(this.heroes, this.rng);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, BATTLE_LOG_SEVERSKY_BRUSH);
    }
    if (step === 'paint') {
      const target = chooseMaxAtkTarget(this.heroes);
      if (!target) return this.push({ key: 'battle.item_fail', actorId: actor.id, sfx: 'ui' });
      return this.strike(actor, target, BATTLE_LOG_SEVERSKY_PAINT);
    }
    return this.push({ key: BATTLE_LOG_SEVERSKY_CANVAS, actorId: actor.id, sfx: 'ui' });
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
