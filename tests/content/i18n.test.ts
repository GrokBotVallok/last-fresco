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
  'room.hall',
  'room.corridor',
  'room.gallery',
  'room.study',
  'room.atelier',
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
  'battle.log.seams_kit',
  'battle.log.seams',
  'battle.seams_kit',
  'qte.ok',
  'qte.fail',
  'qte.qte_plaster',
  'qte.qte_chandelier',
  'qte.qte_glass',
  'qte.qte_beam',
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
  'ev.intro_porch.stay',
  'ev.intro_vestibule.1',
  'ev.box_equipment.remains',
  'ui.map_added',
  'settings.subtitles',
  'sub.caption.camera',
  'sub.caption.cassette',
];

const CANONICAL_TEXTS: Record<string, string> = {
  'battle.log.seams_kit': 'Швы поддаются скальпелю реставратора',
  'battle.pray_immune': 'Молитва не действует.',
  'battle.thick_skin': 'Толстая шкура… от отмычек не берут.',
  'battle.seams_open': 'Швы раскрыты: ЗАЩ 1.',
  'ev.intro_porch.stay': 'Нам туда. Дом ждёт.',
  'ev.box_equipment.remains': 'В ящике что-то осталось.',
  'ui.map_added': 'Карта добавлена в журнал',
  'hero.gleb.name': 'Глеб',
  'hero.lera.name': 'Лера',
  'hero.timur.name': 'Тимур',
  'hero.sonya.name': 'Соня',
  'hero.sonya.role': 'Стажёр-архивист',
  'hero.mark.name': 'Марк',
  'monster.wet_shadow.name': 'Мокрая тень',
  'monster.mold_rat.name': 'Крыса-плесень',
  'monster.rag_doll.name': 'Кукла из пакли',
  'monster.boss_butler.name': 'Дворецкий из пакли',
  'npc.figure': 'Фигура',
  'room.z3_east_hall': 'Восточный холл',
  'qte.qte_plaster': 'Успеть отойти!',
  'qte.qte_chandelier': 'Отскочить!',
  'note.note_01.title': 'Записка бригады 2004 года',
  'note.note_02.title': 'Дневник Веры Ланиной. Лист первый',
  'note.note_03.title': 'Письмо заказчика',
  'note.fresco_01.title': 'Фреска над лестницей',
  'note.fresco_02.title': 'Фреска под побелкой',
  'note.fresco_01.caption': 'Верхний слой. Темпера по влажной штукатурке.',
  'note.fresco_02.caption': 'Нижний слой. Темпера, скрыта побелкой.',
};

const REQUIRED_PLACEHOLDERS: Record<string, string[]> = {
  'item.healed': ['name', 'n'],
  'item.picked': ['name'],
  'party.active': ['id'],
  'party.wiped': ['id'],
  'save.saved': ['n'],
  'save.label': ['room', 'min'],
  'ending.time': ['min'],
  'battle.hit': ['actor', 'target', 'n'],
  'battle.heal': ['actor', 'target', 'n'],
  'battle.your': ['name'],
  'qte.instruction': ['key'],
  'ui.truth_count': ['n', 'max'],
  'ui.truth_full': ['n'],
};

const ALLOWED_PLACEHOLDERS = new Set([
  'actor',
  'target',
  'n',
  'name',
  'id',
  'room',
  'min',
  'max',
  'sec',
  'round',
  'h',
  'key',
  'total',
  'where',
  'label',
  'ms',
  'tolerance',
]);

const TEMPLATE_JUNK = [
  'Текст события',
  'О кассете',
  'Появится в полной версии',
  'Заглушка прототипа',
  'lorem ipsum',
  'TODO',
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
    for (const [key, expected] of Object.entries(CANONICAL_TEXTS)) {
      expect(t(tree, key), key).toBe(expected);
    }
  });

  it('keeps required placeholders and uses only known template variables', () => {
    for (const [key, names] of Object.entries(REQUIRED_PLACEHOLDERS)) {
      const value = t(tree, key);
      expect(value, key).not.toBe(key);
      for (const name of names) expect(value, `${key} -> {${name}}`).toContain(`{${name}}`);
    }
    for (const line of stringsOf(tree)) {
      for (const match of line.matchAll(/\{(\w+)\}/g)) {
        expect(ALLOWED_PLACEHOLDERS.has(match[1]), `unknown placeholder ${match[0]} in ${line}`).toBe(true);
      }
    }
  });

  it('has removed keys and entities of the old vertical slice', () => {
    for (const key of LEGACY_KEYS) expect(t(tree, key)).toBe(key);
    expect(t(tree, 'item.camera')).toBe('item.camera');
    expect(t(tree, 'hero.lev')).toBe('hero.lev');
  });

  it('documents E as a standalone interaction key in controls and hints', () => {
    const keys = [
      'menu.hint',
      'ui.apply_hint',
      'group_screen.hint',
      'inventory_screen.hint',
      'controls.interact',
      'controls.battle',
      'hint.ui_tut_move',
      'hint.ui_tut_interact',
      'hint.ui_tut_interact_far',
      'hint.ui_tut_doc_read',
      'hint.ui_tut_battle_basic',
      'hint.ui_tut_fresco_flash_ok',
      'hint.ui_tut_galoshes',
    ];
    for (const key of keys) {
      const value = t(tree, key);
      expect(value, key).not.toBe(key);
      expect(value, key).toMatch(/\bE\b/);
      expect(value, key).toContain('Enter');
      expect(value, key).toContain('Z');
    }
    // QTE accepts only Space/Enter: E must stay out of the QTE copy and controls.
    for (const key of ['controls.qte', 'hint.ui_tut_qte', 'hint.ui_tut_qte_fail']) {
      expect(t(tree, key), key).not.toMatch(/\bE\b/);
    }
  });

  it('keeps all strings non-empty, without banned references or untranslated English prose', () => {
    const strings = stringsOf(tree);
    expect(strings.length).toBeGreaterThan(150);
    const banned = ['sweet home', 'sweethome', 'mamiya', 'kazuo', 'ichirou', 'ichiro', 'taguchi', 'capcom', 'оригинал'];
    for (const line of strings) {
      expect(line.trim().length).toBeGreaterThan(0);
      const lower = line.toLowerCase();
      for (const word of banned) expect(lower.includes(word), `${word} in ${line}`).toBe(false);
      for (const junk of TEMPLATE_JUNK) expect(line.includes(junk), `template junk ${junk} in ${line}`).toBe(false);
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
