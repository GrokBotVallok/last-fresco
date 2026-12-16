import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { t } from '../../src/core/i18n';
import type { I18nTree } from '../../src/core/schemas';

const raw = readFileSync(path.resolve('public/i18n/ru.json'), 'utf8');
const tree = JSON.parse(raw) as I18nTree;

const PROTOTYPE_HEROES = ['gleb', 'lera', 'timur', 'sonya', 'mark'];
const PROTOTYPE_ITEMS = [
  'thermal_lamp',
  'flash_camera',
  'restorer_kit',
  'lockpicks',
  'dictaphone',
  'thermal_lamp_spare',
  'lockpicks_spare',
  'restorer_kit_spare',
  'key_parlor',
  'kitchen_knife',
  'medkit',
  'galoshes',
];
const PROTOTYPE_MONSTERS = ['wet_shadow', 'mold_rat', 'rag_doll', 'boss_butler'];
const PROTOTYPE_ROOMS = [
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
];
const PROTOTYPE_DOCS = ['note_01', 'note_02', 'note_03', 'fresco_01', 'fresco_02'];

const SPEC_HINTS = [
  'ui_tut_move',
  'ui_tut_interact',
  'ui_tut_switch',
  'ui_tut_groups',
  'ui_tut_inventory',
  'ui_tut_journal',
  'ui_tut_qte',
  'ui_tut_long_action',
  'ui_tut_save',
  'ui_tut_map',
  'ui_tut_battle_basic',
  'ui_tut_battle_after_first',
  'ui_tut_flee',
  'ui_tut_boss_intro',
  'ui_tut_boss_no_kit',
  'ui_tut_boss_seams',
];

const CATALOG_HINTS = [
  'ui_tut_interact_far',
  'ui_tut_sealed',
  'ui_tut_group_switch',
  'ui_tut_exchange',
  'ui_tut_map_key',
  'ui_tut_doc_read',
  'ui_tut_truth',
  'ui_tut_journal_empty',
  'ui_tut_door_tutorial',
  'ui_tut_cooldown',
  'ui_tut_optional_cloakroom',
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
  'ui_tut_boss_seams',
  'ui_tut_galoshes',
  'ui_tut_east_hall',
  'ui_tut_window_help',
  'ui_tut_window_no_help',
  'ui_tut_ending_save',
];

const LEGACY_KEYS = [
  ...['lev', 'asya', 'nina', 'mira'].flatMap((id) => [`hero.${id}`, `hero.${id}.name`]),
  ...['lighter', 'camera', 'lockpick', 'vacuum', 'bandage'].flatMap((id) => [
    `item.${id}`,
    `item.${id}.name`,
    `item.${id}.desc`,
  ]),
  ...['soot', 'shard', 'draft', 'walled', 'glass'].map((id) => `monster.${id}.name`),
  'ending.ending_five',
  'ending.ending_some',
  'ending.ending_one',
  'ending.ending_none',
  'ending.five',
  'ending.some',
  'ending.one',
  'ending.none',
  'ending.five.title',
  'ending.some.title',
  'ending.one.title',
  'ending.none.title',
];

const SCENE_KEYS = [
  'game.title',
  'game.subtitle',
  'menu.new',
  'menu.continue',
  'menu.load',
  'menu.save',
  'menu.resume',
  'menu.sound_on',
  'menu.sound_off',
  'menu.touch_on',
  'menu.touch_off',
  'menu.title',
  'menu.slot',
  'menu.slot_empty',
  'menu.autosave',
  'menu.overwrite',
  'menu.back',
  'menu.empty',
  'menu.hint',
  'ui.attack',
  'ui.item',
  'ui.pray',
  'ui.flee',
  'ui.inventory',
  'ui.group',
  'ui.interact',
  'ui.menu',
  'ui.close',
  'ui.use',
  'ui.drop',
  'ui.give',
  'ui.hp',
  'ui.prayer',
  'ui.switch',
  'ui.split',
  'ui.merge',
  'ui.confirm',
  'ui.target',
  'ui.notes',
  'ui.floor',
  'ui.you',
  'touch.action',
  'touch.party',
  'touch.inventory',
  'touch.journal',
  'touch.map',
  'touch.pause',
  'touch.qte',
  'touch.look',
  'touch.items',
  'touch.menu',
  'touch.next',
  'party.max',
  'party.keep_one',
  'party.none',
  'party.missing',
  'party.different_room',
  'party.now',
  'party.active',
  'party.no_second',
  'party.wiped',
  'item.full',
  'item.missing',
  'item.dead',
  'item.not_now',
  'item.empty',
  'item.healed',
  'item.picked',
  'save.death',
  'save.autosave',
  'save.saved',
  'save.label',
  'battle.hit',
  'battle.heal',
  'battle.die',
  'battle.pray',
  'battle.pray_empty',
  'battle.smite',
  'battle.flee_ok',
  'battle.flee_fail',
  'battle.noflee',
  'battle.immune',
  'battle.stun',
  'battle.flash',
  'battle.item_fail',
  'battle.win',
  'battle.wipe',
  'battle.escape',
  'battle.your',
  'battle.pray_immune',
  'battle.dictaphone',
  'battle.thick_skin',
  'battle.lockdown',
  'battle.seams_open',
  'battle.butler_tray',
  'battle.butler_dust',
  'battle.butler_raise',
  'battle.butler_creak',
  'qte.ok',
  'qte.fail',
  'qte.qte_plaster',
  'qte.qte_chandelier',
  'key.Space',
  'key.ArrowUp',
  'key.ArrowDown',
  'key.ArrowLeft',
  'key.ArrowRight',
  'ending.fallen',
  'ending.living',
  'ending.time',
  'ending.zero.title',
  'ending.zero.p1',
  'ending.zero.p2',
  'ending.0.title',
  'ending.0.p1',
  'debug.title',
  'debug.no_encounters',
  'debug.god',
  'debug.heal',
  'debug.kill',
  'debug.warp',
  'debug.battle',
  'debug.open',
  'debug.close',
  'debug.ending',
  'door.locked',
  'hint.ui_tut_boss_intro',
  'ev.intro_porch.1',
  'ev.intro_vestibule.1',
];

function stringsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const entry of value) stringsOf(entry, out);
  else if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) stringsOf(entry, out);
  }
  return out;
}

describe('public/i18n/ru.json prototype texts', () => {
  it('is valid UTF-8 JSON without a BOM', () => {
    expect(raw.charCodeAt(0)).not.toBe(0xfeff);
    expect(() => JSON.parse(raw)).not.toThrow();
    expect(tree).toBeTypeOf('object');
  });

  it('contains all key groups required by scenes, ContentValidate and battle', () => {
    const missing = [
      ...SCENE_KEYS,
      ...SPEC_HINTS.map((id) => `hint.${id}`),
      ...CATALOG_HINTS.map((id) => `hint.${id}`),
    ].filter((key) => t(tree, key) === key || t(tree, key).length === 0);
    expect(missing).toEqual([]);
  });

  it('contains names and texts for the Z1-Z3 prototype entities', () => {
    for (const id of PROTOTYPE_HEROES) {
      for (const suffix of ['name', 'role', 'blurb']) {
        expect(t(tree, `hero.${id}.${suffix}`)).not.toBe(`hero.${id}.${suffix}`);
      }
    }
    for (const id of PROTOTYPE_ITEMS) {
      for (const suffix of ['name', 'desc']) {
        expect(t(tree, `item.${id}.${suffix}`)).not.toBe(`item.${id}.${suffix}`);
      }
    }
    for (const id of PROTOTYPE_MONSTERS) expect(t(tree, `monster.${id}.name`)).not.toBe(`monster.${id}.name`);
    for (const id of PROTOTYPE_ROOMS) expect(t(tree, `room.${id}`)).not.toBe(`room.${id}`);
    for (const id of PROTOTYPE_DOCS) {
      for (const suffix of ['title', 'body']) {
        expect(t(tree, `note.${id}.${suffix}`)).not.toBe(`note.${id}.${suffix}`);
      }
    }
    expect(t(tree, 'npc.figure')).toBe('Фигура');
    expect(t(tree, 'qte.qte_plaster')).toBe('Успеть отойти!');
    expect(t(tree, 'qte.qte_chandelier')).toBe('Отскочить!');
    expect(t(tree, 'hero.gleb.name')).toBe('Глеб');
    expect(t(tree, 'monster.boss_butler.name')).toBe('Дворецкий из пакли');
    expect(t(tree, 'room.z3_east_hall')).toBe('Восточный холл');
  });

  it('has removed keys and entities of the old vertical slice', () => {
    for (const key of LEGACY_KEYS) expect(t(tree, key)).toBe(key);
    expect(t(tree, 'item.camera')).toBe('item.camera');
    expect(t(tree, 'hero.lev')).toBe('hero.lev');
  });

  it('keeps all strings non-empty, without banned references or untranslated English prose', () => {
    const strings = stringsOf(tree);
    expect(strings.length).toBeGreaterThan(150);
    const banned = ['sweet home', 'sweethome', 'mamiya', 'kazuo', 'ichirou', 'ichiro', 'taguchi', 'capcom', 'оригинал'];
    for (const line of strings) {
      expect(line.trim().length).toBeGreaterThan(0);
      const lower = line.toLowerCase();
      for (const word of banned) expect(lower.includes(word), `${word} in ${line}`).toBe(false);
    }
    const cyrillic = /[А-Яа-яЁё]/;
    for (const key of [
      'game.title',
      'menu.hint',
      'ui.inventory',
      'touch.qte',
      'hero.gleb.blurb',
      'note.note_01.body',
    ]) {
      expect(cyrillic.test(t(tree, key)), key).toBe(true);
    }
  });
});
