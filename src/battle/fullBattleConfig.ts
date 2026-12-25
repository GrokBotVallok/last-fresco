/**
 * Full-version battle constants (docs/FULL-DESIGN.md §6–§7; PLAN-NEXT §3.2).
 * Working ids/patterns from 02 §8 are affirmed for F3. Content JSON for Z4–Z8
 * lands in F4–F6; tests and the engine read these named values.
 */

import type { Condition } from '../core/schemas';
import { cassetteHeardFlag } from '../core/constants';
import { CASSETTE_01_ID, DICTAPHONE_SPARE_PRAYER_BONUS, STUDIO_ROOM_ID } from '../core/cassetteConfig';

/** `flash_camera_spare` success chance (docs/FULL-DESIGN.md §7.2; `rng.chance(0.5)`). */
export const FLASH_CAMERA_SPARE_CHANCE_PERCENT = 50;

/** Spare camera item id (docs/FULL-DESIGN.md §7.2). */
export const FLASH_CAMERA_SPARE_ITEM_ID = 'flash_camera_spare';

/** Unique camera item id (docs/FULL-DESIGN.md §7.1). */
export const FLASH_CAMERA_ITEM_ID = 'flash_camera';

/** Stationary spare recorder; prayer bonus only in the studio (docs/FULL-DESIGN.md §7.2). */
export const DICTAPHONE_SPARE_ITEM_ID = 'dictaphone_spare';

export { DICTAPHONE_SPARE_PRAYER_BONUS, STUDIO_ROOM_ID };

/** Fog does not return after it is lifted in a single fight (working rule, FULL-DESIGN §9.1). */
export const FOG_RETURNS_AFTER_CLEAR = false;

/** Percent denominator for `chancePercent` (0..100) to a 0..1 `Rng.chance` argument. */
export const CHANCE_PERCENT_DIVISOR = 100;

// --- Ordinary full-version enemies (docs/FULL-DESIGN.md §6.1; group size 3) ---

export const WALL_CRAWLER_ID = 'wall_crawler';
export const WALL_CRAWLER_HP = 24;
export const WALL_CRAWLER_ATK = 8;
export const WALL_CRAWLER_DEF = 3;
export const WALL_CRAWLER_SPD = 3;

export const GARDEN_SCARECROW_ID = 'garden_scarecrow';
export const GARDEN_SCARECROW_HP = 20;
export const GARDEN_SCARECROW_ATK = 8;
export const GARDEN_SCARECROW_DEF = 2;
export const GARDEN_SCARECROW_SPD = 4;
/** Mandatory scarecrow fight: 1 / 2 / 3 bodies for groups of 1 / 2 / 3 (FULL-DESIGN §6.1, §6.4). */
export const GARDEN_SCARECROW_COUNT_MIN = 1;
export const GARDEN_SCARECROW_COUNT_MAX = 3;

export const KNIGHT_MANNEQUIN_ID = 'knight_mannequin';
export const KNIGHT_MANNEQUIN_HP = 36;
export const KNIGHT_MANNEQUIN_ATK = 11;
export const KNIGHT_MANNEQUIN_DEF = 8;
export const KNIGHT_MANNEQUIN_SPD = 2;
/** `lockpicks` −4 DEF; 8 − 4 = 4, matching «до 4» (FULL-DESIGN §6.1). */
export const KNIGHT_MANNEQUIN_LOCKPICKS_DEF = 4;

// --- Bosses (docs/FULL-DESIGN.md §6.2; group size 3) ---

export const BOSS_DAMP_ID = 'boss_damp';
export const BOSS_DAMP_HP = 110;
export const BOSS_DAMP_ATK = 9;
export const BOSS_DAMP_DEF = 5;
export const BOSS_DAMP_SPD = 4;
export const DAMP_CYCLE_LENGTH = 3;

export const BOSS_KEEPER_ID = 'boss_keeper';
export const BOSS_KEEPER_HP = 150;
export const BOSS_KEEPER_ATK = 12;
export const BOSS_KEEPER_DEF = 5;
export const BOSS_KEEPER_SPD = 4;
export const KEEPER_CYCLE_LENGTH = 4;

export const BOSS_SEVERSKY_ID = 'boss_seversky';
export const BOSS_SEVERSKY_HP = 200;
export const BOSS_SEVERSKY_ATK = 14;
export const BOSS_SEVERSKY_DEF = 4;
export const BOSS_SEVERSKY_SPD = 5;
export const SEVERSKY_CYCLE_LENGTH = 3;

/** Phase 1 fog, phase 2 summon, phase 3 open cycle (FULL-DESIGN §6.2). */
export const SEVERSKY_PHASE_FOG = 1;
export const SEVERSKY_PHASE_SUMMON = 2;
export const SEVERSKY_PHASE_OPEN = 3;

/**
 * Phase 2 ends when every summoned shadow is dead or after this many rounds
 * (working rule, FULL-DESIGN §6.2). Killed shadows are not replaced.
 */
export const SEVERSKY_PHASE2_MAX_ROUNDS = 3;

/** Summoned shade id; already present in prototype `monsters.json`. */
export const SEVERSKY_SUMMON_MONSTER_ID = 'wet_shadow';

/** `k = max(0, aliveCount − 1)` (PLAN-NEXT §3.2; FULL-DESIGN §6.2). */
export const SUMMON_ALIVE_OFFSET = 1;
export const SUMMON_COUNT_MIN = 0;

/** Last fresco; reading it is one vulnerability branch (FULL-DESIGN §3.1, §6.2). */
export const FRESCO_07_ID = 'fresco_07';
export const READ_FRESCO_07_FLAG = 'read_fresco_07';

/** Heard flag for the truth cassette (FULL-DESIGN §3.3). */
export const CASSETTE_01_HEARD_FLAG = cassetteHeardFlag(CASSETTE_01_ID);

/**
 * Canonical OR-rule for `boss_seversky.vulnerableAfter`
 * (`fresco_07` read OR `cassette_01_heard`; FULL-DESIGN §6.2).
 */
export const SEVERSKY_VULNERABLE_AFTER: readonly Condition[] = [
  { flag: READ_FRESCO_07_FLAG },
  { cassetteHeard: CASSETTE_01_ID },
];

/** Prototype shade stats used when a summon template is built without content (FULL-DESIGN / monsters.json). */
export const WET_SHADOW_HP = 12;
export const WET_SHADOW_ATK = 5;
export const WET_SHADOW_DEF = 1;
export const WET_SHADOW_SPD = 4;

/** Kit bonuses already used by the prototype engine (FULL-DESIGN §7.1). */
export const RESTORER_KIT_BONUS = 4;
export const RESTORER_KIT_SPARE_BONUS = 2;
export const RESTORER_KIT_ITEM_ID = 'restorer_kit';
export const RESTORER_KIT_SPARE_ITEM_ID = 'restorer_kit_spare';

/** Log keys for full-version battle events (i18n `battle.*`). */
export const BATTLE_LOG_FOG_BLOCK = 'battle.fog_block';
export const BATTLE_LOG_FOG_CLEAR = 'battle.fog_clear';
export const BATTLE_LOG_FOG_CLEAR_PRAY = 'battle.fog_clear_pray';
export const BATTLE_LOG_FLASH_MISS = 'battle.flash_miss';
export const BATTLE_LOG_LAYERS = 'battle.layers';
export const BATTLE_LOG_DICTAPHONE_STUDIO = 'battle.dictaphone_studio';
export const BATTLE_LOG_SUMMON = 'battle.summon';
export const BATTLE_LOG_PHASE = 'battle.phase';
export const BATTLE_LOG_DAMP_WIND = 'battle.damp_wind';
export const BATTLE_LOG_DAMP_GRIP = 'battle.damp_grip';
export const BATTLE_LOG_DAMP_INHALE = 'battle.damp_inhale';
export const BATTLE_LOG_KEEPER_CHUNK = 'battle.keeper_chunk';
export const BATTLE_LOG_KEEPER_SQUEEZE = 'battle.keeper_squeeze';
export const BATTLE_LOG_KEEPER_LAYERS = 'battle.keeper_layers';
export const BATTLE_LOG_KEEPER_SETTLE = 'battle.keeper_settle';
export const BATTLE_LOG_SEVERSKY_BRUSH = 'battle.seversky_brush';
export const BATTLE_LOG_SEVERSKY_PAINT = 'battle.seversky_paint';
export const BATTLE_LOG_SEVERSKY_CANVAS = 'battle.seversky_canvas';

/** Scarecrow count equals living group size, clamped to 1..3 (FULL-DESIGN §6.1). */
export function scarecrowCountForGroup(groupSize: number): number {
  const n = Math.trunc(groupSize);
  if (n <= GARDEN_SCARECROW_COUNT_MIN) return GARDEN_SCARECROW_COUNT_MIN;
  if (n >= GARDEN_SCARECROW_COUNT_MAX) return GARDEN_SCARECROW_COUNT_MAX;
  return n;
}

/** `max(0, aliveCount − 1)` summoned `wet_shadow`s (FULL-DESIGN §6.2). */
export function summonCountAliveMinusOne(aliveCount: number): number {
  return Math.max(SUMMON_COUNT_MIN, Math.trunc(aliveCount) - SUMMON_ALIVE_OFFSET);
}
