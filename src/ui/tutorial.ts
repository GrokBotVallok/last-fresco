/**
 * Tutorial hint catalog and UI-flag storage (03 §1.4, §5, PLAN §5.5).
 *
 * Hint flags use dedicated `ui_tut_*` keys in `localStorage`: they are never
 * part of `GameState`, never serialized into `game.save.v2.*` and never
 * affect the content validator or the BFS reachability check.
 */

import type { ContentDB } from '../core/ContentLoader';
import type { GameState, ItemScope } from '../core/schemas';
import { activeGroup } from '../core/state';
import { HINT_IDS } from '../systems/PrototypeSpec';
import { hasItem } from '../systems/InventorySystem';
import type { StorageLike } from './settings';
import { defaultStorage } from './settings';

export const HINT_FLAG_PREFIX = 'ui_tut_';
/** 03 §1.2 п.5: a not-yet-done hint repeats no more often than once per 20 s. */
export const HINT_REPEAT_MS = 20_000;

/** Full-version hint ids (F9 #117). Kept out of PrototypeSpec so the snapshot stays frozen. */
export const FULL_HINT_IDS = [
  'ui_tut_cassettes',
  'ui_tut_fog',
  'ui_tut_layers',
  'ui_tut_repaint',
  'ui_tut_rhythm',
  'ui_tut_final_choice',
  'ui_tut_map_full',
] as const;

export type HintId = (typeof HINT_IDS)[number] | (typeof FULL_HINT_IDS)[number];

export interface HintContext {
  state: GameState;
  content: Pick<ContentDB, 'heroes' | 'items' | 'rooms'>;
  settings: { showHints: boolean };
  /** Current play mode; defaults to `explore`. */
  mode?: string;
  /** Discrete trigger signal (event id or UI action name). */
  event?: string;
  storage?: StorageLike | null;
  /** Optional clock for the 20 s repeat throttle. */
  now?: number;
  lastShownAt?: Record<string, number>;
}

export interface HintDef {
  id: HintId;
  /** Text key in `ru.json` (`hint.<id>` or a variant key for adaptive hints). */
  textKey: string | ((ctx: HintContext) => string);
  /** Modes in which the hint is allowed to appear. */
  modes: readonly string[];
  /** Event signals that trigger this hint (used to prioritise contextual hints). */
  triggerEvent?: string | readonly string[];
  /** Critical event/refusal texts survive "hints off" (03 §1.4/§7.1). */
  critical?: boolean;
  /** One-shot hint: flag is set as soon as it is shown. */
  oneShot: boolean;
  show: (ctx: HintContext) => boolean;
  /** Condition that makes the hint irrelevant; the flag is set silently. */
  obsolete?: (ctx: HintContext) => boolean;
  /** Repeatable hints are throttled to once per 20 s when a clock is supplied. */
  repeatMs?: number;
}

const EXPLORE = ['explore'] as const;
const BATTLE = ['battle'] as const;

function flag(ctx: HintContext, name: string): boolean {
  return ctx.state.flags[name] === true;
}

function heroAlive(ctx: HintContext, id: string): boolean {
  return ctx.state.heroes.some((hero) => hero.id === id && hero.alive);
}

function roomOf(ctx: HintContext): string | undefined {
  return activeGroup(ctx.state)?.roomId;
}

function livingGroups(ctx: HintContext): GameState['groups'] {
  return ctx.state.groups.filter((group) => group.members.some((id) => heroAlive(ctx, id)));
}

function hasSecondGroup(ctx: HintContext): boolean {
  return livingGroups(ctx).length >= 2;
}

function secondGroupInRoom(ctx: HintContext): boolean {
  const active = activeGroup(ctx.state);
  if (!active || livingGroups(ctx).length < 2) return false;
  return livingGroups(ctx).some((group) => group.id !== active.id && group.roomId === active.roomId);
}

function twoGroupsTogether(ctx: HintContext): boolean {
  const groups = livingGroups(ctx);
  if (groups.length < 2) return false;
  return groups.every((group) => group.roomId === groups[0]?.roomId);
}

function item(ctx: HintContext, itemId: string, scope: ItemScope): boolean {
  return hasItem(ctx.state, itemId, scope);
}

function timurInOtherGroup(ctx: HintContext): boolean {
  const active = activeGroup(ctx.state);
  return ctx.state.heroes.some((hero) => hero.id === 'timur' && hero.alive && hero.groupId !== active?.id);
}

/** Adaptive text key for `ui_tut_boss_prep` (03 §5). */
export function bossPrepTextKey(ctx: HintContext): string {
  if (item(ctx, 'restorer_kit', 'group') || item(ctx, 'restorer_kit_spare', 'bag')) {
    return 'hint.ui_tut_boss_prep_kit';
  }
  if (heroAlive(ctx, 'timur') === false && !flag(ctx, 'restorer_kit_spare_taken')) {
    return 'hint.ui_tut_boss_prep_spare';
  }
  if (timurInOtherGroup(ctx)) return 'hint.ui_tut_boss_prep_other';
  return 'hint.ui_tut_boss_prep';
}

/** Adaptive text key for the service window hints (03 §5). */
export function windowHintId(ctx: HintContext): HintId | null {
  if (roomOf(ctx) !== 'z3_east_hall') return null;
  if (!hasSecondGroup(ctx)) return null;
  return secondGroupInRoom(ctx) ? 'ui_tut_window_help' : 'ui_tut_window_no_help';
}

export const HINT_CATALOG: readonly HintDef[] = [
  {
    id: 'ui_tut_move',
    textKey: 'hint.ui_tut_move',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => roomOf(ctx) === 'z1_porch' && flag(ctx, 'intro_porch_seen') && !flag(ctx, 'front_door_sealed'),
    obsolete: (ctx) => flag(ctx, 'front_door_sealed'),
  },
  {
    id: 'ui_tut_interact_far',
    textKey: 'hint.ui_tut_interact_far',
    modes: EXPLORE,
    triggerEvent: 'interact_far',
    oneShot: true,
    show: (ctx) => ctx.event === 'interact_far' && roomOf(ctx) === 'z1_porch',
  },
  {
    id: 'ui_tut_sealed',
    textKey: 'hint.ui_tut_sealed',
    modes: ['explore', 'dialog'],
    triggerEvent: 'house_entered',
    critical: true,
    oneShot: true,
    show: (ctx) => flag(ctx, 'front_door_sealed') && ctx.event === 'house_entered',
  },
  {
    id: 'ui_tut_group_switch',
    textKey: 'hint.ui_tut_group_switch',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => flag(ctx, 'intro_vestibule_seen') && hasSecondGroup(ctx),
    obsolete: (ctx) => !hasSecondGroup(ctx),
  },
  {
    id: 'ui_tut_exchange',
    textKey: 'hint.ui_tut_exchange',
    modes: ['explore', 'groups'],
    oneShot: false,
    repeatMs: HINT_REPEAT_MS,
    show: (ctx) => flag(ctx, 'intro_vestibule_seen') && twoGroupsTogether(ctx),
  },
  {
    id: 'ui_tut_map',
    textKey: 'hint.ui_tut_map',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => flag(ctx, 'intro_vestibule_seen') && roomOf(ctx) === 'z1_vestibule' && !flag(ctx, 'map_opened'),
    obsolete: (ctx) => flag(ctx, 'map_opened'),
  },
  {
    id: 'ui_tut_map_key',
    textKey: 'hint.ui_tut_map_key',
    modes: EXPLORE,
    triggerEvent: 'map_denied',
    critical: true,
    oneShot: true,
    show: (ctx) => ctx.event === 'map_denied',
    obsolete: (ctx) => flag(ctx, 'map_opened'),
  },
  {
    id: 'ui_tut_doc_read',
    textKey: 'hint.ui_tut_doc_read',
    modes: ['doc'],
    oneShot: true,
    show: () => true,
  },
  {
    id: 'ui_tut_truth',
    textKey: 'hint.ui_tut_truth',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => (ctx.state.counters.truth_count ?? 0) > 0,
  },
  {
    id: 'ui_tut_journal_empty',
    textKey: 'hint.ui_tut_journal_empty',
    modes: ['explore', 'journal'],
    triggerEvent: 'journal_empty',
    critical: true,
    oneShot: true,
    show: (ctx) => ctx.event === 'journal_empty' && ctx.state.notesFound.length === 0,
  },
  {
    id: 'ui_tut_inventory',
    textKey: 'hint.ui_tut_inventory',
    modes: EXPLORE,
    triggerEvent: 'box_opened',
    oneShot: true,
    show: (ctx) =>
      roomOf(ctx) === 'z1_vestibule' &&
      (ctx.event === 'box_opened' || item(ctx, 'medkit', 'group') || item(ctx, 'medkit', 'bag')),
  },
  {
    id: 'ui_tut_save',
    textKey: 'hint.ui_tut_save',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => roomOf(ctx) === 'z1_vestibule' && flag(ctx, 'intro_vestibule_seen'),
  },
  {
    id: 'ui_tut_door_tutorial',
    textKey: 'hint.ui_tut_door_tutorial',
    modes: ['explore', 'dialog'],
    triggerEvent: 'door_need_note',
    critical: true,
    oneShot: true,
    show: (ctx) => ctx.event === 'door_need_note' && roomOf(ctx) === 'z1_vestibule' && !flag(ctx, 'read_note_01'),
    obsolete: (ctx) => flag(ctx, 'read_note_01'),
  },
  {
    id: 'ui_tut_battle_basic',
    textKey: 'hint.ui_tut_battle_basic',
    modes: BATTLE,
    triggerEvent: 'battle_command',
    oneShot: true,
    show: (ctx) => ctx.event === 'battle_command',
  },
  {
    id: 'ui_tut_battle_after_first',
    textKey: 'hint.ui_tut_battle_after_first',
    modes: BATTLE,
    triggerEvent: 'battle_after_first',
    oneShot: true,
    show: (ctx) => ctx.event === 'battle_after_first',
  },
  {
    id: 'ui_tut_flee',
    textKey: 'hint.ui_tut_flee',
    modes: BATTLE,
    triggerEvent: 'flee_selected',
    oneShot: true,
    show: (ctx) => ctx.event === 'flee_selected',
  },
  {
    id: 'ui_tut_cooldown',
    textKey: 'hint.ui_tut_cooldown',
    modes: EXPLORE,
    triggerEvent: 'cooldown_step',
    oneShot: true,
    show: (ctx) => ctx.event === 'cooldown_step' && roomOf(ctx) === 'z1_cloakroom',
  },
  {
    id: 'ui_tut_optional_cloakroom',
    textKey: 'hint.ui_tut_optional_cloakroom',
    modes: EXPLORE,
    triggerEvent: 'tutorial_battle_won',
    oneShot: true,
    show: (ctx) => ctx.event === 'tutorial_battle_won' && roomOf(ctx) === 'z1_vestibule',
  },
  {
    id: 'ui_tut_qte',
    textKey: 'hint.ui_tut_qte',
    modes: ['qte'],
    critical: true,
    oneShot: true,
    show: () => true,
  },
  {
    id: 'ui_tut_qte_fail',
    textKey: 'hint.ui_tut_qte_fail',
    modes: ['explore', 'dialog', 'qte'],
    triggerEvent: 'qte_failed',
    oneShot: true,
    show: (ctx) => ctx.event === 'qte_failed',
  },
  {
    id: 'ui_tut_beam',
    textKey: 'hint.ui_tut_beam',
    modes: EXPLORE,
    triggerEvent: 'beam_interact',
    oneShot: true,
    show: (ctx) => ctx.event === 'beam_interact' && roomOf(ctx) === 'z2_corridor',
  },
  {
    id: 'ui_tut_kitchen_lamp',
    textKey: 'hint.ui_tut_kitchen_lamp',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) =>
      roomOf(ctx) === 'z2_kitchen' &&
      flag(ctx, 'z2_kitchen_seen') &&
      !flag(ctx, 'z2_wall_found') &&
      (item(ctx, 'thermal_lamp', 'any') || item(ctx, 'thermal_lamp_spare', 'any')),
    obsolete: (ctx) => flag(ctx, 'z2_wall_found'),
    repeatMs: HINT_REPEAT_MS,
  },
  {
    id: 'ui_tut_kitchen_knock',
    textKey: 'hint.ui_tut_kitchen_knock',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) =>
      roomOf(ctx) === 'z2_kitchen' &&
      flag(ctx, 'z2_kitchen_seen') &&
      !flag(ctx, 'z2_wall_found') &&
      !item(ctx, 'thermal_lamp', 'any') &&
      !item(ctx, 'thermal_lamp_spare', 'any'),
    obsolete: (ctx) => flag(ctx, 'z2_wall_found'),
    repeatMs: HINT_REPEAT_MS,
  },
  {
    id: 'ui_tut_longaction',
    textKey: 'hint.ui_tut_longaction',
    modes: ['longAction'],
    oneShot: true,
    show: () => true,
  },
  {
    id: 'ui_tut_pantry_key',
    textKey: 'hint.ui_tut_pantry_key',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => roomOf(ctx) === 'z2_pantry' && item(ctx, 'key_parlor', 'bag') && !flag(ctx, 'lock_parlor_open'),
    obsolete: (ctx) => flag(ctx, 'lock_parlor_open'),
  },
  {
    id: 'ui_tut_parlor_door',
    textKey: 'hint.ui_tut_parlor_door',
    modes: ['explore', 'dialog'],
    triggerEvent: 'parlor_door_locked',
    critical: true,
    oneShot: true,
    show: (ctx) => ctx.event === 'parlor_door_locked',
    obsolete: (ctx) => flag(ctx, 'lock_parlor_open'),
  },
  {
    id: 'ui_tut_parlor_save',
    textKey: 'hint.ui_tut_parlor_save',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => roomOf(ctx) === 'z3_parlor' && flag(ctx, 'z3_parlor_seen'),
    repeatMs: HINT_REPEAT_MS,
  },
  {
    id: 'ui_tut_fresco_flash',
    textKey: 'hint.ui_tut_fresco_flash',
    modes: EXPLORE,
    triggerEvent: 'fresco_02_interact',
    oneShot: true,
    show: (ctx) =>
      ctx.event === 'fresco_02_interact' &&
      roomOf(ctx) === 'z3_parlor' &&
      !flag(ctx, 'read_fresco_02') &&
      !item(ctx, 'flash_camera', 'any'),
    obsolete: (ctx) => flag(ctx, 'read_fresco_02'),
  },
  {
    id: 'ui_tut_fresco_flash_ok',
    textKey: 'hint.ui_tut_fresco_flash_ok',
    modes: EXPLORE,
    triggerEvent: 'fresco_02_interact',
    oneShot: true,
    show: (ctx) =>
      ctx.event === 'fresco_02_interact' &&
      roomOf(ctx) === 'z3_parlor' &&
      !flag(ctx, 'read_fresco_02') &&
      item(ctx, 'flash_camera', 'any'),
    obsolete: (ctx) => flag(ctx, 'read_fresco_02'),
  },
  {
    id: 'ui_tut_boss_prep',
    textKey: bossPrepTextKey,
    modes: EXPLORE,
    oneShot: false,
    repeatMs: HINT_REPEAT_MS,
    show: (ctx) => roomOf(ctx) === 'z3_parlor' && flag(ctx, 'z3_parlor_seen') && !flag(ctx, 'z3_dining_seen'),
    obsolete: (ctx) => flag(ctx, 'z3_dining_seen'),
  },
  {
    id: 'ui_tut_boss_intro',
    textKey: 'hint.ui_tut_boss_intro',
    modes: BATTLE,
    triggerEvent: 'boss_intro',
    oneShot: true,
    show: (ctx) => ctx.event === 'boss_intro',
  },
  {
    id: 'ui_tut_boss_no_kit',
    textKey: 'hint.ui_tut_boss_no_kit',
    modes: BATTLE,
    triggerEvent: 'boss_round2',
    oneShot: true,
    show: (ctx) =>
      ctx.event === 'boss_round2' &&
      !item(ctx, 'restorer_kit', 'group') &&
      !item(ctx, 'restorer_kit', 'bag') &&
      !item(ctx, 'restorer_kit_spare', 'bag'),
  },
  {
    id: 'ui_tut_boss_seams',
    textKey: 'hint.ui_tut_boss_seams',
    modes: BATTLE,
    triggerEvent: 'boss_seams_open',
    oneShot: true,
    show: (ctx) => ctx.event === 'boss_seams_open',
  },
  {
    id: 'ui_tut_galoshes',
    textKey: 'hint.ui_tut_galoshes',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) =>
      roomOf(ctx) === 'z3_dining' &&
      flag(ctx, 'boss_butler_dead') &&
      !flag(ctx, 'galoshes_taken') &&
      (ctx.state.floorItems.z3_dining ?? []).some((entry) => entry.itemId === 'galoshes'),
    obsolete: (ctx) => flag(ctx, 'galoshes_taken'),
  },
  {
    id: 'ui_tut_east_hall',
    textKey: 'hint.ui_tut_east_hall',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) =>
      roomOf(ctx) === 'z3_east_hall' && flag(ctx, 'z3_easthall_seen') && !flag(ctx, 'z3_service_window_used'),
    obsolete: (ctx) => flag(ctx, 'z3_service_window_used'),
  },
  {
    id: 'ui_tut_window_help',
    textKey: 'hint.ui_tut_window_help',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => windowHintId(ctx) === 'ui_tut_window_help' && !flag(ctx, 'z3_service_window_used'),
    obsolete: (ctx) => flag(ctx, 'z3_service_window_used'),
  },
  {
    id: 'ui_tut_window_no_help',
    textKey: 'hint.ui_tut_window_no_help',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => windowHintId(ctx) === 'ui_tut_window_no_help' && !flag(ctx, 'z3_service_window_used'),
    obsolete: (ctx) => flag(ctx, 'z3_service_window_used'),
  },
  {
    id: 'ui_tut_ending_save',
    textKey: 'hint.ui_tut_ending_save',
    modes: ['prototypeEnd', 'ending'],
    critical: true,
    oneShot: true,
    show: () => true,
  },
];

const FULL_HINT_CATALOG: readonly HintDef[] = [
  {
    id: 'ui_tut_cassettes',
    textKey: 'hint.ui_tut_cassettes',
    modes: ['journal', 'explore'],
    oneShot: true,
    show: (ctx) =>
      ctx.state.storyBag.includes('cassette_01') ||
      ctx.state.storyBag.includes('cassette_02') ||
      ctx.state.notesFound.includes('cassette_01') ||
      ctx.state.notesFound.includes('cassette_02'),
  },
  {
    id: 'ui_tut_fog',
    textKey: 'hint.ui_tut_fog',
    modes: BATTLE,
    oneShot: true,
    show: (ctx) => ctx.event === 'battle_fog',
    triggerEvent: 'battle_fog',
  },
  {
    id: 'ui_tut_layers',
    textKey: 'hint.ui_tut_layers',
    modes: BATTLE,
    oneShot: true,
    triggerEvent: 'battle_layers',
    show: (ctx) => ctx.event === 'battle_layers',
  },
  {
    id: 'ui_tut_repaint',
    textKey: 'hint.ui_tut_repaint',
    modes: EXPLORE,
    oneShot: true,
    show: (ctx) => roomOf(ctx) === 'z6_top',
  },
  {
    id: 'ui_tut_rhythm',
    textKey: 'hint.ui_tut_rhythm',
    modes: ['explore', 'rhythm'],
    oneShot: true,
    show: (ctx) => roomOf(ctx) === 'z5_pumproom' && !flag(ctx, 'z5_pump_solved'),
    obsolete: (ctx) => flag(ctx, 'z5_pump_solved'),
  },
  {
    id: 'ui_tut_final_choice',
    textKey: 'hint.ui_tut_final_choice',
    modes: ['finalChoice', 'explore', 'ending'],
    critical: true,
    oneShot: true,
    show: (ctx) =>
      flag(ctx, 'boss_seversky_dead') &&
      (ctx.state.counters.truth_count ?? 0) >= 5 &&
      ctx.state.finalChoice === null,
    obsolete: (ctx) => ctx.state.finalChoice !== null,
  },
  {
    id: 'ui_tut_map_full',
    textKey: 'hint.ui_tut_map_full',
    modes: ['map'],
    oneShot: true,
    show: (ctx) => ctx.content.rooms.length >= 22,
  },
];

const ALL_HINTS: readonly HintDef[] = [...HINT_CATALOG, ...FULL_HINT_CATALOG];
const BY_ID = new Map<string, HintDef>(ALL_HINTS.map((def) => [def.id, def]));

export function hintById(id: string): HintDef | undefined {
  return BY_ID.get(id);
}

/** All catalog ids; must match `PrototypeSpec.HINT_IDS` (03 §5). */
export function catalogIds(): HintId[] {
  return HINT_CATALOG.map((def) => def.id);
}

export function hintTextKey(def: HintDef, ctx: HintContext): string {
  return typeof def.textKey === 'function' ? def.textKey(ctx) : def.textKey;
}

function storageOr(storage?: StorageLike | null): StorageLike | null {
  return storage === undefined ? defaultStorage() : storage;
}

export function isHintSeen(id: string, storage?: StorageLike | null): boolean {
  const store = storageOr(storage);
  if (!store) return false;
  try {
    return store.getItem(id) === '1';
  } catch {
    return false;
  }
}

export function markHintSeen(id: string, storage?: StorageLike | null): void {
  const store = storageOr(storage);
  if (!store) return;
  try {
    store.setItem(id, '1');
  } catch {
    /* private mode / quota */
  }
}

export function seenHintIds(storage?: StorageLike | null): string[] {
  return ALL_HINTS.filter((def) => isHintSeen(def.id, storage)).map((def) => def.id);
}

/** Clears every `ui_tut_*` flag (new game / "show hints again"); keeps other keys. */
export function resetHints(storage?: StorageLike | null): void {
  const store = storageOr(storage);
  if (!store) return;
  try {
    const slotted = store as StorageLike & { length?: number; key?: (index: number) => string | null };
    const toRemove: string[] = [];
    if (typeof slotted.key === 'function' && typeof slotted.length === 'number') {
      for (let index = 0; index < slotted.length; index += 1) {
        const key = slotted.key(index);
        if (key && key.startsWith(HINT_FLAG_PREFIX)) toRemove.push(key);
      }
    }
    for (const id of HINT_IDS) if (!toRemove.includes(id)) toRemove.push(id);
    for (const id of FULL_HINT_IDS) if (!toRemove.includes(id)) toRemove.push(id);
    for (const key of toRemove) store.removeItem(key);
  } catch {
    /* ignore storage failures */
  }
}

export interface HintPick {
  id: HintId;
  textKey: string;
  critical: boolean;
  oneShot: boolean;
}

/** Marks hints that became irrelevant so they never show up (03 §1.4). */
export function syncObsoleteHints(ctx: HintContext): void {
  const store = storageOr(ctx.storage);
  if (!store) return;
  for (const def of ALL_HINTS) {
    if (!def.obsolete) continue;
    if (isHintSeen(def.id, store)) continue;
    let obsolete = false;
    try {
      obsolete = def.obsolete(ctx);
    } catch {
      obsolete = false;
    }
    if (obsolete) markHintSeen(def.id, store);
  }
}

/**
 * Picks at most one hint for the current state (03 §1.2 п.1, §5):
 * unseen, allowed in the current mode, not switched off (unless critical),
 * and not throttled by the 20 s repeat window.
 */
export function pickHint(ctx: HintContext): HintPick | null {
  const mode = ctx.mode ?? 'explore';
  const store = storageOr(ctx.storage);
  const eventMatches = (def: HintDef): boolean => {
    if (ctx.event === undefined) return false;
    if (typeof def.triggerEvent === 'string') return def.triggerEvent === ctx.event;
    return def.triggerEvent?.includes(ctx.event) === true;
  };
  const passes = ctx.event !== undefined ? [true, false] : [false];
  for (const eventPass of passes) {
    for (const def of ALL_HINTS) {
      const matchesEvent = eventMatches(def);
      if (eventPass && !matchesEvent) continue;
      if (!eventPass && matchesEvent) continue;
      if (!def.modes.includes(mode)) continue;
      if (isHintSeen(def.id, store)) continue;
      if (!ctx.settings.showHints && def.critical !== true) continue;
      let obsolete = false;
      if (def.obsolete) {
        try {
          obsolete = def.obsolete(ctx);
        } catch {
          obsolete = false;
        }
      }
      if (obsolete) {
        markHintSeen(def.id, store);
        continue;
      }
      if (def.repeatMs && ctx.now !== undefined && ctx.lastShownAt) {
        const last = ctx.lastShownAt[def.id];
        if (last !== undefined && ctx.now - last < def.repeatMs) continue;
      }
      let visible = false;
      try {
        visible = def.show(ctx);
      } catch {
        visible = false;
      }
      if (!visible) continue;
      return {
        id: def.id,
        textKey: hintTextKey(def, ctx),
        critical: def.critical === true,
        oneShot: def.oneShot,
      };
    }
  }
  return null;
}
