import { MAP_H, MAP_W, TILE } from '../src/core/constants';
import type { ContentDB } from '../src/core/ContentLoader';
import type { MapObject, RoomRuntime } from '../src/core/roomRuntime';
import { spawnIndex } from '../src/core/roomRuntime';
import {
  DEFAULT_TILESET_MARGIN,
  DEFAULT_TILESET_SPACING,
  TILESET_COLUMNS,
  TILESET_IMAGE_HEIGHT,
  TILESET_IMAGE_WIDTH,
  TILESET_TILE_COUNT,
} from '../src/core/tilemapConfig';
import type {
  EncounterDef,
  EndingDef,
  EventDef,
  HeroDef,
  ItemDef,
  Manifest,
  MonsterDef,
  NoteDef,
  RoomDef,
  TestSaveDef,
} from '../src/core/schemas';

function tileBlocked(x: number, y: number): boolean {
  return x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1;
}

function obj(
  name: string,
  type: string,
  x: number,
  y: number,
  extra: Partial<MapObject> = {},
): MapObject {
  return { name, type, x, y, trigger: 'interact', repeat: false, ...extra };
}

function roomRuntime(id: string, objects: MapObject[]): RoomRuntime {
  const blocked = Array.from({ length: MAP_H }, (_, y) =>
    Array.from({ length: MAP_W }, (_, x) => tileBlocked(x, y)),
  );
  return {
    id,
    width: MAP_W,
    height: MAP_H,
    tileWidth: TILE,
    tileHeight: TILE,
    layers: ['ground', 'walls', 'objects'],
    tileset: 'mansion',
    tilesetTileWidth: TILE,
    tilesetTileHeight: TILE,
    tilesetMargin: DEFAULT_TILESET_MARGIN,
    tilesetSpacing: DEFAULT_TILESET_SPACING,
    tilesetImageWidth: TILESET_IMAGE_WIDTH,
    tilesetImageHeight: TILESET_IMAGE_HEIGHT,
    tilesetColumns: TILESET_COLUMNS,
    tilesetTileCount: TILESET_TILE_COUNT,
    blocked,
    objects,
  };
}

const manifest: Manifest = {
  schemaVersion: 2,
  mode: 'prototype',
  titleKey: 'game.title',
  startRoom: 'z1_porch',
  groups: [
    { id: 'group_a', members: ['gleb', 'lera', 'sonya'], spawn: 'party_a' },
    { id: 'group_b', members: ['timur', 'mark'], spawn: 'party_b' },
  ],
  files: {
    heroes: 'content/heroes.json',
    items: 'content/items.json',
    rooms: 'content/rooms.json',
    events: 'content/events.json',
    monsters: 'content/monsters.json',
    encounters: 'content/encounters.json',
    notes: 'content/notes.json',
    endings: 'content/endings.json',
    i18n: 'i18n/ru.json',
    testSaves: 'content/test-saves.json',
  },
};

const heroes: HeroDef[] = [
  {
    id: 'gleb',
    nameKey: 'hero.gleb.name',
    roleKey: 'hero.gleb.role',
    blurbKey: 'hero.gleb.blurb',
    maxHp: 44,
    atk: 8,
    def: 6,
    spd: 4,
    prayer: 3,
    uniqueItem: 'thermal_lamp',
    spriteRow: 0,
  },
  {
    id: 'lera',
    nameKey: 'hero.lera.name',
    roleKey: 'hero.lera.role',
    blurbKey: 'hero.lera.blurb',
    maxHp: 32,
    atk: 6,
    def: 9,
    spd: 5,
    prayer: 4,
    uniqueItem: 'flash_camera',
    spriteRow: 1,
  },
  {
    id: 'timur',
    nameKey: 'hero.timur.name',
    roleKey: 'hero.timur.role',
    blurbKey: 'hero.timur.blurb',
    maxHp: 36,
    atk: 11,
    def: 5,
    spd: 5,
    prayer: 4,
    uniqueItem: 'restorer_kit',
    spriteRow: 2,
  },
  {
    id: 'sonya',
    nameKey: 'hero.sonya.name',
    roleKey: 'hero.sonya.role',
    blurbKey: 'hero.sonya.blurb',
    maxHp: 26,
    atk: 8,
    def: 3,
    spd: 9,
    prayer: 5,
    uniqueItem: 'lockpicks',
    spriteRow: 3,
  },
  {
    id: 'mark',
    nameKey: 'hero.mark.name',
    roleKey: 'hero.mark.role',
    blurbKey: 'hero.mark.blurb',
    maxHp: 28,
    atk: 4,
    def: 4,
    spd: 3,
    prayer: 10,
    uniqueItem: 'dictaphone',
    spriteRow: 4,
  },
];

const items: ItemDef[] = [
  {
    id: 'thermal_lamp',
    nameKey: 'item.thermal_lamp.name',
    descKey: 'item.thermal_lamp.desc',
    icon: 0,
    category: 'unique',
    passive: { revealsWeakness: true },
  },
  {
    id: 'flash_camera',
    nameKey: 'item.flash_camera.name',
    descKey: 'item.flash_camera.desc',
    icon: 1,
    category: 'unique',
    battleEffect: { type: 'flash', targets: 'enemy' },
  },
  {
    id: 'restorer_kit',
    nameKey: 'item.restorer_kit.name',
    descKey: 'item.restorer_kit.desc',
    icon: 2,
    category: 'unique',
    battleEffect: { type: 'none' },
    passive: { kitWeakBonus: 4, opensSeams: true },
  },
  {
    id: 'lockpicks',
    nameKey: 'item.lockpicks.name',
    descKey: 'item.lockpicks.desc',
    icon: 3,
    category: 'unique',
    battleEffect: { type: 'lockDown', lockAmount: 4, targets: 'enemy' },
  },
  {
    id: 'dictaphone',
    nameKey: 'item.dictaphone.name',
    descKey: 'item.dictaphone.desc',
    icon: 4,
    category: 'unique',
    battleEffect: { type: 'dictaphone', prayerBonus: 2, targets: 'self' },
  },
  {
    id: 'medkit',
    nameKey: 'item.medkit.name',
    descKey: 'item.medkit.desc',
    icon: 5,
    category: 'normal',
    consume: true,
    battleEffect: { type: 'heal', power: 15, targets: 'ally' },
  },
  {
    id: 'galoshes',
    nameKey: 'item.galoshes.name',
    descKey: 'item.galoshes.desc',
    icon: 6,
    category: 'normal',
    battleEffect: { type: 'none' },
  },
  {
    id: 'key_parlor',
    nameKey: 'item.key_parlor.name',
    descKey: 'item.key_parlor.desc',
    icon: 7,
    category: 'story',
    consumeOnUse: true,
  },
];

const monsters: MonsterDef[] = [
  { id: 'wet_shadow', nameKey: 'monster.wet_shadow.name', hp: 12, atk: 5, def: 1, spd: 4, pattern: 'basic', ghost: true },
  { id: 'mold_rat', nameKey: 'monster.mold_rat.name', hp: 8, atk: 3, def: 0, spd: 7, pattern: 'basic', prayImmune: true },
  { id: 'rag_doll', nameKey: 'monster.rag_doll.name', hp: 18, atk: 7, def: 2, spd: 4, pattern: 'basic', kitWeak: true, prayImmune: true },
  {
    id: 'boss_butler',
    nameKey: 'monster.boss_butler.name',
    hp: 60,
    atk: 7,
    def: 2,
    spd: 4,
    boss: true,
    pattern: 'butler',
    kitWeak: true,
    prayImmune: true,
    noFlee: true,
  },
];

const encounters: EncounterDef[] = [
  {
    id: 'enc_porch_shadow',
    kind: 'random',
    rooms: ['z1_porch'],
    noFlee: false,
    weight: 3,
    enemies: [{ monsterId: 'wet_shadow', count: 1 }],
  },
  {
    id: 'enc_porch_rat',
    kind: 'random',
    rooms: ['z1_porch'],
    noFlee: false,
    weight: 3,
    enemies: [{ monsterId: 'mold_rat', count: 1 }],
  },
  {
    id: 'enc_porch_doll',
    kind: 'random',
    rooms: ['z1_porch'],
    noFlee: false,
    weight: 2,
    enemies: [{ monsterId: 'rag_doll', count: 1 }],
  },
  {
    id: 'enc_porch_pair',
    kind: 'random',
    rooms: ['z1_porch'],
    noFlee: false,
    weight: 1,
    enemies: [
      { monsterId: 'mold_rat', count: 1 },
      { monsterId: 'wet_shadow', count: 1 },
    ],
  },
  {
    id: 'enc_butler',
    kind: 'boss',
    rooms: ['z3_dining'],
    noFlee: true,
    enemies: [{ monsterId: 'boss_butler', count: 1 }],
  },
];

const rooms: RoomDef[] = [
  { id: 'z1_porch', nameKey: 'room.z1_porch', map: 'maps/z1_porch.tmj', exits: [], interactables: [] },
  { id: 'z1_vestibule', nameKey: 'room.z1_vestibule', map: 'maps/z1_vestibule.tmj', exits: [], interactables: [] },
  { id: 'z3_dining', nameKey: 'room.z3_dining', map: 'maps/z3_dining.tmj', exits: [], interactables: [] },
];

const runtime: RoomRuntime[] = [
  roomRuntime('z1_porch', [
    obj('party_a', 'spawn', 1, 1),
    obj('party_b', 'spawn', 2, 1),
    obj('from_vestibule', 'spawn', 3, 1),
  ]),
  roomRuntime('z1_vestibule', [obj('from_porch', 'spawn', 1, 1), obj('entry', 'spawn', 2, 1)]),
  roomRuntime('z3_dining', [obj('party', 'spawn', 3, 3), obj('from_east', 'spawn', 4, 3)]),
];

const events: EventDef[] = [];
const notes: NoteDef[] = [];
const endings: EndingDef[] = [
  {
    id: 'ending_0',
    titleKey: 'ending.fallen',
    bodyKeys: ['ending.fallen'],
    when: { survivors: 0 },
  },
];
const testSaves: TestSaveDef[] = [{ id: 'ending_0', endingId: 'ending_0', alive: [], flags: [] }];

const i18n = {
  game: { title: 'Test', subtitle: 'Test' },
  hero: {
    gleb: { name: 'Gleb', role: 'r', blurb: 'b' },
    lera: { name: 'Lera', role: 'r', blurb: 'b' },
    timur: { name: 'Timur', role: 'r', blurb: 'b' },
    sonya: { name: 'Sonya', role: 'r', blurb: 'b' },
    mark: { name: 'Mark', role: 'r', blurb: 'b' },
  },
  item: {
    healed: '{name}: +{n}',
    picked: 'picked',
    full: 'full',
    missing: 'missing',
    not_now: 'not now',
    empty: 'empty',
    medkit: { name: 'Medkit', desc: 'desc' },
    galoshes: { name: 'Galoshes', desc: 'desc' },
  },
  ending: { fallen: 'dead', living: 'alive', time: 'time' },
  room: { z1_porch: 'Porch', z1_vestibule: 'Vestibule', z3_dining: 'Dining' },
  menu: { empty: 'empty' },
  save: { label: '{room}', death: 'death', autosave: 'autosave', saved: 'saved' },
  party: {
    active: 'active',
    no_second: 'Вторая связка ещё не с вами.',
    wiped: 'Связка {id} погибла…',
    now: 'сейчас',
  },
  battle: { wipe: 'wipe' },
  monster: {
    wet_shadow: { name: 'Shadow' },
    mold_rat: { name: 'Rat' },
    rag_doll: { name: 'Doll' },
    boss_butler: { name: 'Butler' },
  },
};

const fixture: ContentDB = {
  manifest,
  heroes,
  items,
  rooms,
  events,
  monsters,
  encounters,
  notes,
  endings,
  i18n,
  testSaves,
  runtime,
  spawns: spawnIndex(runtime),
};

export function fixtureContent(): ContentDB {
  return fixture;
}
