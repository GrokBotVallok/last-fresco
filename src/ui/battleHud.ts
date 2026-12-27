import type { BattleEngine } from '../battle/BattleEngine';
import type { Combatant } from '../battle/types';
import {
  DICTAPHONE_SPARE_ITEM_ID,
  FLASH_CAMERA_SPARE_CHANCE_PERCENT,
  FLASH_CAMERA_SPARE_ITEM_ID,
  STUDIO_ROOM_ID,
} from '../battle/fullBattleConfig';

/** Matches BattleEngine: phase 0 means the combatant is not a phased boss. */
const NO_BOSS_PHASE = 0;

export interface BattleHudEnemyView {
  id: string;
  defId: string;
  nameKey: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  boss: boolean;
  summoned: boolean;
  fog: boolean;
}

export interface BattleHudModel {
  fogActive: boolean;
  fogLabelKey: string | null;
  phase: number | null;
  phaseLabelKey: string | null;
  layersBlocked: boolean;
  layersLabelKey: string | null;
  enemies: BattleHudEnemyView[];
  flashSpareChancePercent: number | null;
  flashSpareHintKey: string | null;
  dictaphoneStudioHintKey: string | null;
}

export interface BattleHudContext {
  roomId?: string;
  actorId?: string;
}

function bossOf(enemies: Combatant[]): Combatant | undefined {
  return enemies.find((entry) => entry.boss);
}

/**
 * Read-only battle HUD snapshot for BattleScene. Does not change combat rules.
 * Fog, phase and "layers" use text keys so the state is not colour-only.
 */
export function battleHudModel(engine: BattleEngine, ctx: BattleHudContext = {}): BattleHudModel {
  const enemies = engine.enemyList();
  const boss = bossOf(enemies);
  const fogActive = enemies.some((entry) => entry.alive && entry.fog);
  const phase = boss && boss.bossPhase !== NO_BOSS_PHASE ? boss.bossPhase : null;
  const layersBlocked = Boolean(boss?.alive && boss.vulnerableAfter && boss.vulnerableAfter.length > 0 && !boss.vulnerable);
  const actor = ctx.actorId ? engine.combatant(ctx.actorId) : null;
  const spareFlash = actor?.items.find((item) => item.id === FLASH_CAMERA_SPARE_ITEM_ID);
  const roomId = ctx.roomId ?? '';
  const studioBonus =
    roomId === STUDIO_ROOM_ID &&
    (actor?.items.some((item) => item.id === DICTAPHONE_SPARE_ITEM_ID) === true || roomId === STUDIO_ROOM_ID);
  return {
    fogActive,
    fogLabelKey: fogActive ? 'battle.status.fog' : null,
    phase,
    phaseLabelKey: phase !== null ? 'battle.status.phase' : null,
    layersBlocked,
    layersLabelKey: layersBlocked ? 'battle.layers' : null,
    enemies: enemies.map((entry) => ({
      id: entry.id,
      defId: entry.defId,
      nameKey: entry.nameKey,
      hp: entry.hp,
      maxHp: entry.maxHp,
      alive: entry.alive,
      boss: entry.boss,
      summoned: engine.isSummoned(entry.id),
      fog: entry.fog,
    })),
    flashSpareChancePercent: spareFlash ? (spareFlash.chancePercent ?? FLASH_CAMERA_SPARE_CHANCE_PERCENT) : null,
    flashSpareHintKey: spareFlash ? 'battle.flash_spare_chance' : null,
    dictaphoneStudioHintKey: studioBonus ? 'battle.dictaphone_spare_studio' : null,
  };
}
