export type BattleOutcome = 'victory' | 'flee' | 'retreat' | 'groupWipe';

export type ItemKind = 'none' | 'heal' | 'burn' | 'flash' | 'jab' | 'suck' | 'lockDown' | 'dictaphone';

export interface BattleItem {
  id: string;
  kind: ItemKind;
  power: number;
  consume: boolean;
  /** Undefined means the item is not charge-limited. */
  charges?: number;
  lockAmount?: number;
  prayerBonus?: number;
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

export interface EngineEnemy {
  id: string;
  defId: string;
  nameKey: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  boss: boolean;
  ai: 'basic' | 'boss';
}

export interface EngineConfig {
  rngState: number;
  heroes: EngineHero[];
  enemies: EngineEnemy[];
  flags: Record<string, boolean>;
  god?: boolean;
  encounterId?: string;
  noFlee?: boolean;
  tutorial?: boolean;
}

export type Command =
  | { type: 'attack'; targetIndex: number }
  | { type: 'item'; itemId: string; targetIndex: number }
  | { type: 'pray' }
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
  ai: 'basic' | 'boss';
  stun: number;
  defBuff: number;
  items: BattleItem[];
}

export type EngineStatus =
  | { kind: 'input'; heroId: string; index: number; total: number }
  | { kind: 'anim'; anim: AnimEvent }
  | { kind: 'over'; outcome: BattleOutcome };

export interface BattleHeroResult {
  id: string;
  hp: number;
  prayer: number;
  alive: boolean;
  items: { id: string; charges?: number }[];
}

export interface BattleResult {
  outcome: BattleOutcome;
  heroes: BattleHeroResult[];
  log: BattleLogEntry[];
  rngState: number;
}
