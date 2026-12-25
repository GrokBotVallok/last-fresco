import type { Condition, MonsterSummon } from '../core/schemas';

export type BattleOutcome = 'victory' | 'fled' | 'groupWipe';

export type ItemKind = 'none' | 'heal' | 'flash' | 'lockDown' | 'dictaphone';

export type ItemSource = 'unique' | 'slot' | 'bag';

export interface ItemPassive {
  kitWeakBonus?: number;
  revealsWeakness?: boolean;
  opensSeams?: boolean;
}

export interface BattleItem {
  id: string;
  kind: ItemKind;
  power: number;
  consume: boolean;
  lockAmount?: number;
  prayerBonus?: number;
  /** Success chance in percent (`flash_camera_spare`: 50; FULL-DESIGN §7.2); unset = always succeeds. */
  chancePercent?: number;
  /** Battle effect applies only while the active group is in this room id (`dictaphone_spare`: `z4_studio`). */
  studioOnly?: string;
  targets?: 'ally' | 'enemy' | 'self' | 'none';
  /** Where the item is carried: the hero's signature slot, a normal slot or the shared story bag. */
  source: ItemSource;
  passive?: ItemPassive;
}

export interface EngineHero {
  id: string;
  nameKey: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  prayer: number;
  items: BattleItem[];
}

/** Mirrors `MonsterPatternSchema` (prototype `basic`/`butler` + full-version bosses). */
export type EnemyPattern = 'basic' | 'butler' | 'damp' | 'keeper' | 'seversky';

export interface EngineEnemy {
  id: string;
  defId: string;
  nameKey: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  boss?: boolean;
  pattern?: EnemyPattern;
  ghost?: boolean;
  kitWeak?: boolean;
  prayImmune?: boolean;
  noFlee?: boolean;
  /** Starts the battle under fog (`boss_damp`, `boss_seversky` phase 1; FULL-DESIGN §6.2). */
  fog?: boolean;
  /** Summons monsters on a phase change (`boss_seversky` phase 2; FULL-DESIGN §6.2). */
  summon?: MonsterSummon;
  /** Conditions under which the monster becomes vulnerable, combined as OR (FULL-DESIGN §6.2). */
  vulnerableAfter?: Condition[];
}

export interface EngineConfig {
  rngState: number;
  heroes: EngineHero[];
  enemies: EngineEnemy[];
  flags?: Record<string, boolean>;
  god?: boolean;
  encounterId?: string;
  noFlee?: boolean;
  tutorial?: boolean;
  /** `counters.truth_count`, used by prayer damage and stun chance. */
  truthCount?: number;
  /** Active group room; `dictaphone_spare.studioOnly` is checked against this id. */
  roomId?: string;
  /**
   * Scaled summon templates keyed by `MonsterDef.id` (`wet_shadow` for Seversky).
   * Built in `setup.ts` from content; tests may pass them directly.
   */
  summonTemplates?: Record<string, EngineEnemy>;
}

export type Command =
  | { type: 'attack'; targetIndex: number }
  | { type: 'item'; itemId: string; targetIndex: number }
  | { type: 'pray'; targetIndex?: number }
  | { type: 'flee' };

export interface BattleLogEntry {
  key: string;
  actorId: string;
  targetId?: string;
  amount?: number;
}

export interface AnimEvent extends BattleLogEntry {
  sfx: 'hit' | 'heal' | 'ui';
}

export interface LockDownStatus {
  amount: number;
  untilRound: number;
}

export interface Combatant {
  id: string;
  defId: string;
  nameKey: string;
  side: 'player' | 'enemy';
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  prayer: number;
  alive: boolean;
  boss: boolean;
  pattern: EnemyPattern;
  ghost: boolean;
  kitWeak: boolean;
  prayImmune: boolean;
  noFlee: boolean;
  /** Enemy skips its next turn, cleared when that turn arrives; does not stack. */
  stunned: boolean;
  /** Hero's next attack deals 2 less damage, then clears; does not affect prayer/items. */
  dazed: boolean;
  lockDown?: LockDownStatus;
  /** Boss butler: seams are open while `round <= seamsUntilRound`; effective DEF is 1. */
  seamsUntilRound: number;
  items: BattleItem[];
  /** Fog is active on this combatant; cleared by flash or prayer and does not return. */
  fog: boolean;
  summon?: MonsterSummon;
  vulnerableAfter?: Condition[];
  /** Cached OR of `vulnerableAfter` against battle flags; true when the list is absent. */
  vulnerable: boolean;
  /** Seversky phase 1/2/3; unused (0) for other patterns. */
  bossPhase: number;
}

export type EngineStatus =
  | { kind: 'input'; heroId: string; index: number; total: number }
  | { kind: 'anim'; anim: AnimEvent }
  | { kind: 'over'; outcome: BattleOutcome };

export interface BattleHeroItemResult {
  id: string;
  source: ItemSource;
}

export interface BattleHeroResult {
  id: string;
  hp: number;
  prayer: number;
  alive: boolean;
  items: BattleHeroItemResult[];
}

export interface BattleResult {
  outcome: BattleOutcome;
  encounterId: string;
  noFlee: boolean;
  tutorial?: boolean;
  heroes: BattleHeroResult[];
  log: BattleLogEntry[];
  rngState: number;
  /** Item ids consumed from `storyBag` during the fight. */
  consumedFromBag: string[];
}
