import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BOOT_SPRITESHEETS } from '../../src/bootConfig';
import { TILE } from '../../src/core/constants';
import uiSpritesheets from '../../src/uiSpritesheets.json';
import type { ContentDB } from '../../src/core/ContentLoader';
import { spawnIndex, type MapObject, type RoomRuntime } from '../../src/core/roomRuntime';
import {
  DEFAULT_TILESET_MARGIN,
  DEFAULT_TILESET_SPACING,
  TILESET_COLUMNS,
  TILESET_IMAGE_HEIGHT,
  TILESET_IMAGE_WIDTH,
  TILESET_TILE_COUNT,
} from '../../src/core/tilemapConfig';
import { UI_KEYS } from '../../src/systems/ContentValidate';
import type {
  Action,
  Condition,
  EncounterDef,
  EndingDef,
  EventDef,
  HeroDef,
  I18nTree,
  ItemDef,
  MonsterDef,
  NoteDef,
  PlanDef,
  RoomDef,
} from '../../src/core/schemas';
import {
  ASSETS,
  HERO_IDS,
  HINT_IDS,
  PLAN_FILE,
  PROTOTYPE_ENCOUNTERS,
  PROTOTYPE_ITEMS,
  PROTOTYPE_MONSTERS,
  ITEM_CATEGORIES,
  START_GROUPS,
  type PrototypeHeroId,
} from '../../src/systems/PrototypeSpec';

const W = 30;
const H = 14;
const SAY = 'ev.text';

const say = (): Action => ({ say: { speaker: 'narrator', text: SAY } });
const flag = (name: string): Action => ({ setFlag: name });
const condFlag = (name: string): Condition => ({ flag: name });
const condNotFlag = (name: string): Condition => ({ flagNot: name });
const item = (name: string, scope: 'bag' | 'group' | 'any' = 'any'): Condition => ({
  hasItem: { item: name, scope },
});

interface RoomSpec {
  id: string;
  zone?: 'Z1' | 'Z2' | 'Z3' | 'Z4';
  onEnter?: string;
  savePoint?: boolean;
  encounter?: RoomDef['encounter'];
  spawns: Record<string, [number, number]>;
  exits: RoomDef['exits'];
  interactables: RoomDef['interactables'];
}

const ROOM_SPECS: RoomSpec[] = [
  {
    id: 'z1_porch',
    zone: 'Z1',
    onEnter: 'ev_intro_porch',
    spawns: { party_a: [14, 12], party_b: [15, 12] },
    exits: [],
    interactables: [{ object: 'front_door', event: 'ev_enter_house' }],
  },
  {
    id: 'z1_vestibule',
    zone: 'Z1',
    onEnter: 'ev_intro_vestibule',
    savePoint: true,
    spawns: { entry: [4, 12], entry_b: [5, 12], from_cloakroom: [1, 5], from_corridor: [28, 3] },
    exits: [
      { object: 'door_cloak', to: 'z1_cloakroom', spawn: 'from_vestibule' },
      { object: 'door_corridor', to: 'z2_corridor', spawn: 'from_vestibule', requires: { flag: 'z1_corridor_open' } },
    ],
    interactables: [
      { object: 'plan_wall', event: 'ev_plan_wall' },
      { object: 'fresco_01', event: 'ev_fresco_01' },
      { object: 'save_z1', event: 'ev_save_z1' },
      { object: 'equipment_box', event: 'ev_box_equipment' },
      { object: 'note_01', event: 'ev_note_01' },
      { object: 'door_corridor', event: 'ev_z1_corridor_door' },
    ],
  },
  {
    id: 'z1_cloakroom',
    zone: 'Z1',
    onEnter: 'ev_cloakroom_first',
    encounter: { chancePercent: 5, when: [condFlag('tutorial_shadow_done')] },
    spawns: { from_vestibule: [4, 12] },
    exits: [{ object: 'door_e', to: 'z1_vestibule', spawn: 'from_cloakroom' }],
    interactables: [
      { object: 'wardrobe', event: 'ev_cloakroom_wardrobe' },
      { object: 'mirror', event: 'ev_cloakroom_mirror' },
    ],
  },
  {
    id: 'z2_corridor',
    zone: 'Z2',
    onEnter: 'ev_z2_corridor_first',
    spawns: {
      from_vestibule: [1, 6],
      from_kitchen: [7, 9],
      from_pantry: [23, 4],
      from_parlor: [28, 6],
    },
    exits: [
      { object: 'door_w', to: 'z1_vestibule', spawn: 'from_corridor' },
      { object: 'door_kitchen', to: 'z2_kitchen', spawn: 'from_corridor' },
      { object: 'door_parlor', to: 'z3_parlor', spawn: 'from_corridor', requires: { flag: 'lock_parlor_open' } },
      {
        object: 'door_service',
        to: 'z2_pantry',
        spawn: 'from_corridor',
        requires: { flag: 'z2_pantry_to_corridor_open' },
      },
    ],
    interactables: [
      { object: 'beam', event: 'ev_z2_beam' },
      { object: 'note_02', event: 'ev_note_02' },
      { object: 'hook_spare', event: 'ev_z2_hook_spare' },
      { object: 'door_parlor', event: 'ev_z2_parlor_door' },
      { object: 'door_service', event: 'ev_z2_pantry_service_door' },
    ],
  },
  {
    id: 'z2_kitchen',
    zone: 'Z2',
    onEnter: 'ev_z2_kitchen_first',
    encounter: { chancePercent: 8 },
    spawns: { from_corridor: [7, 1], from_pantry: [28, 11] },
    exits: [
      { object: 'door_corridor', to: 'z2_corridor', spawn: 'from_kitchen' },
      { object: 'wall_kitchen', to: 'z2_pantry', spawn: 'from_kitchen', requires: { flag: 'z2_wall_found' } },
    ],
    interactables: [
      { object: 'hatch_cellar', event: 'ev_kitchen_hatch' },
      { object: 'wall_kitchen', event: 'ev_kitchen_wall' },
    ],
  },
  {
    id: 'z2_pantry',
    zone: 'Z2',
    onEnter: 'ev_z2_pantry_first',
    encounter: { chancePercent: 8 },
    spawns: { from_kitchen: [7, 12], from_corridor: [23, 1] },
    exits: [
      {
        object: 'door_corridor',
        to: 'z2_corridor',
        spawn: 'from_pantry',
        requires: { flag: 'z2_pantry_to_corridor_open' },
      },
      { object: 'door_kitchen', to: 'z2_kitchen', spawn: 'from_pantry', requires: { flag: 'z2_wall_found' } },
    ],
    interactables: [
      { object: 'pantry_key', event: 'ev_pantry_key' },
      { object: 'door_corridor', event: 'ev_pantry_exit' },
    ],
  },
  {
    id: 'z3_parlor',
    zone: 'Z3',
    onEnter: 'ev_z3_parlor_first',
    savePoint: true,
    spawns: { from_corridor: [1, 6], from_dining: [28, 6] },
    exits: [
      { object: 'door_w', to: 'z2_corridor', spawn: 'from_parlor' },
      { object: 'door_dining', to: 'z3_dining', spawn: 'from_parlor' },
    ],
    interactables: [
      { object: 'fresco_02', event: 'ev_fresco_02' },
      { object: 'box_restorer_spare', event: 'ev_box_restorer_spare' },
      { object: 'note_03', event: 'ev_note_03' },
      { object: 'save_z3', event: 'ev_save_z3' },
    ],
  },
  {
    id: 'z3_dining',
    zone: 'Z3',
    onEnter: 'ev_z3_dining_enter',
    encounter: { chancePercent: 10, when: [condNotFlag('z3_chandelier_down')] },
    spawns: { from_parlor: [1, 6], from_easthall: [28, 6] },
    exits: [
      { object: 'door_w', to: 'z3_parlor', spawn: 'from_dining' },
      { object: 'door_e', to: 'z3_east_hall', spawn: 'from_dining', requires: { flag: 'boss_butler_dead' } },
    ],
    interactables: [
      { object: 'buffet_knife', event: 'ev_kitchen_knife' },
      { object: 'chandelier_rope', event: 'ev_chandelier_rope' },
      { object: 'boss_spawn', event: 'ev_galoshes_pickup' },
      { object: 'door_e', event: 'ev_z3_to_easthall' },
    ],
  },
  {
    id: 'z3_east_hall',
    zone: 'Z3',
    onEnter: 'ev_z3_easthall_first',
    spawns: { from_dining: [1, 6], from_z4: [28, 6] },
    exits: [
      { object: 'door_w', to: 'z3_dining', spawn: 'from_easthall' },
      { object: 'door_e', to: 'z4_corridor', spawn: 'from_east_hall', requires: { flag: 'lock_east_open' } },
    ],
    interactables: [
      { object: 'service_window', event: 'ev_service_window' },
      { object: 'door_e', event: 'ev_lock_east' },
    ],
  },
  {
    id: 'z4_corridor',
    onEnter: 'ev_proto_end',
    spawns: { from_east_hall: [1, 6], from_window: [2, 6] },
    exits: [{ object: 'door_w', to: 'z3_east_hall', spawn: 'from_z4', requires: { flag: 'lock_east_open' } }],
    interactables: [],
  },
];

const CORRIDOR_OBJECTS: Record<string, [number, number]> = {
  door_w: [2, 6],
  door_kitchen: [5, 6],
  note_02: [10, 8],
  hook_spare: [6, 9],
  beam: [18, 6],
  door_service: [26, 4],
  door_parlor: [27, 6],
};

function makeRuntime(spec: RoomSpec): RoomRuntime {
  const blocked = Array.from({ length: H }, () => Array<boolean>(W).fill(false));
  for (let x = 0; x < W; x += 1) {
    blocked[0]![x] = true;
    blocked[H - 1]![x] = true;
  }
  for (let y = 0; y < H; y += 1) {
    blocked[y]![0] = true;
    blocked[y]![W - 1] = true;
  }
  if (spec.id === 'z2_corridor') {
    for (let y = 0; y < H; y += 1) blocked[y]![18] = true;
  }
  const objects: MapObject[] = [];
  for (const [name, [x, y]] of Object.entries(spec.spawns)) {
    objects.push({ name, type: 'spawn', x, y, trigger: 'interact', repeat: false });
  }
  const names: string[] = [];
  for (const exit of spec.exits) if (!names.includes(exit.object)) names.push(exit.object);
  for (const interactable of spec.interactables) {
    if (!names.includes(interactable.object)) names.push(interactable.object);
  }
  names.forEach((name, index) => {
    let x: number;
    let y: number;
    if (spec.id === 'z2_corridor' && CORRIDOR_OBJECTS[name]) {
      [x, y] = CORRIDOR_OBJECTS[name]!;
    } else {
      x = 2 + index;
      y = 2;
    }
    objects.push({ name, type: 'interact', x, y, trigger: 'interact', repeat: false });
  });
  return {
    id: spec.id,
    width: W,
    height: H,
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

function makeHeroes(): HeroDef[] {
  const stats: Record<PrototypeHeroId, { hp: number; atk: number; def: number; spd: number; prayer: number }> = {
    gleb: { hp: 44, atk: 8, def: 6, spd: 4, prayer: 3 },
    lera: { hp: 32, atk: 6, def: 9, spd: 5, prayer: 4 },
    timur: { hp: 36, atk: 11, def: 5, spd: 5, prayer: 4 },
    sonya: { hp: 26, atk: 8, def: 3, spd: 9, prayer: 5 },
    mark: { hp: 28, atk: 4, def: 4, spd: 3, prayer: 10 },
  };
  const uniques: Record<PrototypeHeroId, string> = {
    gleb: 'thermal_lamp',
    lera: 'flash_camera',
    timur: 'restorer_kit',
    sonya: 'lockpicks',
    mark: 'dictaphone',
  };
  return HERO_IDS.map((id, index) => ({
    id,
    nameKey: `hero.${id}.name`,
    roleKey: `hero.${id}.role`,
    blurbKey: `hero.${id}.blurb`,
    maxHp: stats[id].hp,
    atk: stats[id].atk,
    def: stats[id].def,
    spd: stats[id].spd,
    prayer: stats[id].prayer,
    uniqueItem: uniques[id],
    ...(id === 'gleb' ? { startSlots: ['medkit'] } : {}),
    spriteRow: index,
  }));
}

function makeItems(): ItemDef[] {
  return PROTOTYPE_ITEMS.map((id, index) => ({
    id,
    nameKey: `item.${id}.name`,
    descKey: `item.${id}.desc`,
    icon: index,
    category: ITEM_CATEGORIES[id as keyof typeof ITEM_CATEGORIES],
  }));
}

function makeMonsters(): MonsterDef[] {
  return PROTOTYPE_MONSTERS.map((id) => {
    if (id === 'wet_shadow') {
      return { id, nameKey: 'monster.wet_shadow.name', hp: 12, atk: 5, def: 1, spd: 4, ghost: true, pattern: 'basic' };
    }
    if (id === 'mold_rat') {
      return { id, nameKey: 'monster.mold_rat.name', hp: 8, atk: 3, def: 0, spd: 7, prayImmune: true, pattern: 'basic' };
    }
    if (id === 'rag_doll') {
      return {
        id,
        nameKey: 'monster.rag_doll.name',
        hp: 18,
        atk: 7,
        def: 2,
        spd: 4,
        kitWeak: true,
        prayImmune: true,
        pattern: 'basic',
      };
    }
    return {
      id,
      nameKey: 'monster.boss_butler.name',
      hp: 100,
      atk: 9,
      def: 4,
      spd: 4,
      boss: true,
      kitWeak: true,
      prayImmune: true,
      noFlee: true,
      pattern: 'butler',
    };
  });
}

function makeEncounters(): EncounterDef[] {
  return PROTOTYPE_ENCOUNTERS.map((id) => {
    if (id === 'enc_tutorial_shadow') {
      return {
        id,
        kind: 'scripted',
        rooms: ['z1_vestibule'],
        noFlee: false,
        tutorial: true,
        enemies: [{ monsterId: 'wet_shadow', count: 1 }],
      };
    }
    if (id === 'enc_butler') {
      return {
        id,
        kind: 'boss',
        rooms: ['z3_dining'],
        noFlee: true,
        enemies: [{ monsterId: 'boss_butler', count: 1 }],
      };
    }
    const rooms: Record<string, string[]> = {
      enc_z1_cloakroom: ['z1_cloakroom'],
      enc_z2_shadow: ['z2_kitchen', 'z2_pantry'],
      enc_z2_rats: ['z2_kitchen', 'z2_pantry'],
      enc_z3_doll: ['z3_dining'],
      enc_z3_pair: ['z3_dining'],
    };
    const enemies: Record<string, EncounterDef['enemies']> = {
      enc_z1_cloakroom: [{ monsterId: 'wet_shadow', count: 1 }],
      enc_z2_shadow: [{ monsterId: 'wet_shadow', count: 1 }],
      enc_z2_rats: [{ monsterId: 'mold_rat', count: 2 }],
      enc_z3_doll: [{ monsterId: 'rag_doll', count: 1 }],
      enc_z3_pair: [
        { monsterId: 'wet_shadow', count: 1 },
        { monsterId: 'rag_doll', count: 1 },
      ],
    };
    return { id, kind: 'random', rooms: rooms[id] ?? [], noFlee: false, weight: 1, enemies: enemies[id] ?? [] };
  });
}

function makeNotes(): NoteDef[] {
  return [
    {
      id: 'note_01',
      kind: 'note',
      titleKey: 'note.note_01.title',
      bodyKey: 'note.note_01.body',
      image: 'art/notes/note_01.webp',
      truth: 0,
    },
    {
      id: 'note_02',
      kind: 'note',
      titleKey: 'note.note_02.title',
      bodyKey: 'note.note_02.body',
      image: 'art/notes/note_02.webp',
      truth: 1,
    },
    {
      id: 'note_03',
      kind: 'note',
      titleKey: 'note.note_03.title',
      bodyKey: 'note.note_03.body',
      image: 'art/notes/note_03.webp',
      truth: 0,
    },
    {
      id: 'fresco_01',
      kind: 'fresco',
      titleKey: 'note.fresco_01.title',
      bodyKey: 'note.fresco_01.body',
      image: 'art/frescoes/fresco_01.webp',
      truth: 1,
    },
    {
      id: 'fresco_02',
      kind: 'fresco',
      titleKey: 'note.fresco_02.title',
      bodyKey: 'note.fresco_02.body',
      image: 'art/frescoes/fresco_02.webp',
      revealedImage: 'art/frescoes/fresco_02_revealed.webp',
      truth: 1,
    },
  ];
}

function makeEndings(): EndingDef[] {
  return [
    {
      id: 'ending_0',
      titleKey: 'ending.0.title',
      bodyKeys: ['ending.0.p1'],
      when: { survivors: 0 },
    },
  ];
}

function makePlan(): PlanDef {
  return {
    width: 300,
    height: 200,
    rooms: [
      { id: 'z1_porch', labelKey: 'room.z1_porch', x: 120, y: 150, w: 60, h: 30, links: ['z1_vestibule'] },
      {
        id: 'z1_vestibule',
        labelKey: 'room.z1_vestibule',
        x: 120,
        y: 110,
        w: 60,
        h: 30,
        links: ['z1_porch', 'z1_cloakroom', 'z2_corridor'],
      },
      { id: 'z1_cloakroom', labelKey: 'room.z1_cloakroom', x: 70, y: 110, w: 40, h: 25, links: ['z1_vestibule'] },
      {
        id: 'z2_corridor',
        labelKey: 'room.z2_corridor',
        x: 190,
        y: 110,
        w: 70,
        h: 25,
        links: ['z1_vestibule', 'z2_kitchen', 'z2_pantry', 'z3_parlor'],
      },
      { id: 'z2_kitchen', labelKey: 'room.z2_kitchen', x: 190, y: 75, w: 45, h: 25, links: ['z2_corridor', 'z2_pantry'] },
      { id: 'z2_pantry', labelKey: 'room.z2_pantry', x: 250, y: 75, w: 45, h: 25, links: ['z2_corridor', 'z2_kitchen'] },
      { id: 'z3_parlor', labelKey: 'room.z3_parlor', x: 190, y: 40, w: 50, h: 25, links: ['z2_corridor', 'z3_dining'] },
      { id: 'z3_dining', labelKey: 'room.z3_dining', x: 250, y: 40, w: 50, h: 25, links: ['z3_parlor', 'z3_east_hall'] },
      { id: 'z3_east_hall', labelKey: 'room.z3_east_hall', x: 250, y: 105, w: 45, h: 25, links: ['z3_dining'] },
    ],
    fog: [{ id: 'east_wing', labelKey: 'map.east_wing', x: 250, y: 140, w: 45, h: 40 }],
  };
}

function makeEvents(): EventDef[] {
  const qtePlaster: Action = {
    qte: {
      id: 'qte_plaster',
      keys: ['Space', 'Enter'],
      windowMs: 1500,
      onPass: [say()],
      onFail: [{ damage: { target: 'leader', amount: 6 } }, say()],
    },
  };
  const qteChandelier: Action = {
    qte: {
      id: 'qte_chandelier',
      keys: ['Space', 'Enter'],
      windowMs: 1200,
      onPass: [say()],
      onFail: [{ damage: { target: 'leader', amount: 10 } }, say()],
    },
  };
  const teleport = (room: string, spawn: string, otherSpawn?: string): Action => ({
    teleport: { room, spawn, groups: otherSpawn ? 'all' : 'active', ...(otherSpawn ? { otherSpawn } : {}) },
  });
  const run = (event: string): Action => ({ runEvent: { event } });

  return [
    {
      id: 'ev_intro_porch',
      trigger: 'enter',
      if: [condNotFlag('intro_porch_seen')],
      then: [say(), flag('intro_porch_seen')],
    },
    {
      id: 'ev_enter_house',
      trigger: 'interact',
      then: [flag('front_door_sealed'), teleport('z1_vestibule', 'entry', 'entry_b')],
    },
    {
      id: 'ev_intro_vestibule',
      trigger: 'enter',
      if: [condNotFlag('intro_vestibule_seen')],
      then: [flag('front_door_sealed'), say(), flag('intro_vestibule_seen')],
    },
    {
      id: 'ev_plan_wall',
      trigger: 'interact',
      then: [flag('map_opened'), { openMap: true }],
    },
    {
      id: 'ev_fresco_01',
      trigger: 'interact',
      if: [condNotFlag('read_fresco_01')],
      then: [
        { addNote: 'fresco_01' },
        { openFresco: { id: 'fresco_01', revealed: true } },
        flag('read_fresco_01'),
        flag('record_fresco_01'),
        { incCounter: { name: 'truth_count', by: 1, onceFlag: 'record_fresco_01' } },
        say(),
      ],
      else: [{ openFresco: { id: 'fresco_01', revealed: true } }],
    },
    {
      id: 'ev_note_01',
      trigger: 'interact',
      if: [condNotFlag('read_note_01')],
      then: [{ addNote: 'note_01' }, { openNote: 'note_01' }, flag('read_note_01'), say()],
      else: [{ openNote: 'note_01' }],
    },
    {
      id: 'ev_box_equipment',
      trigger: 'interact',
      then: [
        {
          if: {
            if: [condNotFlag('box_medkit_taken'), { groupHasFreeSlot: true }],
            then: [{ giveItem: { item: 'medkit', to: 'slot' } }, flag('box_medkit_taken'), say()],
          },
        },
        {
          if: {
            if: [condFlag('hero_gleb_dead'), condNotFlag('box_spare_taken')],
            then: [{ giveItem: { item: 'thermal_lamp_spare', to: 'bag' } }, flag('box_spare_taken'), say()],
            else: [say()],
          },
        },
      ],
    },
    { id: 'ev_save_z1', trigger: 'interact', then: [{ openSave: true }, say()] },
    { id: 'ev_save_z3', trigger: 'interact', then: [{ openSave: true }, say()] },
    {
      id: 'ev_z1_corridor_door',
      trigger: 'interact',
      if: [condFlag('read_note_01'), condNotFlag('tutorial_shadow_done')],
      then: [
        say(),
        { startBattle: { encounter: 'enc_tutorial_shadow' } },
        flag('tutorial_shadow_done'),
        flag('z1_corridor_open'),
        say(),
      ],
      elseIf: [{ if: [condNotFlag('read_note_01')], then: [say()] }],
      else: [say()],
    },
    {
      id: 'ev_cloakroom_first',
      trigger: 'enter',
      if: [condNotFlag('cloakroom_seen')],
      then: [say(), flag('cloakroom_seen')],
    },
    {
      id: 'ev_cloakroom_mirror',
      trigger: 'interact',
      then: [flag('cloakroom_mirror_seen'), say()],
    },
    { id: 'ev_cloakroom_wardrobe', trigger: 'interact', then: [say()] },
    {
      id: 'ev_z2_corridor_first',
      trigger: 'enter',
      if: [condNotFlag('z2_corridor_seen')],
      then: [
        flag('z2_corridor_seen'),
        say(),
        {
          if: {
            if: [condNotFlag('z2_plaster_trap_done')],
            then: [flag('z2_plaster_trap_done'), qtePlaster, say()],
          },
        },
      ],
    },
    {
      id: 'ev_note_02',
      trigger: 'interact',
      if: [condNotFlag('read_note_02')],
      then: [
        { addNote: 'note_02' },
        { openNote: 'note_02' },
        flag('read_note_02'),
        flag('record_note_02'),
        { incCounter: { name: 'truth_count', by: 1, onceFlag: 'record_note_02' } },
        say(),
      ],
      else: [{ openNote: 'note_02' }],
    },
    { id: 'ev_z2_beam', trigger: 'interact', then: [say()] },
    {
      id: 'ev_z2_hook_spare',
      trigger: 'interact',
      if: [condFlag('hero_sonya_dead'), condNotFlag('lockpicks_spare_taken')],
      then: [{ giveItem: { item: 'lockpicks_spare', to: 'bag' } }, flag('lockpicks_spare_taken'), say()],
      else: [say()],
    },
    {
      id: 'ev_z2_parlor_door',
      trigger: 'interact',
      if: [item('key_parlor', 'bag')],
      then: [
        { removeItem: { item: 'key_parlor', from: 'bag' } },
        flag('lock_parlor_open'),
        teleport('z3_parlor', 'from_corridor'),
        say(),
      ],
      elseIf: [
        {
          if: [{ anyOf: [item('lockpicks', 'group'), item('lockpicks_spare', 'bag')] }],
          then: [
            { longAction: { id: 'pick_parlor', durationMs: 1200 } },
            flag('lock_parlor_open'),
            teleport('z3_parlor', 'from_corridor'),
            say(),
          ],
        },
      ],
      else: [say()],
    },
    {
      id: 'ev_z2_pantry_service_door',
      trigger: 'interact',
      if: [condNotFlag('z2_pantry_to_corridor_open')],
      then: [say()],
      else: [say()],
    },
    {
      id: 'ev_z2_kitchen_first',
      trigger: 'enter',
      if: [condNotFlag('z2_kitchen_seen')],
      then: [flag('z2_kitchen_seen'), say()],
    },
    { id: 'ev_kitchen_hatch', trigger: 'interact', then: [say()] },
    {
      id: 'ev_kitchen_wall',
      trigger: 'interact',
      then: [
        {
          if: {
            if: [{ anyOf: [item('thermal_lamp', 'any'), item('thermal_lamp_spare', 'any')] }],
            then: [flag('z2_wall_found'), say()],
            else: [
              {
                if: {
                  if: [condNotFlag('z2_wall_found')],
                  then: [
                    {
                      longAction: {
                        id: 'knock_wall',
                        durationMs: 5000,
                        interruptOnEncounter: true,
                      },
                    },
                    flag('z2_wall_found'),
                    say(),
                  ],
                },
              },
            ],
          },
        },
      ],
    },
    {
      id: 'ev_z2_pantry_first',
      trigger: 'enter',
      if: [condNotFlag('z2_pantry_seen')],
      then: [flag('z2_pantry_seen'), say()],
    },
    {
      id: 'ev_pantry_key',
      trigger: 'interact',
      if: [condNotFlag('key_parlor_taken')],
      then: [{ giveItem: { item: 'key_parlor', to: 'bag' } }, flag('key_parlor_taken'), say()],
      else: [say()],
    },
    {
      id: 'ev_pantry_exit',
      trigger: 'interact',
      if: [condNotFlag('z2_pantry_to_corridor_open')],
      then: [flag('z2_pantry_to_corridor_open'), teleport('z2_corridor', 'from_pantry'), say()],
      else: [say()],
    },
    {
      id: 'ev_z3_parlor_first',
      trigger: 'enter',
      if: [condNotFlag('z3_parlor_seen')],
      then: [flag('z3_parlor_seen'), say()],
    },
    {
      id: 'ev_note_03',
      trigger: 'interact',
      if: [condNotFlag('read_note_03')],
      then: [{ addNote: 'note_03' }, { openNote: 'note_03' }, flag('read_note_03'), say()],
      else: [{ openNote: 'note_03' }],
    },
    {
      id: 'ev_fresco_02',
      trigger: 'interact',
      if: [item('flash_camera', 'group')],
      then: [
        { fx: { kind: 'flash' } },
        { openFresco: { id: 'fresco_02', revealed: true } },
        { addNote: 'fresco_02' },
        flag('read_fresco_02'),
        flag('record_fresco_02'),
        { incCounter: { name: 'truth_count', by: 1, onceFlag: 'record_fresco_02' } },
        say(),
      ],
      else: [say()],
    },
    {
      id: 'ev_box_restorer_spare',
      trigger: 'interact',
      if: [condFlag('hero_timur_dead'), condNotFlag('restorer_kit_spare_taken')],
      then: [{ giveItem: { item: 'restorer_kit_spare', to: 'bag' } }, flag('restorer_kit_spare_taken'), say()],
      else: [say()],
    },
    {
      id: 'ev_z3_dining_enter',
      trigger: 'enter',
      then: [
        {
          if: {
            if: [condNotFlag('z3_dining_seen')],
            then: [flag('z3_dining_seen'), say()],
          },
        },
        {
          if: {
            if: [condFlag('z3_chandelier_down'), condNotFlag('boss_butler_dead')],
            then: [run('ev_boss_butler_intro')],
          },
        },
      ],
    },
    {
      id: 'ev_kitchen_knife',
      trigger: 'interact',
      if: [condNotFlag('kitchen_knife_taken')],
      then: [{ giveItem: { item: 'kitchen_knife', to: 'bag' } }, flag('kitchen_knife_taken'), say()],
      else: [say()],
    },
    {
      id: 'ev_chandelier_rope',
      trigger: 'interact',
      if: [condNotFlag('z3_chandelier_down')],
      then: [
        {
          if: {
            if: [item('restorer_kit', 'any')],
            then: [
              { longAction: { id: 'cut_rope_kit', durationMs: 600 } },
              say(),
              run('ev_chandelier_qte'),
            ],
            else: [
              {
                if: {
                  if: [item('restorer_kit_spare', 'bag')],
                  then: [
                    { longAction: { id: 'cut_rope_spare', durationMs: 900 } },
                    say(),
                    run('ev_chandelier_qte'),
                  ],
                  else: [
                    {
                      if: {
                        if: [item('crowbar', 'any')],
                        then: [
                          { longAction: { id: 'cut_rope_crowbar', durationMs: 900 } },
                          say(),
                          run('ev_chandelier_qte'),
                        ],
                        else: [
                          {
                            if: {
                              if: [item('kitchen_knife', 'any')],
                              then: [
                                {
                                  longAction: {
                                    id: 'cut_rope_knife',
                                    durationMs: 4000,
                                    interruptOnEncounter: true,
                                  },
                                },
                                say(),
                                run('ev_chandelier_qte'),
                              ],
                              else: [say()],
                            },
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      ],
      else: [say()],
    },
    {
      id: 'ev_chandelier_qte',
      trigger: 'interact',
      then: [
        flag('z3_chandelier_cut'),
        flag('z3_chandelier_down'),
        qteChandelier,
        run('ev_boss_butler_intro'),
      ],
    },
    {
      id: 'ev_boss_butler_intro',
      trigger: 'interact',
      if: [condNotFlag('boss_butler_dead')],
      then: [
        {
          if: {
            if: [condNotFlag('boss_butler_intro_seen')],
            then: [say(), flag('boss_butler_intro_seen')],
            else: [say()],
          },
        },
        { startBattle: { encounter: 'enc_butler' } },
        run('ev_boss_butler_victory'),
      ],
    },
    {
      id: 'ev_boss_butler_victory',
      trigger: 'interact',
      then: [
        say(),
        flag('boss_butler_dead'),
        { giveItem: { item: 'galoshes', to: 'floor', room: 'z3_dining', x: 19, y: 10 } },
        say(),
        { autosave: true },
      ],
    },
    {
      id: 'ev_galoshes_pickup',
      trigger: 'interact',
      if: [condFlag('boss_butler_dead'), condNotFlag('galoshes_taken')],
      then: [
        { pickupFloor: { item: 'galoshes', x: 19, y: 10 } },
        flag('galoshes_taken'),
        say(),
      ],
      else: [say()],
    },
    {
      id: 'ev_z3_to_easthall',
      trigger: 'interact',
      if: [condNotFlag('boss_butler_dead')],
      then: [say()],
      else: [say()],
    },
    {
      id: 'ev_z3_easthall_first',
      trigger: 'enter',
      if: [condNotFlag('z3_easthall_seen')],
      then: [flag('z3_easthall_seen'), say()],
    },
    {
      id: 'ev_lock_east',
      trigger: 'interact',
      if: [condNotFlag('lock_east_open')],
      then: [say()],
      else: [say()],
    },
    {
      id: 'ev_service_window',
      trigger: 'interact',
      then: [
        {
          if: {
            if: [condFlag('lock_east_open')],
            then: [say()],
            else: [
              {
                longAction: {
                  id: 'climb_window',
                  durationMs: 4000,
                  fastDurationMs: 1200,
                  fastIfSecondGroupInRoom: true,
                  interruptOnEncounter: false,
                },
              },
              flag('lock_east_open'),
              flag('z3_service_window_used'),
              teleport('z4_corridor', 'from_window'),
              say(),
            ],
          },
        },
      ],
    },
    {
      id: 'ev_proto_end',
      trigger: 'enter',
      if: [condNotFlag('proto_end_seen')],
      then: [flag('proto_end_seen'), { autosave: true }, { prototypeEnd: true }],
    },
  ];
}

function buildI18n(keyGroups: string[][]): I18nTree {
  const tree: I18nTree = {};
  const groups = [...keyGroups, HINT_IDS.map((id) => `hint.${id}`)];
  for (const keys of groups) {
    for (const key of keys) {
      const parts = key.split('.');
      let current = tree;
      for (let index = 0; index < parts.length - 1; index += 1) {
        const part = parts[index]!;
        const next = current[part];
        if (!next || typeof next === 'string') {
          const created: I18nTree = {};
          current[part] = created;
          current = created;
        } else {
          current = next;
        }
      }
      current[parts[parts.length - 1]!] = `text:${key}`;
    }
  }
  return tree;
}

/** Builds an in-memory, fully valid prototype content database for validator tests. */
export function buildPrototypeContent(): ContentDB {
  const runtimes = ROOM_SPECS.map(makeRuntime);
  const spawns = spawnIndex(runtimes);
  const rooms: RoomDef[] = ROOM_SPECS.map((spec) => ({
    id: spec.id,
    nameKey: `room.${spec.id}`,
    ...(spec.zone ? { zone: spec.zone } : {}),
    map: `maps/${spec.id}.tmj`,
    ...(spec.onEnter ? { onEnter: spec.onEnter } : {}),
    ...(spec.savePoint ? { savePoint: true } : {}),
    ...(spec.encounter ? { encounter: spec.encounter } : {}),
    exits: spec.exits,
    interactables: spec.interactables,
  }));
  const heroes = makeHeroes();
  const items = makeItems();
  const monsters = makeMonsters();
  const encounters = makeEncounters();
  const notes = makeNotes();
  const endings = makeEndings();
  const events = makeEvents();

  const keys: string[] = ['game.title', SAY, 'qte.qte_plaster', 'qte.qte_chandelier', 'map.east_wing', ...UI_KEYS];
  for (const hero of heroes) keys.push(hero.nameKey, hero.roleKey, hero.blurbKey);
  for (const entry of items) keys.push(entry.nameKey, entry.descKey);
  for (const entry of monsters) keys.push(entry.nameKey);
  for (const entry of rooms) keys.push(entry.nameKey);
  for (const note of notes) {
    keys.push(note.titleKey, note.bodyKey);
    if (note.revealedKey) keys.push(note.revealedKey);
  }
  for (const ending of endings) {
    keys.push(ending.titleKey, ...ending.bodyKeys);
  }
  const i18n = buildI18n([keys]);

  return {
    manifest: {
      schemaVersion: 2,
      mode: 'prototype',
      titleKey: 'game.title',
      startRoom: 'z1_porch',
      plan: PLAN_FILE,
      groups: START_GROUPS.map((group) => ({
        id: group.id,
        members: [...group.members],
        spawn: group.spawn,
      })),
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
    },
    heroes,
    items,
    rooms,
    events,
    monsters,
    encounters,
    notes,
    endings,
    i18n,
    testSaves: [{ id: 'ending_0', endingId: 'ending_0', alive: [], flags: [] }],
    plan: makePlan(),
    runtime: runtimes,
    spawns,
  };
}

/** Structured clone of the fixture for mutation tests. */
export function clonePrototype(): ContentDB {
  return JSON.parse(JSON.stringify(buildPrototypeContent())) as ContentDB;
}

/**
 * Synthetic legacy-slice fixture: still structurally valid in `full` mode, but
 * carries old-slice ids/flags that `prototype` mode must reject. It does not
 * depend on whatever currently lives under `public/`.
 */
export function buildLegacyContent(): ContentDB {
  const db = clonePrototype();
  const mark = db.heroes.find((hero) => hero.id === 'mark');
  if (mark) mark.id = 'lev';
  for (const group of db.manifest.groups) {
    group.members = group.members.map((member) => (member === 'mark' ? 'lev' : member));
  }
  const wardrobe = db.events.find((event) => event.id === 'ev_cloakroom_wardrobe');
  if (wardrobe) {
    wardrobe.if = [{ flag: 'fresco_truth_seen' }];
    wardrobe.then = [{ setFlag: 'fresco_truth_seen' }, ...wardrobe.then];
  }
  return db;
}

function tmjOf(runtime: RoomRuntime): unknown {
  const ground: number[] = [];
  const walls: number[] = [];
  for (let y = 0; y < runtime.height; y += 1) {
    for (let x = 0; x < runtime.width; x += 1) {
      ground.push(1);
      walls.push(runtime.blocked[y]?.[x] ? 2 : 0);
    }
  }
  return {
    width: runtime.width,
    height: runtime.height,
    tilewidth: runtime.tileWidth,
    tileheight: runtime.tileHeight,
    layers: [
      { type: 'tilelayer', name: 'ground', width: runtime.width, height: runtime.height, data: ground },
      { type: 'tilelayer', name: 'walls', width: runtime.width, height: runtime.height, data: walls },
      {
        type: 'objectgroup',
        name: 'objects',
        objects: runtime.objects.map((obj) => ({
          name: obj.name,
          type: obj.type,
          x: obj.x * runtime.tileWidth,
          y: obj.y * runtime.tileHeight,
          properties: [
            { name: 'tileX', type: 'int', value: obj.x },
            { name: 'tileY', type: 'int', value: obj.y },
          ],
        })),
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: runtime.tileset ?? 'mansion',
        tilewidth: runtime.tilesetTileWidth,
        tileheight: runtime.tilesetTileHeight,
        tilecount: runtime.tilesetTileCount ?? undefined,
        columns: runtime.tilesetColumns ?? undefined,
        imagewidth: runtime.tilesetImageWidth ?? undefined,
        imageheight: runtime.tilesetImageHeight ?? undefined,
        margin: runtime.tilesetMargin,
        spacing: runtime.tilesetSpacing,
        tiles: [{ id: 1, properties: [{ name: 'collides', type: 'bool', value: true }] }],
      },
    ],
  };
}

/** Serializes the prototype fixture (content, i18n, maps, placeholder assets) into a content root. */
export function writePrototypeRoot(rootDir: string): void {
  const db = buildPrototypeContent();
  const write = (relative: string, text: string) => {
    const target = path.join(rootDir, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text, 'utf8');
  };
  const writeJson = (relative: string, value: unknown) => write(relative, JSON.stringify(value));
  writeJson('content/manifest.json', db.manifest);
  writeJson(db.manifest.files.heroes, db.heroes);
  writeJson(db.manifest.files.items, db.items);
  writeJson(db.manifest.files.rooms, db.rooms);
  writeJson(db.manifest.files.events, db.events);
  writeJson(db.manifest.files.monsters, db.monsters);
  writeJson(db.manifest.files.encounters, db.encounters);
  writeJson(db.manifest.files.notes, db.notes);
  writeJson(db.manifest.files.endings, db.endings);
  writeJson(db.manifest.files.i18n, db.i18n);
  writeJson(db.manifest.files.testSaves, db.testSaves);
  if (db.plan && db.manifest.plan) writeJson(db.manifest.plan, db.plan);
  for (const room of db.rooms) {
    const runtime = db.runtime.find((entry) => entry.id === room.id);
    if (runtime) writeJson(room.map, tmjOf(runtime));
  }
  for (const asset of ASSETS) {
    const target = path.join(rootDir, asset);
    mkdirSync(path.dirname(target), { recursive: true });
    const sheetKey = Object.entries(BOOT_SPRITESHEETS).find(([, sheet]) => sheet.url === asset)?.[0];
    if (sheetKey) {
      // Valid PNG header at the target sheet size so spritesheet slicing validation passes.
      const sheet = BOOT_SPRITESHEETS[sheetKey as keyof typeof BOOT_SPRITESHEETS];
      const grid = (uiSpritesheets.sheets as Record<string, { targetColumns: number; targetRows: number }>)[
        sheetKey
      ]!;
      const buf = Buffer.alloc(24);
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
      buf.writeUInt32BE(sheet.frameWidth * grid.targetColumns, 16);
      buf.writeUInt32BE(sheet.frameHeight * grid.targetRows, 20);
      writeFileSync(target, buf);
      continue;
    }
    writeFileSync(target, Buffer.alloc(0));
  }
}
