/**
 * Canonical specification of the Z1-Z3 prototype.
 *
 * Single source of truth for the content validator (`mode: 'prototype'`), the
 * prototype BFS validator, BootScene/audio and `ui/tutorial.ts` (W6).
 * Lists mirror PLAN.md §3-§4.
 */

import { BLOOD_DECAL_TEXTURE_KEYS, bloodDecalAssetUrl, corpseAssetUrl } from '../core/deathConfig';

export const PROTOTYPE_MODE = 'prototype' as const;
export const FULL_MODE = 'full' as const;
export type ContentMode = typeof PROTOTYPE_MODE | typeof FULL_MODE;

export const HERO_IDS = ['gleb', 'lera', 'timur', 'sonya', 'mark'] as const;
export type PrototypeHeroId = (typeof HERO_IDS)[number];

export const HERO_UNIQUE_ITEMS: Readonly<Record<PrototypeHeroId, string>> = {
  gleb: 'thermal_lamp',
  lera: 'flash_camera',
  timur: 'restorer_kit',
  sonya: 'lockpicks',
  mark: 'dictaphone',
};

/** Canonical group composition and spawns of `z1_porch`. */
export const START_GROUPS: ReadonlyArray<{
  id: string;
  members: readonly string[];
  spawn: string;
}> = [
  { id: 'group_a', members: ['gleb', 'lera', 'sonya'], spawn: 'party_a' },
  { id: 'group_b', members: ['timur', 'mark'], spawn: 'party_b' },
];

export const START_ROOM = 'z1_porch';
export const START_SLOTS: Readonly<Record<string, readonly string[]>> = {
  gleb: ['medkit'],
};

export const STUB_ROOM_ID = 'z4_corridor';

/** Nine content rooms of the prototype, grouped by zone. */
export const PROTOTYPE_ROOMS = [
  'z1_porch',
  'z1_vestibule',
  'z1_cloakroom',
  'z2_corridor',
  'z2_kitchen',
  'z2_pantry',
  'z3_parlor',
  'z3_dining',
  'z3_east_hall',
] as const;

export const ROOM_ZONES: Readonly<Record<string, 'Z1' | 'Z2' | 'Z3' | 'Z4'>> = {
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
};

export const ALL_ROOMS = [...PROTOTYPE_ROOMS, STUB_ROOM_ID] as const;

/**
 * Mansion plan contract (PLAN §3.1, §4.1, §7 W5): 9 Z1–Z3 rooms + fog over Z4+.
 * PLAN §3.1 fixes the prototype manifest's top-level `plan: "content/plan.json"`.
 * `ContentLoader` also accepts the legacy `manifest.files.plan` fallback, but
 * prototype validation requires the top-level field to equal `PLAN_FILE`.
 */
export const PLAN_FILE = 'content/plan.json';
export const PLAN_ROOM_IDS = PROTOTYPE_ROOMS;
export const PLAN_FOG_IDS = ['east_wing'] as const;

export const UNIQUE_ITEMS = [
  'thermal_lamp',
  'flash_camera',
  'restorer_kit',
  'lockpicks',
  'dictaphone',
] as const;

export const SPARE_ITEMS = ['thermal_lamp_spare', 'lockpicks_spare', 'restorer_kit_spare'] as const;
export const STORY_ITEMS = ['key_parlor', 'kitchen_knife'] as const;
export const NORMAL_ITEMS = ['medkit', 'galoshes'] as const;

export const PROTOTYPE_ITEMS = [
  ...UNIQUE_ITEMS,
  ...SPARE_ITEMS,
  ...STORY_ITEMS,
  ...NORMAL_ITEMS,
] as const;

/** Reserved for the full version; allowed in conditions, absent in prototype content. */
export const RESERVED_ITEMS = ['flash_camera_spare', 'crowbar', 'dictaphone_spare'] as const;

export const ITEM_CATEGORIES: Readonly<Record<string, 'unique' | 'spare' | 'story' | 'normal'>> = {
  thermal_lamp: 'unique',
  flash_camera: 'unique',
  restorer_kit: 'unique',
  lockpicks: 'unique',
  dictaphone: 'unique',
  thermal_lamp_spare: 'spare',
  lockpicks_spare: 'spare',
  restorer_kit_spare: 'spare',
  key_parlor: 'story',
  kitchen_knife: 'story',
  medkit: 'normal',
  galoshes: 'normal',
};

export const PROTOTYPE_MONSTERS = ['wet_shadow', 'mold_rat', 'rag_doll', 'boss_butler'] as const;

export const BOSS_MONSTER_ID = 'boss_butler';
export const BOSS_ENCOUNTER_ID = 'enc_butler';
export const TUTORIAL_ENCOUNTER_ID = 'enc_tutorial_shadow';

export const PROTOTYPE_ENCOUNTERS = [
  'enc_tutorial_shadow',
  'enc_butler',
  'enc_z1_cloakroom',
  'enc_z2_shadow',
  'enc_z2_rats',
  'enc_z3_doll',
  'enc_z3_pair',
] as const;

export const RANDOM_ENCOUNTER_ROOMS: Readonly<Record<string, readonly string[]>> = {
  enc_z1_cloakroom: ['z1_cloakroom'],
  enc_z2_shadow: ['z2_kitchen', 'z2_pantry'],
  enc_z2_rats: ['z2_kitchen', 'z2_pantry'],
  enc_z3_doll: ['z3_dining'],
  enc_z3_pair: ['z3_dining'],
};

/** Room encounter chances required by PLAN §2.7. */
export const ROOM_ENCOUNTER_CHANCES: Readonly<Record<string, number>> = {
  z1_cloakroom: 5,
  z2_kitchen: 8,
  z2_pantry: 8,
  z3_dining: 10,
};

export const REQUIRED_EVENTS = [
  'ev_intro_porch',
  'ev_enter_house',
  'ev_intro_vestibule',
  'ev_plan_wall',
  'ev_fresco_01',
  'ev_note_01',
  'ev_box_equipment',
  'ev_save_z1',
  'ev_save_z3',
  'ev_z1_corridor_door',
  'ev_cloakroom_first',
  'ev_cloakroom_mirror',
  'ev_cloakroom_wardrobe',
  'ev_z2_corridor_first',
  'ev_note_02',
  'ev_z2_beam',
  'ev_z2_hook_spare',
  'ev_z2_parlor_door',
  'ev_z2_pantry_service_door',
  'ev_z2_kitchen_first',
  'ev_kitchen_hatch',
  'ev_kitchen_wall',
  'ev_z2_pantry_first',
  'ev_pantry_key',
  'ev_pantry_exit',
  'ev_z3_parlor_first',
  'ev_note_03',
  'ev_fresco_02',
  'ev_box_restorer_spare',
  'ev_z3_dining_enter',
  'ev_kitchen_knife',
  'ev_chandelier_rope',
  'ev_chandelier_qte',
  'ev_boss_butler_intro',
  'ev_boss_butler_victory',
  'ev_galoshes_pickup',
  'ev_z3_to_easthall',
  'ev_z3_easthall_first',
  'ev_lock_east',
  'ev_service_window',
  'ev_proto_end',
] as const;

/** Milestone flags that every non-empty living-hero subset must be able to reach. */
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
  'proto_end_seen',
] as const;

export const TRUTH_NOTES = ['fresco_01', 'note_02', 'fresco_02'] as const;
export const NON_TRUTH_NOTES = ['note_01', 'note_03'] as const;
export const NOTE_IDS = [...TRUTH_NOTES, ...NON_TRUTH_NOTES].sort() as readonly string[];
export const FRESCO_IDS = ['fresco_01', 'fresco_02'] as const;

export const ENDING_IDS = ['ending_0'] as const;
export const SAVE_ROOMS = ['z1_vestibule', 'z3_parlor'] as const;
export const SAVE_EVENTS = ['ev_save_z1', 'ev_save_z3'] as const;

/** Events/objects required by PLAN §4.2.6 / §4.4. */
export const QTE_PLASTER = 'qte_plaster';
export const QTE_CHANDELIER = 'qte_chandelier';
export const QTE_EXPECTED = {
  qte_plaster: { keys: ['Space', 'Enter'], windowMs: 1500, failDamage: 6 },
  qte_chandelier: { keys: ['Space', 'Enter'], windowMs: 1200, failDamage: 10 },
} as const;

export const CHANDELIER_ROPE_ID = 'ev_chandelier_rope';
export const CHANDELIER_ROPE_DURATIONS = [600, 900, 900, 4000] as const;
export const SERVICE_WINDOW_EVENT = 'ev_service_window';
export const SERVICE_WINDOW_LONG_ACTION = {
  id: 'climb_window',
  durationMs: 4000,
  fastDurationMs: 1200,
  interruptOnEncounter: false,
} as const;

export const EAST_HALL_EXIT_FLAG = 'boss_butler_dead';
export const EAST_LOCK_FLAG = 'lock_east_open';
export const PROTO_END_EVENT = 'ev_proto_end';
export const PROTO_END_FLAG = 'proto_end_seen';

/** Asset list shared by the validator and BootScene/audio (PLAN §3.5). */
export const ASSETS = [
  'tilesets/mansion.webp',
  'art/sprites/heroes.webp',
  'art/portraits.webp',
  'art/icons.webp',
  'art/sprites/wet_shadow.webp',
  'art/sprites/mold_rat.webp',
  'art/sprites/rag_doll.webp',
  'art/sprites/boss_butler.webp',
  'art/notes/note_01.webp',
  'art/notes/note_02.webp',
  'art/notes/note_03.webp',
  'art/frescoes/fresco_01.webp',
  'art/frescoes/fresco_02.webp',
  'art/frescoes/fresco_02_revealed.webp',
  'art/world/marker_inspect.webp',
  'art/world/marker_door.webp',
  'art/world/marker_item.webp',
  // #32: hero corpses and blood decals in world ×16 (#58).
  ...HERO_IDS.map((id) => corpseAssetUrl(id)),
  ...BLOOD_DECAL_TEXTURE_KEYS.map((key) => bloodDecalAssetUrl(key)),
  'audio/amb_z1.wav',
  'audio/amb_z2.wav',
  'audio/amb_z3.wav',
  'audio/sfx_camera.wav',
  'audio/sfx_ui_move.wav',
  'audio/sfx_ui_confirm.wav',
  'audio/sfx_ui_deny.wav',
  'audio/sfx_qte_start.wav',
  'audio/sfx_qte_tick.wav',
  'audio/sfx_qte_success.wav',
  'audio/sfx_qte_fail.wav',
  'audio/sfx_hit.wav',
  'audio/sfx_heal.wav',
  'audio/sfx_truth.wav',
  'audio/sfx_death.wav',
  'audio/explore.wav',
  'audio/battle.wav',
  'audio/ui.wav',
] as const;

/** UI tutorial hint ids (`hint.<id>` keys in ru.json, catalog in W6 tutorial.ts, 03 §5). */
export const HINT_IDS = [
  'ui_tut_move',
  'ui_tut_interact_far',
  'ui_tut_sealed',
  'ui_tut_group_switch',
  'ui_tut_exchange',
  'ui_tut_map',
  'ui_tut_map_key',
  'ui_tut_doc_read',
  'ui_tut_truth',
  'ui_tut_journal_empty',
  'ui_tut_inventory',
  'ui_tut_save',
  'ui_tut_door_tutorial',
  'ui_tut_battle_basic',
  'ui_tut_battle_after_first',
  'ui_tut_flee',
  'ui_tut_cooldown',
  'ui_tut_optional_cloakroom',
  'ui_tut_qte',
  'ui_tut_qte_fail',
  'ui_tut_beam',
  'ui_tut_kitchen_lamp',
  'ui_tut_kitchen_knock',
  'ui_tut_longaction',
  'ui_tut_pantry_key',
  'ui_tut_parlor_door',
  'ui_tut_parlor_save',
  'ui_tut_fresco_flash',
  'ui_tut_fresco_flash_ok',
  'ui_tut_boss_prep',
  'ui_tut_boss_intro',
  'ui_tut_boss_no_kit',
  'ui_tut_boss_seams',
  'ui_tut_galoshes',
  'ui_tut_east_hall',
  'ui_tut_window_help',
  'ui_tut_window_no_help',
  'ui_tut_ending_save',
] as const;

/** Identifiers of the old vertical slice that must never appear in prototype content. */
export const LEGACY_IDS = {
  heroes: ['lev', 'asya', 'nina', 'mira'],
  items: ['lighter', 'camera', 'lockpick', 'vacuum', 'bandage'],
  monsters: ['soot', 'shard', 'draft', 'walled', 'glass'],
  rooms: ['hall', 'corridor', 'gallery', 'study', 'atelier'],
  endings: ['ending_five', 'ending_some', 'ending_one', 'ending_none'],
  notes: ['note_vera', 'note_corridor', 'note_ledger', 'fresco_hall', 'fresco_gallery'],
  encounters: [
    'hall_lv1_soot',
    'hall_lv1_draft',
    'hall_lv1_shard',
    'hall_lv1_soot_draft',
    'corridor_lv1_shard',
    'corridor_lv1_soot_soot',
    'corridor_lv1_draft_soot',
    'corridor_lv1_shard_draft',
    'gallery_lv1_draft',
    'gallery_lv1_soot',
    'gallery_lv1_shard',
    'study_lv1_shard',
    'study_lv1_draft',
    'study_lv1_soot_shard',
    'enc_ambush',
    'enc_boss',
  ],
  events: [
    'ev_intro',
    'ev_fresco_hall',
    'ev_glass',
    'ev_burnt_door',
    'ev_save',
    'ev_ambush',
    'ev_note_corridor',
    'ev_fresco_gallery',
    'ev_chandelier',
    'ev_study_door',
    'ev_atelier_door',
    'ev_ledger',
    'ev_boss',
    'ev_ending',
  ],
  flags: [
    'intro_seen',
    'hall_door_open',
    'study_door_open',
    'hall_glass_cleared',
    'fresco_truth_seen',
    'boss_defeated',
    'hall_fresco_seen',
    'ambush_done',
    'chandelier_done',
    'atelier_door_open',
  ],
} as const;

export const LEGACY_FLAG_SET: ReadonlySet<string> = new Set(LEGACY_IDS.flags);
