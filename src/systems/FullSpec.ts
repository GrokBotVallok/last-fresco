/**
 * Canonical specification of the full version (docs/FULL-DESIGN.md — F0;
 * docs/PLAN-NEXT.md §3.3, §6 F8).
 *
 * Single source of truth for `validateFull` (`mode: 'full'`) and full-mode
 * tests: 22 rooms (9 Z1–Z3 + 13 Z4–Z8), 17 documents (11 truth), 2 cassettes,
 * 21 items, 6 enemies + 4 bosses, encounter tables, 4 QTE, endings
 * `ending_0..ending_5`, goal flags, the 22-room plan and the full asset list.
 * Prototype canon stays untouched in `PrototypeSpec.ts`.
 */

import {
  DICTAPHONE_ITEM_ID,
  DICTAPHONE_SPARE_ITEM_ID,
  DICTAPHONE_SPARE_PRAYER_BONUS,
  STUDIO_ROOM_ID,
  CASSETTE_01_ID,
  CASSETTE_02_ID,
  CASSETTE_IDS as CANONICAL_CASSETTE_IDS,
} from '../core/cassetteConfig';
import {
  BOSS_SEVERSKY_DEAD_FLAG,
  BOSS_SEVERSKY_ID,
  FINAL_CHOICE_VALUES,
  TRUTH_COUNT_COUNTER,
  TRUTH_COUNT_THRESHOLD,
} from '../core/finalConfig';
import {
  QTE_BEAM_FAIL_DAMAGE,
  QTE_BEAM_ID,
  QTE_BEAM_WINDOW_MS,
  QTE_CONFIRM_KEYS,
  QTE_GLASS_FAIL_DAMAGE,
  QTE_GLASS_ID,
  QTE_GLASS_WINDOW_MS,
} from '../core/qteConfig';
import {
  REPAINT_LAYER_ID,
  REPAINT_ROOM_ID,
  REPAINT_STATE_REVEALED,
  REPAINT_STATE_SHIFTED,
} from '../core/repaintConfig';
import { RHYTHM_PUMP_SOLVED_FLAG } from '../core/rhythmConfig';
import { COLLAPSE_ROOM_IDS } from '../core/timersConfig';
import {
  CASSETTE_01_HEARD_FLAG,
  FLASH_CAMERA_ITEM_ID,
  FLASH_CAMERA_SPARE_CHANCE_PERCENT,
  FLASH_CAMERA_SPARE_ITEM_ID,
  FRESCO_07_ID,
  READ_FRESCO_07_FLAG,
  SEVERSKY_SUMMON_MONSTER_ID,
  SEVERSKY_VULNERABLE_AFTER,
} from '../battle/fullBattleConfig';
import type { Condition } from '../core/schemas';
import {
  CANONICAL_ENDING_RULES,
  ENDING_1_ID,
  ENDING_2_ID,
  ENDING_3_ID,
  ENDING_4_ID,
  ENDING_5_ID,
  GAME_OVER_ENDING_ID,
} from './EndingSystem';
import * as Prototype from './PrototypeSpec';

// --- Rooms (docs/FULL-DESIGN.md §2.1–2.2; doc3 §5.0) ---

/** 22 registry rooms: 9 Z1–Z3 preserved + 13 Z4–Z8 (`coal_chute` is an event, not a room). */
export const FULL_ROOMS = [
  'z1_porch',
  'z1_vestibule',
  'z1_cloakroom',
  'z2_corridor',
  'z2_kitchen',
  'z2_pantry',
  'z3_parlor',
  'z3_dining',
  'z3_east_hall',
  'z4_corridor',
  'z4_darkroom',
  'z4_studio',
  'z5_greenhouse',
  'z5_pumproom',
  'z5_gazebo',
  'z6_stairs',
  'z6_workshop',
  'z6_top',
  'z7_entry',
  'z7_vault',
  'z8_gallery',
  'z8_hall',
] as const;
export type FullRoomId = (typeof FULL_ROOMS)[number];

export type FullZone = 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5' | 'Z6' | 'Z7' | 'Z8';

/** Zone of every registry room (docs/FULL-DESIGN.md §2.1). */
export const FULL_ROOM_ZONES: Readonly<Record<FullRoomId, FullZone>> = {
  z1_porch: 'Z1',
  z1_vestibule: 'Z1',
  z1_cloakroom: 'Z1',
  z2_corridor: 'Z2',
  z2_kitchen: 'Z2',
  z2_pantry: 'Z2',
  z3_parlor: 'Z3',
  z3_dining: 'Z3',
  z3_east_hall: 'Z3',
  z4_corridor: 'Z4',
  z4_darkroom: 'Z4',
  z4_studio: 'Z4',
  z5_greenhouse: 'Z5',
  z5_pumproom: 'Z5',
  z5_gazebo: 'Z5',
  z6_stairs: 'Z6',
  z6_workshop: 'Z6',
  z6_top: 'Z6',
  z7_entry: 'Z7',
  z7_vault: 'Z7',
  z8_gallery: 'Z8',
  z8_hall: 'Z8',
};

/** Plan room ids of the full version: 22 rooms, no fog (docs/FULL-DESIGN.md §2.3). */
export const FULL_PLAN_ROOM_IDS = FULL_ROOMS;

/** Seven save points `save_z1..save_z8` (no Z2 save point; docs/FULL-DESIGN.md §1, §2.2). */
export const FULL_SAVE_ROOMS = [
  'z1_vestibule',
  'z3_parlor',
  'z4_studio',
  'z5_pumproom',
  'z6_workshop',
  'z7_entry',
  'z8_gallery',
] as const;

// --- Documents (docs/FULL-DESIGN.md §3.1) ---

/** 11 truth records (`truth: 1`): 6 frescoes + 4 notes + `cassette_01`. */
export const TRUTH_DOCS = [
  'fresco_01',
  'fresco_02',
  'fresco_03',
  'fresco_04',
  'fresco_05',
  FRESCO_07_ID,
  'note_02',
  'note_04',
  'note_07',
  'note_08',
  CASSETTE_01_ID,
] as const;

/** 6 documents without truth. */
export const NON_TRUTH_DOCS = [
  'note_01',
  'note_03',
  'note_05',
  'note_06',
  'fresco_06',
  CASSETTE_02_ID,
] as const;

/** All 17 documents of the full version. */
export const DOC_IDS: readonly string[] = [...TRUTH_DOCS, ...NON_TRUTH_DOCS].sort();

/** Document kind per id (docs/FULL-DESIGN.md §3.1): 7 frescoes, 8 notes, 2 cassettes. */
export const DOC_KINDS: Readonly<Record<string, 'note' | 'fresco' | 'cassette'>> = {
  note_01: 'note',
  note_02: 'note',
  note_03: 'note',
  note_04: 'note',
  note_05: 'note',
  note_06: 'note',
  note_07: 'note',
  note_08: 'note',
  fresco_01: 'fresco',
  fresco_02: 'fresco',
  fresco_03: 'fresco',
  fresco_04: 'fresco',
  fresco_05: 'fresco',
  fresco_06: 'fresco',
  fresco_07: 'fresco',
  cassette_01: 'cassette',
  cassette_02: 'cassette',
};

/** Two cassettes, no third (docs/FULL-DESIGN.md §3.3). */
export const CASSETTE_IDS: readonly string[] = [...CANONICAL_CASSETTE_IDS];

/** Maximum reachable `truth_count` (11 truth documents; threshold is 5). */
export const MAX_TRUTH_COUNT = TRUTH_DOCS.length;
export const TRUTH_THRESHOLD = TRUTH_COUNT_THRESHOLD;
export const TRUTH_COUNTER = TRUTH_COUNT_COUNTER;

// --- Items (docs/FULL-DESIGN.md §7) ---

/** 21 items: 12 prototype items + 9 full-version items (F0 §7.1–7.2). */
export const FULL_ITEMS = [
  ...Prototype.PROTOTYPE_ITEMS,
  FLASH_CAMERA_SPARE_ITEM_ID,
  'crowbar',
  DICTAPHONE_SPARE_ITEM_ID,
  'key_tower',
  CASSETTE_01_ID,
  CASSETTE_02_ID,
  'lens_tower',
  'key_hall_1',
  'key_hall_2',
] as const;

export type FullItemCategory = 'unique' | 'spare' | 'story' | 'normal';

/** Item categories (docs/FULL-DESIGN.md §7.1–7.2): `crowbar` is story, keys are story. */
export const FULL_ITEM_CATEGORIES: Readonly<Record<string, FullItemCategory>> = {
  ...Prototype.ITEM_CATEGORIES,
  flash_camera_spare: 'spare',
  crowbar: 'story',
  dictaphone_spare: 'spare',
  key_tower: 'story',
  cassette_01: 'story',
  cassette_02: 'story',
  lens_tower: 'story',
  key_hall_1: 'story',
  key_hall_2: 'story',
};

/** Story keys consumed on use (`consumeOnUse: true`; docs/FULL-DESIGN.md §7.2). */
export const CONSUMABLE_KEY_ITEMS = ['key_parlor', 'key_tower', 'key_hall_1', 'key_hall_2'] as const;

/** Items that never open Z5/Z7 doors by lockpicking (docs/FULL-DESIGN.md §8, §8.1). */
export const LOCKPICKS_ITEMS = ['lockpicks', 'lockpicks_spare'] as const;

/** Canonical `flash` spare chance (`flash_camera_spare`, 50%). */
export const FLASH_SPARE_CHANCE_PERCENT = FLASH_CAMERA_SPARE_CHANCE_PERCENT;
export const FLASH_CAMERA_ID = FLASH_CAMERA_ITEM_ID;
export const FLASH_CAMERA_SPARE_ID = FLASH_CAMERA_SPARE_ITEM_ID;
export const DICTAPHONE_SPARE_PRAYER = DICTAPHONE_SPARE_PRAYER_BONUS;
export const STUDIO_ROOM = STUDIO_ROOM_ID;
export const DICTAPHONE_ID = DICTAPHONE_ITEM_ID;
export const DICTAPHONE_SPARE_ID = DICTAPHONE_SPARE_ITEM_ID;

/** Story items with a dedicated lock (docs/FULL-DESIGN.md §7.2, §8.1). */
export const KEY_TOWER_ITEM = 'key_tower';
export const KEY_HALL_1_ITEM = 'key_hall_1';
export const KEY_HALL_2_ITEM = 'key_hall_2';
export const LENS_TOWER_ITEM = 'lens_tower';

// --- Enemies and bosses (docs/FULL-DESIGN.md §6.1–6.2) ---

export const WET_SHADOW_MONSTER = 'wet_shadow';
export const GARDEN_SCARECROW_MONSTER = 'garden_scarecrow';

/** Six ordinary enemies (3 prototype + 3 full-version). */
export const FULL_MONSTERS = [
  'wet_shadow',
  'mold_rat',
  'rag_doll',
  'wall_crawler',
  'garden_scarecrow',
  'knight_mannequin',
] as const;

/** Four bosses. */
/** Boss ids (canon; `boss_seversky` reuses `core/finalConfig`). */
export const BOSS_BUTLER_ID = 'boss_butler';
export const BOSS_DAMP_ID = 'boss_damp';
export const BOSS_KEEPER_ID = 'boss_keeper';
export const SEVERSKY_ID = BOSS_SEVERSKY_ID;

/** Four bosses. */
export const FULL_BOSSES = [BOSS_BUTLER_ID, BOSS_DAMP_ID, BOSS_KEEPER_ID, SEVERSKY_ID] as const;

/** All 10 monsters of the full version. */
export const FULL_MONSTER_IDS = [...FULL_MONSTERS, ...FULL_BOSSES] as const;

/** Boss AI pattern per boss id (docs/FULL-DESIGN.md §6.2). */
export const BOSS_PATTERNS: Readonly<Record<string, string>> = {
  boss_butler: 'butler',
  boss_damp: 'damp',
  boss_keeper: 'keeper',
  boss_seversky: 'seversky',
};

/** Reward granted together with `boss_<id>_dead` (docs/FULL-DESIGN.md §6.2, §8.1). */
export const BOSS_REWARDS: Readonly<Record<string, string>> = {
  boss_butler: 'galoshes',
  boss_damp: 'key_tower',
  boss_keeper: 'key_hall_1',
};

/** Boss death flag template `boss_<id>_dead` (docs/FULL-DESIGN.md §8.1). */
export function bossDeadFlag(monsterId: string): string {
  return `${monsterId}_dead`;
}

/** HP/ATK/DEF/SPD at group size 3 (docs/FULL-DESIGN.md §6.1–6.2). */
export const FULL_MONSTER_STATS: Readonly<
  Record<string, { hp: number; atk: number; def: number; spd: number }>
> = {
  wall_crawler: { hp: 24, atk: 8, def: 3, spd: 3 },
  garden_scarecrow: { hp: 20, atk: 8, def: 2, spd: 4 },
  knight_mannequin: { hp: 36, atk: 11, def: 8, spd: 2 },
  boss_butler: { hp: 100, atk: 9, def: 4, spd: 4 },
  boss_damp: { hp: 110, atk: 9, def: 5, spd: 4 },
  boss_keeper: { hp: 150, atk: 12, def: 5, spd: 4 },
  boss_seversky: { hp: 200, atk: 14, def: 4, spd: 5 },
};

/** Required traits per monster (docs/FULL-DESIGN.md §6.1–6.2). */
export const FULL_MONSTER_TRAITS: Readonly<
  Record<string, { kitWeak?: boolean; prayImmune?: boolean; noFlee?: boolean; fog?: boolean }>
> = {
  wall_crawler: { kitWeak: true, prayImmune: true },
  garden_scarecrow: { noFlee: true, prayImmune: true },
  knight_mannequin: { prayImmune: true },
  boss_butler: { kitWeak: true, prayImmune: true, noFlee: true },
  boss_damp: { fog: true, noFlee: true },
  boss_keeper: { kitWeak: true, noFlee: true },
  boss_seversky: { fog: true, noFlee: true },
};

/** Summoned shade of `boss_seversky` phase 2 (docs/FULL-DESIGN.md §6.2). */
export const SEVERSKY_SUMMON_ID = SEVERSKY_SUMMON_MONSTER_ID;
/** OR-rule of `boss_seversky`: `fresco_07` read OR `cassette_01_heard` (docs/FULL-DESIGN.md §6.2, §8). */
export const VULNERABLE_AFTER = SEVERSKY_VULNERABLE_AFTER;
export const FRESCO_07 = FRESCO_07_ID;
export const READ_FRESCO_07 = READ_FRESCO_07_FLAG;
export const CASSETTE_01_HEARD = CASSETTE_01_HEARD_FLAG;

/**
 * Both alternative vulnerability branches of `boss_seversky` that the full BFS
 * must prove reachable (`fresco_07` read OR `cassette_01_heard`; docs/FULL-DESIGN.md §6.2, §8).
 */
export const SEVERSKY_VULNERABILITY_BRANCHES: readonly { label: string; condition: Condition }[] = [
  { label: READ_FRESCO_07_FLAG, condition: { flag: READ_FRESCO_07_FLAG } },
  { label: CASSETTE_01_HEARD_FLAG, condition: { cassetteHeard: CASSETTE_01_ID } },
];

// --- Encounters (docs/FULL-DESIGN.md §6.4; content F4–F6) ---

/** All encounter tables of the full version: 7 prototype + 11 Z4–Z8 tables. */
export const FULL_ENCOUNTERS = [
  'enc_tutorial_shadow',
  'enc_butler',
  'enc_z1_cloakroom',
  'enc_z2_shadow',
  'enc_z2_rats',
  'enc_z3_doll',
  'enc_z3_pair',
  'enc_z4_crawler',
  'enc_z4_doll',
  'enc_z5_scarecrow',
  'enc_boss_damp',
  'enc_z6_crawler',
  'enc_z6_doll',
  'enc_z7_shadow',
  'enc_z7_knight',
  'enc_coal_chute',
  'enc_boss_keeper',
  'enc_boss_seversky',
] as const;

/** Boss encounters: one boss body, `kind: 'boss'`, `noFlee: true`. */
export const BOSS_ENCOUNTERS: Readonly<Record<string, string>> = {
  enc_butler: 'boss_butler',
  enc_boss_damp: 'boss_damp',
  enc_boss_keeper: 'boss_keeper',
  enc_boss_seversky: 'boss_seversky',
};

/** Mandatory `noFlee` fights (docs/FULL-DESIGN.md §6.4): Z3, Z5 scarecrows, Z7 coal chute, 3 bosses. */
export const MANDATORY_ENCOUNTERS = [
  'enc_butler',
  'enc_z5_scarecrow',
  'enc_coal_chute',
  'enc_boss_damp',
  'enc_boss_keeper',
  'enc_boss_seversky',
] as const;

export const TUTORIAL_ENCOUNTER_ID = 'enc_tutorial_shadow';
export const SCARECROW_ENCOUNTER_ID = 'enc_z5_scarecrow';
export const COAL_CHUTE_ENCOUNTER_ID = 'enc_coal_chute';
export const SEVERSKY_ENCOUNTER_ID = 'enc_boss_seversky';

// --- QTE (docs/FULL-DESIGN.md §6.3; PLAN-NEXT §3.2–3.3) ---

export interface FullQteExpectation {
  keys: readonly string[];
  windowMs: number;
  failDamage: number;
}

/** Four QTE of the full version: prototype pair + `qte_glass` 1500/12, `qte_beam` 1200/14. */
export const FULL_QTE: Readonly<Record<string, FullQteExpectation>> = {
  ...Prototype.QTE_EXPECTED,
  [QTE_GLASS_ID]: { keys: QTE_CONFIRM_KEYS, windowMs: QTE_GLASS_WINDOW_MS, failDamage: QTE_GLASS_FAIL_DAMAGE },
  [QTE_BEAM_ID]: { keys: QTE_CONFIRM_KEYS, windowMs: QTE_BEAM_WINDOW_MS, failDamage: QTE_BEAM_FAIL_DAMAGE },
};

/** Z5 greenhouse glass roof / Z6 tower beam QTE zones (docs/FULL-DESIGN.md §6.3, §9.4). */
export const QTE_GLASS_ROOM = 'z5_greenhouse';
export const QTE_BEAM_ROOM = 'z6_top';

// --- Endings and final choice (docs/FULL-DESIGN.md §4) ---

/** Six ending ids: `ending_0`..`ending_5`; `ending_3` stays one id with three text variants. */
export const ENDING_IDS = [
  GAME_OVER_ENDING_ID,
  ENDING_1_ID,
  ENDING_2_ID,
  ENDING_3_ID,
  ENDING_4_ID,
  ENDING_5_ID,
] as const;

/** Canonical `endings.json` order and conditions (docs/FULL-DESIGN.md §4.3). */
export const ENDING_RULES = CANONICAL_ENDING_RULES;
export const ENDING_3 = ENDING_3_ID;

/** Allowed `finalChoice` values (`finish` | `leave`; docs/FULL-DESIGN.md §4.1). */
export const FINAL_CHOICES = FINAL_CHOICE_VALUES;

/** Flag set when the final boss dies; the final choice is gated by it (docs/FULL-DESIGN.md §4.1). */
export const SEVERSKY_DEAD_FLAG = BOSS_SEVERSKY_DEAD_FLAG;

// --- Mechanics of the full version (docs/FULL-DESIGN.md §5) ---

/** Z6 `repaint_tower` contract (`shifted` on entry, `revealed` by flash). */
export const REPAINT = {
  layer: REPAINT_LAYER_ID,
  room: REPAINT_ROOM_ID,
  shifted: REPAINT_STATE_SHIFTED,
  revealed: REPAINT_STATE_REVEALED,
} as const;

/** Z5 pump rhythm: manual solving is always available; the recorder is optional. */
export const RHYTHM = {
  room: 'z5_pumproom',
  solvedFlag: RHYTHM_PUMP_SOLVED_FLAG,
  optionalPlayers: [DICTAPHONE_ITEM_ID, DICTAPHONE_SPARE_ITEM_ID] as const,
} as const;

/** Z8 projector: `lens_tower` + `cassette_01` from the story bag open the `note_08` niche. */
export const PROJECTOR = {
  room: 'z8_gallery',
  items: ['lens_tower', CASSETTE_01_ID] as const,
  document: 'note_08',
} as const;

/** Z8 ceiling collapse rooms (always-open retreat; docs/FULL-DESIGN.md §5.4, §8). */
export const COLLAPSE_ROOMS = COLLAPSE_ROOM_IDS;

/** Z7 coal chute: subzone/event (not a room) that always returns to `z7_entry`. */
export const COAL_CHUTE = {
  encounter: COAL_CHUTE_ENCOUNTER_ID,
  room: 'z7_entry',
  entryRoom: 'z2_kitchen',
} as const;

/** Door flags of the full version (docs/FULL-DESIGN.md §8.1 templates `*_open`). */
export const LOCK_FLAGS = {
  garden: 'lock_garden_open',
  cellar: 'lock_cellar_open',
  tower: 'lock_tower_open',
  hall: 'lock_hall_open',
} as const;

/** Alternative Z5 path: `crowbar` needs two living heroes; glass is solo-safe. */
export const CROWBAR_ITEM = 'crowbar';

/** Exit flag contract of the full version (docs/FULL-DESIGN.md §8.1). */
export const FULL_LOCKED_EXITS = [
  { room: 'z4_corridor', to: 'z5_greenhouse', flag: LOCK_FLAGS.garden, label: 'z5 door' },
  { room: 'z5_greenhouse', to: 'z4_corridor', flag: LOCK_FLAGS.garden, label: 'z5 door' },
  { room: 'z5_gazebo', to: 'z6_stairs', flag: LOCK_FLAGS.tower, label: 'z6 door' },
  { room: 'z6_stairs', to: 'z5_gazebo', flag: LOCK_FLAGS.tower, label: 'z6 door' },
  { room: 'z7_vault', to: 'z8_gallery', flag: bossDeadFlag(BOSS_KEEPER_ID), label: 'z8 secret stairs' },
  { room: 'z8_gallery', to: 'z8_hall', flag: LOCK_FLAGS.hall, label: 'z8 hall door' },
] as const;

/** Retreats that never close: ceiling collapses and the coal chute always let you return (§8). */
export const FULL_OPEN_RETREATS = [
  { room: COAL_CHUTE.room, to: COAL_CHUTE.entryRoom, label: 'coal chute retreat' },
  { room: 'z8_gallery', to: 'z7_vault', label: 'z8 retreat' },
  { room: 'z8_hall', to: 'z8_gallery', label: 'z8 collapse retreat' },
] as const;

// --- Full-version goals (PLAN-NEXT §3.3; docs/FULL-DESIGN.md §8) ---

/** Milestone flags every full-version playthrough must be able to reach. */
export const GOAL_FLAGS = [
  'front_door_sealed',
  'intro_vestibule_seen',
  'z1_corridor_open',
  'read_note_01',
  'tutorial_shadow_done',
  'z2_plaster_trap_done',
  'z2_wall_found',
  'z2_pantry_to_corridor_open',
  'lock_parlor_open',
  'boss_butler_dead',
  'lock_east_open',
  'z3_service_window_used',
  'cassette_01_heard',
  'lock_garden_open',
  'z5_glass_qte_done',
  'z5_scarecrow_done',
  'z5_pump_solved',
  'boss_damp_dead',
  'lock_tower_open',
  'z6_stairs_restored',
  'z6_beam_qte_done',
  'z6_top_seen',
  'boss_keeper_dead',
  'lock_cellar_open',
  'coal_chute_open',
  'lock_hall_open',
  'z8_niche_open',
  'read_fresco_07',
  'boss_seversky_dead',
  'final_choice_ready',
] as const;

// --- Assets (docs/FULL-DESIGN.md §10.2; PLAN-NEXT §4) ---

/** Art/audio added by Z4–Z8 on top of the shared prototype baseline. */
export const FULL_EXTRA_ASSETS = [
  'art/sprites/wall_crawler.webp',
  'art/sprites/garden_scarecrow.webp',
  'art/sprites/knight_mannequin.webp',
  'art/sprites/boss_damp.webp',
  'art/sprites/boss_keeper.webp',
  'art/sprites/boss_seversky.webp',
  'art/notes/note_04.webp',
  'art/notes/note_05.webp',
  'art/notes/note_06.webp',
  'art/notes/note_07.webp',
  'art/notes/note_08.webp',
  'art/notes/cassette_01.webp',
  'art/notes/cassette_02.webp',
  'art/frescoes/fresco_03.webp',
  'art/frescoes/fresco_04.webp',
  'art/frescoes/fresco_04_revealed.webp',
  'art/frescoes/fresco_05.webp',
  'art/frescoes/fresco_06.webp',
  'art/frescoes/fresco_07.webp',
  'art/frescoes/fresco_07_revealed.webp',
  'audio/amb_z4.wav',
  'audio/amb_z5.wav',
  'audio/amb_z6.wav',
  'audio/amb_z7.wav',
  'audio/amb_z8.wav',
  'audio/sfx_glass.wav',
  'audio/sfx_beam.wav',
  'audio/sfx_fog.wav',
  'audio/sfx_summon.wav',
  'audio/sfx_cassette.wav',
] as const;

/** Full-version asset list: shared prototype baseline + Z4–Z8 art/audio. */
export const ASSETS: readonly string[] = [...Prototype.ASSETS, ...FULL_EXTRA_ASSETS];

/** Flag set when a hero dies (`hero_<id>_dead`; PartySystem, docs/FULL-DESIGN.md §8.1). */
export function heroDeadFlag(heroId: string): string {
  return `hero_${heroId}_dead`;
}

/** Prototype hero/group/start canon preserved by the full version (`01` §0). */
export const HERO_IDS = Prototype.HERO_IDS;
export const START_GROUPS = Prototype.START_GROUPS;
export const START_ROOM = Prototype.START_ROOM;
export const PLAN_FILE = Prototype.PLAN_FILE;
