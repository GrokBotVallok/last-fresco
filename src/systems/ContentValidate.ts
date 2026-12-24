import { BOOT_SPRITESHEETS } from '../bootConfig';
import uiSpritesheets from '../uiSpritesheets.json';
import { cassetteHeardFlag, MAP_H, MAP_W, TILE, WORLD_SCALE } from '../core/constants';
import type { ContentDB } from '../core/ContentLoader';
import { t } from '../core/i18n';
import {
  MAP_LAYER_GROUND,
  MAP_LAYER_OBJECTS,
  MAP_LAYER_WALLS,
  MAP_WORLD_H,
  MAP_WORLD_W,
  TILESET_ASSET,
} from '../core/tilemapConfig';
import {
  BATTLE_EFFECT_CHANCE_PERCENT_MAX,
  BATTLE_EFFECT_CHANCE_PERCENT_MIN,
  type Action,
  type Condition,
  type EventDef,
  type HeroDef,
  type I18nTree,
  type ItemDef,
  type MonsterDef,
} from '../core/schemas';
import { isTileBlocked } from '../core/roomRuntime';
import { materializeTestSave, resolveEnding } from './EndingSystem';
import { analyzeRooms, validatePrototypeBfs } from './PrototypeValidator';
import * as Spec from './PrototypeSpec';
import type { ContentMode } from './PrototypeSpec';

const BANNED = [
  'sweet home',
  'sweethome',
  'mamiya',
  'kazuo',
  'ichirou',
  'ichiro',
  'taguchi',
  'tagashi',
  'capcom',
  'оригинал',
];

export const UI_KEYS = [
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
  'touch.look',
  'touch.items',
  'touch.party',
  'touch.menu',
  'touch.next',
  'touch.qte',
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
  'qte.ok',
  'qte.fail',
  'key.Space',
  'key.ArrowUp',
  'key.ArrowDown',
  'key.ArrowLeft',
  'key.ArrowRight',
  'ending.fallen',
  'ending.living',
  'ending.time',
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
];

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ValidateOptions {
  fileExists(path: string): boolean;
  /** Optional real pixel size of an image asset (PNG header / loaded texture). */
  imageSize?(path: string): { width: number; height: number } | null;
  /**
   * Optional loaded BootScene spritesheet sizes keyed by BOOT_SPRITESHEETS key.
   * When provided, every sheet must exist and slice into whole frames (#73).
   */
  spritesheetSizes?: Readonly<Record<string, ImageDimensions | null>>;
  /** Defaults to `content.manifest.mode`. */
  mode?: ContentMode;
}

export interface ValidateResult {
  mode: ContentMode;
  errors: string[];
}

/** Checks that every BootScene spritesheet slices into whole frames (#70, #73). */
export function validateSpritesheets(
  sizes: Readonly<Record<string, ImageDimensions | null>>,
): string[] {
  const errors: string[] = [];
  for (const [key, sheet] of Object.entries(BOOT_SPRITESHEETS)) {
    const size = sizes[key];
    if (!size) {
      errors.push(`spritesheet ${key} (${sheet.url}) is missing or unreadable as PNG/WebP`);
      continue;
    }
    const columns = Math.floor(size.width / sheet.frameWidth);
    const rows = Math.floor(size.height / sheet.frameHeight);
    if (
      size.width % sheet.frameWidth !== 0 ||
      size.height % sheet.frameHeight !== 0 ||
      columns < 1 ||
      rows < 1
    ) {
      errors.push(
        `spritesheet ${key} (${sheet.url}) is ${size.width}x${size.height}, ` +
          `does not slice into ${sheet.frameWidth}x${sheet.frameHeight} frames`,
      );
      continue;
    }
    const grid = (
      uiSpritesheets.sheets as Record<string, { targetColumns: number; targetRows: number }>
    )[key];
    if (!grid) continue;
    const expectedW = sheet.frameWidth * grid.targetColumns;
    const expectedH = sheet.frameHeight * grid.targetRows;
    if (size.width !== expectedW || size.height !== expectedH) {
      errors.push(
        `spritesheet ${key} (${sheet.url}) is ${size.width}x${size.height}, ` +
          `expected ${expectedW}x${expectedH} (${grid.targetColumns}x${grid.targetRows} frames)`,
      );
    }
  }
  return errors;
}

function conditionHasHeroAlive(condition: Condition): boolean {
  if ('heroAlive' in condition) return true;
  if ('anyOf' in condition) return condition.anyOf.some(conditionHasHeroAlive);
  if ('allOf' in condition) return condition.allOf.some(conditionHasHeroAlive);
  if ('not' in condition) return conditionHasHeroAlive(condition.not);
  return false;
}

function conditionsHaveHeroAlive(conditions: Condition[] | undefined): boolean {
  return (conditions ?? []).some(conditionHasHeroAlive);
}

function conditionHasFlag(condition: Condition, flag: string, negated = false): boolean {
  if (!negated && 'flag' in condition && condition.flag === flag) return true;
  if (negated && 'flagNot' in condition && condition.flagNot === flag) return true;
  if ('anyOf' in condition) return condition.anyOf.some((entry) => conditionHasFlag(entry, flag, negated));
  if ('allOf' in condition) return condition.allOf.some((entry) => conditionHasFlag(entry, flag, negated));
  if ('not' in condition) return conditionHasFlag(condition.not, flag, !negated);
  return false;
}

function walkActions(actions: Action[] | undefined, visit: (action: Action) => void): void {
  if (!actions) return;
  for (const action of actions) {
    visit(action);
    if ('qte' in action) {
      walkActions(action.qte.onPass, visit);
      walkActions(action.qte.onFail, visit);
    } else if ('if' in action) {
      walkActions(action.if.then, visit);
      walkActions(action.if.else, visit);
    }
  }
}

function eventActions(event: EventDef, visit: (action: Action) => void): void {
  walkActions(event.then, visit);
  for (const branch of event.elseIf ?? []) walkActions(branch.then, visit);
  walkActions(event.else, visit);
}

function eventConditions(event: EventDef): Condition[] {
  const out: Condition[] = [];
  for (const condition of event.if ?? []) out.push(condition);
  for (const branch of event.elseIf ?? []) {
    for (const condition of branch.if) out.push(condition);
  }
  eventActions(event, (action) => {
    if ('if' in action) for (const condition of action.if.if) out.push(condition);
  });
  return out;
}

function hasText(tree: I18nTree, key: string): boolean {
  const value = t(tree, key);
  return value !== key && value.length > 0;
}

function stringsOf(value: unknown, out: string[]): void {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const entry of value) stringsOf(entry, out);
  else if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) stringsOf(entry, out);
  }
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function heroById(content: ContentDB, id: string): HeroDef | undefined {
  return content.heroes.find((hero) => hero.id === id);
}

function itemById(content: ContentDB, id: string): ItemDef | undefined {
  return content.items.find((item) => item.id === id);
}

function monsterById(content: ContentDB, id: string): MonsterDef | undefined {
  return content.monsters.find((monster) => monster.id === id);
}

function validatePlan(content: ContentDB, fail: (message: string) => void): void {
  const plan = content.plan;
  const expectedPath = content.manifest.plan ?? content.manifest.files.plan;
  if (!plan) {
    // Generic/full content may omit the plan entirely when the manifest does not link one;
    // prototype mode requires it separately in validatePrototype. If the manifest links a
    // plan file, the loader must have produced content.plan.
    if (expectedPath) fail(`missing plan ${expectedPath}`);
    return;
  }
  // Reverse contract: a loaded plan must be declared in the manifest.
  if (!expectedPath) fail('plan is not linked from manifest');
  const inBounds = (rect: { x: number; y: number; w: number; h: number }): boolean =>
    rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= plan.width && rect.y + rect.h <= plan.height;
  const roomIds = new Set<string>();
  for (const room of plan.rooms) {
    if (roomIds.has(room.id)) fail(`duplicate plan room:${room.id}`);
    roomIds.add(room.id);
    if (!inBounds(room)) fail(`plan room ${room.id} outside plan bounds`);
    if (!hasText(content.i18n, room.labelKey)) fail(`missing text ${room.labelKey}`);
  }
  for (const room of plan.rooms) {
    if (!content.rooms.some((entry) => entry.id === room.id)) fail(`plan room ${room.id} has no content room`);
    const seen = new Set<string>();
    for (const link of room.links) {
      if (seen.has(link)) fail(`duplicate plan link ${room.id}:${link}`);
      seen.add(link);
      if (link === room.id) {
        fail(`plan link ${room.id} links to itself`);
        continue;
      }
      const target = plan.rooms.find((entry) => entry.id === link);
      if (!target) {
        fail(`plan link ${room.id}:${link} references unknown room`);
        continue;
      }
      if (!target.links.includes(room.id)) fail(`plan link ${room.id}:${link} is not symmetric`);
    }
  }
  const fogIds = new Set<string>();
  for (const fog of plan.fog) {
    if (fogIds.has(fog.id)) fail(`duplicate plan fog:${fog.id}`);
    fogIds.add(fog.id);
    if (roomIds.has(fog.id)) fail(`plan fog ${fog.id} collides with a room`);
    if (!inBounds(fog)) fail(`plan fog ${fog.id} outside plan bounds`);
    if (!hasText(content.i18n, fog.labelKey)) fail(`missing text ${fog.labelKey}`);
  }
}

function validateGeneric(content: ContentDB, opts: ValidateOptions, errors: string[]): void {
  const fail = (message: string) => errors.push(message);
  const ids = (list: { id: string }[], label: string) => {
    const seen = new Set<string>();
    for (const entry of list) {
      if (seen.has(entry.id)) fail(`duplicate ${label}:${entry.id}`);
      seen.add(entry.id);
    }
  };
  ids(content.heroes, 'hero');
  ids(content.items, 'item');
  ids(content.rooms, 'room');
  ids(content.events, 'event');
  ids(content.monsters, 'monster');
  ids(content.encounters, 'encounter');
  ids(content.notes, 'note');
  ids(content.endings, 'ending');
  ids(content.testSaves, 'test-save');

  const itemIds = new Set(content.items.map((item) => item.id));
  const eventIds = new Set(content.events.map((event) => event.id));
  const roomIds = new Set(content.rooms.map((room) => room.id));
  const monsterIds = new Set(content.monsters.map((monster) => monster.id));
  const noteIds = new Set(content.notes.map((note) => note.id));
  const heroIds = new Set(content.heroes.map((hero) => hero.id));

  const resolveItem = (item: string): boolean => itemIds.has(item) || (Spec.RESERVED_ITEMS as readonly string[]).includes(item);

  const signatures = content.heroes.map((hero) => hero.uniqueItem);
  if (new Set(signatures).size !== signatures.length) fail('heroes share a unique item');

  const checkCondition = (condition: Condition, label: string): void => {
    if ('flag' in condition || 'flagNot' in condition || 'groupHasFreeSlot' in condition) return;
    if ('hasItem' in condition) {
      if (!resolveItem(condition.hasItem.item)) fail(`${label} condition item ${condition.hasItem.item}`);
      return;
    }
    if ('groupHasItem' in condition) {
      if (!resolveItem(condition.groupHasItem)) fail(`${label} condition item ${condition.groupHasItem}`);
      return;
    }
    if ('heroAlive' in condition) {
      if (!heroIds.has(condition.heroAlive)) fail(`${label} condition hero ${condition.heroAlive}`);
      return;
    }
    if ('heroDead' in condition) {
      if (!heroIds.has(condition.heroDead)) fail(`${label} condition hero ${condition.heroDead}`);
      return;
    }
    if ('truthAtLeast' in condition || 'finalChoice' in condition) return;
    if ('cassetteHeard' in condition) {
      const cassette = content.notes.find(
        (note) => note.id === condition.cassetteHeard && note.kind === 'cassette',
      );
      if (!cassette) fail(`${label} condition cassette ${condition.cassetteHeard}`);
      return;
    }
    if ('anyOf' in condition) {
      for (const entry of condition.anyOf) checkCondition(entry, label);
      return;
    }
    if ('allOf' in condition) {
      for (const entry of condition.allOf) checkCondition(entry, label);
      return;
    }
    checkCondition(condition.not, label);
  };

  // F1 monster contracts (PLAN-NEXT §3.1): summon target and vulnerability conditions.
  for (const monster of content.monsters) {
    if (monster.summon && !monsterIds.has(monster.summon.monsterId)) {
      fail(`monster ${monster.id} summon ${monster.summon.monsterId}`);
    }
    for (const condition of monster.vulnerableAfter ?? []) {
      checkCondition(condition, `monster ${monster.id}`);
    }
  }
  // F1 item battle effect contracts (PLAN-NEXT §3.1): room gate and chance range.
  for (const item of content.items) {
    const effect = item.battleEffect;
    if (!effect) continue;
    if (effect.studioOnly !== undefined && !roomIds.has(effect.studioOnly)) {
      fail(`item ${item.id} battleEffect studioOnly ${effect.studioOnly}`);
    }
    if (
      effect.chancePercent !== undefined &&
      (effect.chancePercent < BATTLE_EFFECT_CHANCE_PERCENT_MIN ||
        effect.chancePercent > BATTLE_EFFECT_CHANCE_PERCENT_MAX)
    ) {
      fail(`item ${item.id} battleEffect chancePercent ${effect.chancePercent}`);
    }
  }

  const usedEvents = new Set<string>();
  for (const room of content.rooms) {
    if (room.onEnter) usedEvents.add(room.onEnter);
    for (const interactable of room.interactables) usedEvents.add(interactable.event);
  }
  for (const event of content.events) {
    eventActions(event, (action) => {
      if ('runEvent' in action) usedEvents.add(action.runEvent.event);
    });
  }
  for (const hero of content.heroes) {
    if (!itemIds.has(hero.uniqueItem)) fail(`hero ${hero.id} item ${hero.uniqueItem}`);
    for (const key of [hero.nameKey, hero.roleKey, hero.blurbKey]) {
      if (!hasText(content.i18n, key)) fail(`missing text ${key}`);
    }
    for (const slot of hero.startSlots ?? []) {
      if (!itemIds.has(slot)) fail(`hero ${hero.id} start slot ${slot}`);
    }
  }

  const assigned = new Map<string, string>();
  for (const group of content.manifest.groups) {
    for (const member of group.members) {
      if (!heroIds.has(member)) fail(`group member ${member}`);
      if (assigned.has(member)) fail(`hero ${member} in two groups`);
      assigned.set(member, group.id);
    }
  }
  for (const hero of content.heroes) {
    if (!assigned.has(hero.id)) fail(`hero ${hero.id} has no group`);
  }
  if (!hasText(content.i18n, content.manifest.titleKey)) fail(`missing text ${content.manifest.titleKey}`);

  const runtimeById = new Map(content.runtime.map((room) => [room.id, room]));
  const analyses = analyzeRooms(content);
  for (const room of content.rooms) {
    if (!hasText(content.i18n, room.nameKey)) fail(`missing text ${room.nameKey}`);
    if (!opts.fileExists(room.map)) fail(`missing map ${room.map}`);
    const runtime = runtimeById.get(room.id);
    const analysis = analyses.get(room.id);
    if (!runtime || !analysis) {
      fail(`runtime ${room.id}`);
      continue;
    }
    if (runtime.width !== MAP_W || runtime.height !== MAP_H) fail(`map size ${room.id} must be 30x14`);
    if (runtime.tileWidth !== TILE || runtime.tileHeight !== TILE) fail(`map ${room.id} tiles must be 16px`);
    const worldTileW = runtime.tileWidth * WORLD_SCALE;
    const worldTileH = runtime.tileHeight * WORLD_SCALE;
    if (runtime.width * worldTileW !== MAP_WORLD_W || runtime.height * worldTileH !== MAP_WORLD_H) {
      fail(`map ${room.id} world size must be ${MAP_WORLD_W}x${MAP_WORLD_H}`);
    }
    for (const layer of [MAP_LAYER_GROUND, MAP_LAYER_WALLS, MAP_LAYER_OBJECTS]) {
      if (!runtime.layers.includes(layer)) fail(`map ${room.id} missing layer ${layer}`);
    }
    if (!runtime.tileset) fail(`map ${room.id} missing tileset`);
    if (runtime.tilesetTileWidth !== runtime.tileWidth || runtime.tilesetTileHeight !== runtime.tileHeight) {
      fail(`map ${room.id} tileset tile size must be ${runtime.tileWidth}x${runtime.tileHeight}`);
    }
    if (runtime.tilesetMargin < 0 || runtime.tilesetSpacing < 0) {
      fail(`map ${room.id} tileset margin/spacing must be non-negative`);
    }
    const tilesetWorldW = runtime.tilesetTileWidth * WORLD_SCALE;
    const tilesetWorldH = runtime.tilesetTileHeight * WORLD_SCALE;
    const checkTilesetGrid = (width: number, height: number, label: string) => {
      if (runtime.tilesetMargin < 0 || runtime.tilesetSpacing < 0) return null;
      const usableW = width - runtime.tilesetMargin * 2 + runtime.tilesetSpacing;
      const stepW = tilesetWorldW + runtime.tilesetSpacing;
      const usableH = height - runtime.tilesetMargin * 2 + runtime.tilesetSpacing;
      const stepH = tilesetWorldH + runtime.tilesetSpacing;
      if (
        stepW <= 0 ||
        stepH <= 0 ||
        usableW <= 0 ||
        usableH <= 0 ||
        usableW % stepW !== 0 ||
        usableH % stepH !== 0
      ) {
        fail(
          `map ${room.id} tileset ${label} ${width}x${height} does not slice into ${tilesetWorldW}x${tilesetWorldH} tiles`,
        );
        return null;
      }
      return { columns: usableW / stepW, rows: usableH / stepH };
    };
    const declaredW = runtime.tilesetImageWidth;
    const declaredH = runtime.tilesetImageHeight;
    if (declaredW === null || declaredH === null) {
      fail(`map ${room.id} tileset image size missing`);
    } else {
      const grid = checkTilesetGrid(declaredW, declaredH, 'image');
      if (grid) {
        if (runtime.tilesetColumns !== null && runtime.tilesetColumns !== grid.columns) {
          fail(`map ${room.id} tileset columns ${runtime.tilesetColumns} must be ${grid.columns}`);
        }
        if (runtime.tilesetTileCount !== null && runtime.tilesetTileCount !== grid.columns * grid.rows) {
          fail(`map ${room.id} tileset tilecount ${runtime.tilesetTileCount} must be ${grid.columns * grid.rows}`);
        }
      }
    }
    if (opts.imageSize) {
      const actual = opts.imageSize(TILESET_ASSET);
      if (actual) {
        if (declaredW !== null && declaredH !== null && (actual.width !== declaredW || actual.height !== declaredH)) {
          fail(`map ${room.id} tileset image is ${actual.width}x${actual.height}, expected ${declaredW}x${declaredH}`);
        }
        checkTilesetGrid(actual.width, actual.height, 'asset');
      }
    }
    if (
      room.encounter &&
      room.encounter.chancePercent > 0 &&
      !content.encounters.some((entry) => entry.kind === 'random' && entry.rooms.includes(room.id))
    ) {
      fail(`room encounter ${room.id}`);
    }
    for (const condition of room.encounter?.when ?? []) checkCondition(condition, `room ${room.id}`);
    if (room.onEnter && !eventIds.has(room.onEnter)) fail(`onEnter ${room.onEnter}`);
    const names = new Set(runtime.objects.map((obj) => obj.name));
    for (const exit of room.exits) {
      if (!roomIds.has(exit.to)) fail(`exit to ${exit.to}`);
      if (!content.spawns[exit.to]?.[exit.spawn]) fail(`spawn ${exit.to}:${exit.spawn}`);
      if (!names.has(exit.object)) fail(`exit object ${room.id}:${exit.object}`);
      if (!analysis.approach.has(exit.object)) fail(`${room.id} exit ${exit.object} has no approach`);
    }
    for (const interactable of room.interactables) {
      if (!eventIds.has(interactable.event)) fail(`event ${interactable.event}`);
      if (!names.has(interactable.object)) fail(`object ${room.id}:${interactable.object}`);
      if (!analysis.approach.has(interactable.object)) fail(`${room.id} object ${interactable.object} has no approach`);
    }
    for (const [name, spawn] of Object.entries(content.spawns[room.id] ?? {})) {
      if (isTileBlocked(runtime, {}, spawn.x, spawn.y)) fail(`spawn ${room.id}:${name} blocked`);
    }
    for (const obj of runtime.objects) {
      if (obj.trigger === 'step' && runtime.blocked[obj.y]?.[obj.x]) fail(`step ${obj.name} in a wall`);
    }
  }

  const textKeys = new Set<string>(UI_KEYS);
  const checkSpeakers = opts.mode === Spec.PROTOTYPE_MODE;
  for (const event of content.events) {
    if (!usedEvents.has(event.id)) fail(`event ${event.id} is not used`);
    for (const condition of event.if ?? []) checkCondition(condition, `event ${event.id}`);
    for (const branch of event.elseIf ?? []) {
      for (const condition of branch.if) checkCondition(condition, `event ${event.id}`);
    }
    eventActions(event, (action) => {
      if ('say' in action) {
        textKeys.add(action.say.text);
        if (checkSpeakers) {
          const speaker = action.say.speaker;
          const known =
            speaker === 'narrator' ||
            speaker === '$active' ||
            heroIds.has(speaker) ||
            (speaker.startsWith('npc:') && hasText(content.i18n, `npc.${speaker.slice(4)}`)) ||
            (speaker.startsWith('monster:') && monsterIds.has(speaker.slice(8)));
          if (!known) fail(`event ${event.id} speaker ${speaker}`);
        }
      }
      if ('qte' in action) {
        textKeys.add(`qte.${action.qte.id}`);
        if (action.qte.keys.length === 0) fail(`qte ${action.qte.id} has no keys`);
      }
      if ('longAction' in action && action.longAction.labelKey) textKeys.add(action.longAction.labelKey);
      if ('giveItem' in action) {
        if (!itemIds.has(action.giveItem.item)) fail(`give ${action.giveItem.item}`);
        if (action.giveItem.room && !roomIds.has(action.giveItem.room)) fail(`give room ${action.giveItem.room}`);
      }
      if ('removeItem' in action && !resolveItem(action.removeItem.item)) {
        fail(`remove item ${action.removeItem.item}`);
      }
      if ('pickupFloor' in action && action.pickupFloor.item && !resolveItem(action.pickupFloor.item)) {
        fail(`pickup item ${action.pickupFloor.item}`);
      }
      if ('addNote' in action && !noteIds.has(action.addNote)) fail(`note ${action.addNote}`);
      if ('openNote' in action && !noteIds.has(action.openNote)) fail(`note ${action.openNote}`);
      if ('openFresco' in action) {
        const note = content.notes.find((entry) => entry.id === action.openFresco.id);
        if (!note || note.kind !== 'fresco') fail(`fresco ${action.openFresco.id}`);
      }
      if ('playCassette' in action) {
        const note = content.notes.find((entry) => entry.id === action.playCassette);
        if (!note || note.kind !== 'cassette') fail(`cassette ${action.playCassette}`);
      }
      if ('teleport' in action) {
        if (!roomIds.has(action.teleport.room)) fail(`teleport ${action.teleport.room}`);
        if (!content.spawns[action.teleport.room]?.[action.teleport.spawn]) {
          fail(`teleport spawn ${action.teleport.spawn}`);
        }
        if (action.teleport.otherSpawn && !content.spawns[action.teleport.room]?.[action.teleport.otherSpawn]) {
          fail(`teleport otherSpawn ${action.teleport.otherSpawn}`);
        }
      }
      if ('startBattle' in action) {
        const encounter = content.encounters.find((entry) => entry.id === action.startBattle.encounter);
        if (!encounter) fail(`encounter ${action.startBattle.encounter}`);
        else {
          for (const enemy of encounter.enemies) {
            if (!monsterIds.has(enemy.monsterId)) fail(`monster ${enemy.monsterId}`);
          }
        }
      }
      if ('runEvent' in action && !eventIds.has(action.runEvent.event)) {
        fail(`runEvent ${action.runEvent.event}`);
      }
      if ('if' in action) {
        for (const condition of action.if.if) checkCondition(condition, `event ${event.id}`);
      }
    });
  }

  for (const encounter of content.encounters) {
    for (const enemy of encounter.enemies) {
      if (!monsterIds.has(enemy.monsterId)) fail(`encounter ${encounter.id} monster ${enemy.monsterId}`);
    }
    for (const roomId of encounter.rooms) {
      if (!roomIds.has(roomId)) fail(`encounter ${encounter.id} room ${roomId}`);
    }
  }
  for (const note of content.notes) {
    for (const key of [note.titleKey, note.bodyKey, note.revealedKey].filter((key): key is string => !!key)) {
      textKeys.add(key);
    }
    if (note.image && !opts.fileExists(note.image)) fail(`missing ${note.image}`);
    if (note.revealedImage && !opts.fileExists(note.revealedImage)) fail(`missing ${note.revealedImage}`);
    // Conditions (`cassetteHeard`) derive the heard flag as `cassette_<id>_heard`
    // (docs/FULL-DESIGN.md §3.3), so a cassette override must match that contract.
    if (note.kind === 'cassette' && note.flagOnHeard !== undefined && note.flagOnHeard !== cassetteHeardFlag(note.id)) {
      fail(`cassette ${note.id} flagOnHeard ${note.flagOnHeard}`);
    }
  }
  for (const ending of content.endings) {
    textKeys.add(ending.titleKey);
    for (const key of ending.bodyKeys) textKeys.add(key);
  }
  for (const monster of content.monsters) textKeys.add(monster.nameKey);
  for (const item of content.items) {
    textKeys.add(item.nameKey);
    textKeys.add(item.descKey);
  }
  for (const key of textKeys) if (!hasText(content.i18n, key)) fail(`missing text ${key}`);

  const prose: string[] = [];
  stringsOf(content.i18n, prose);
  for (const line of prose) {
    const lower = line.toLowerCase();
    for (const banned of BANNED) if (lower.includes(banned)) fail(`banned text: ${banned}`);
  }

  const endingIds = new Set(content.endings.map((ending) => ending.id));
  for (const spec of content.testSaves) {
    if (!endingIds.has(spec.endingId)) fail(`test save ending ${spec.endingId}`);
    for (const id of spec.alive) if (!heroIds.has(id)) fail(`test save hero ${id}`);
    try {
      const state = materializeTestSave(content, spec);
      const ending = resolveEnding(content.endings, state);
      if (ending.id !== spec.endingId) fail(`test save ${spec.id} resolved ${ending.id}`);
    } catch (error) {
      fail(`test save ${spec.id}: ${error instanceof Error ? error.message : 'error'}`);
    }
  }
  for (const ending of content.endings) {
    if (!content.testSaves.some((spec) => spec.endingId === ending.id)) fail(`no test save for ${ending.id}`);
  }
  validatePlan(content, fail);
}

function collectSetFlags(content: ContentDB): Set<string> {
  const flags = new Set<string>();
  for (const hero of content.heroes) flags.add(`hero_${hero.id}_dead`);
  for (const event of content.events) {
    eventActions(event, (action) => {
      if ('setFlag' in action) flags.add(action.setFlag);
      if ('clearFlag' in action) flags.add(action.clearFlag);
      if ('incCounter' in action && action.incCounter.onceFlag) flags.add(action.incCounter.onceFlag);
    });
  }
  return flags;
}

function collectQtes(content: ContentDB): Map<string, Extract<Action, { qte: unknown }>['qte'][]> {
  const result = new Map<string, Extract<Action, { qte: unknown }>['qte'][]>();
  for (const event of content.events) {
    eventActions(event, (action) => {
      if (!('qte' in action)) return;
      const list = result.get(action.qte.id) ?? [];
      list.push(action.qte);
      result.set(action.qte.id, list);
    });
  }
  return result;
}

function eventHasAction(content: ContentDB, eventId: string, predicate: (action: Action) => boolean): boolean {
  const event = content.events.find((entry) => entry.id === eventId);
  if (!event) return false;
  let found = false;
  eventActions(event, (action) => {
    if (predicate(action)) found = true;
  });
  return found;
}

function eventReachesQte(content: ContentDB, roomEvents: string[], qteId: string): boolean {
  const queue = [...roomEvents];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const event = content.events.find((entry) => entry.id === id);
    if (!event) continue;
    let found = false;
    eventActions(event, (action) => {
      if ('qte' in action && action.qte.id === qteId) found = true;
      if ('runEvent' in action) queue.push(action.runEvent.event);
    });
    if (found) return true;
  }
  return false;
}

function validatePrototype(content: ContentDB, opts: ValidateOptions, errors: string[]): void {
  const fail = (message: string) => errors.push(message);

  if (content.manifest.mode !== Spec.PROTOTYPE_MODE) {
    fail('prototype: manifest.mode must be "prototype"');
  }
  if (content.manifest.startRoom !== Spec.START_ROOM) {
    fail(`prototype: startRoom must be ${Spec.START_ROOM}`);
  }

  // Manifest groups: 3+2 in group_a/group_b with their porch spawns.
  if (content.manifest.groups.length !== Spec.START_GROUPS.length) {
    fail(`prototype: expected ${Spec.START_GROUPS.length} groups`);
  }
  for (const expected of Spec.START_GROUPS) {
    const actual = content.manifest.groups.find((group) => group.id === expected.id);
    if (!actual) {
      fail(`prototype: missing group ${expected.id}`);
      continue;
    }
    if (!sameList(actual.members, expected.members)) {
      fail(`prototype: group ${expected.id} members must be [${expected.members.join(',')}]`);
    }
    if (actual.spawn !== expected.spawn) fail(`prototype: group ${expected.id} spawn must be ${expected.spawn}`);
  }

  // Entity sets, legacy id bans and canonical composition.
  const checkExactSet = (label: string, actual: string[], expected: readonly string[], allowedExtra: readonly string[] = []) => {
    const allowed = new Set<string>([...expected, ...allowedExtra]);
    for (const id of expected) if (!actual.includes(id)) fail(`prototype: missing ${label} ${id}`);
    for (const id of actual) if (!allowed.has(id)) fail(`prototype: unexpected ${label} ${id}`);
  };
  checkExactSet('hero', content.heroes.map((hero) => hero.id), Spec.HERO_IDS);
  checkExactSet('item', content.items.map((item) => item.id), Spec.PROTOTYPE_ITEMS, Spec.RESERVED_ITEMS);
  for (const reserved of Spec.RESERVED_ITEMS) {
    if (content.items.some((item) => item.id === reserved)) fail(`prototype: reserved item ${reserved} must not be in prototype content`);
  }
  checkExactSet('monster', content.monsters.map((monster) => monster.id), Spec.PROTOTYPE_MONSTERS);
  checkExactSet('encounter', content.encounters.map((entry) => entry.id), Spec.PROTOTYPE_ENCOUNTERS);
  checkExactSet('room', content.rooms.map((room) => room.id), Spec.ALL_ROOMS);
  checkExactSet('note', content.notes.map((note) => note.id), Spec.NOTE_IDS);
  checkExactSet('ending', content.endings.map((ending) => ending.id), Spec.ENDING_IDS);

  // Mansion plan (W5): manifest link, 9 Z1–Z3 rooms, symmetric links and east-wing fog.
  // PLAN §3.1 fixes the prototype manifest's top-level `plan: "content/plan.json"`;
  // the loader's `files.plan` fallback is only for older/full manifests.
  if (content.manifest.plan !== Spec.PLAN_FILE) {
    fail(`prototype: manifest.plan must be ${Spec.PLAN_FILE}`);
  }
  const plan = content.plan;
  if (!plan) {
    fail('prototype: missing plan');
  } else {
    checkExactSet(
      'plan room',
      plan.rooms.map((room) => room.id),
      Spec.PLAN_ROOM_IDS,
    );
    checkExactSet(
      'plan fog',
      plan.fog.map((fog) => fog.id),
      Spec.PLAN_FOG_IDS,
    );
    const byId = new Map(plan.rooms.map((room) => [room.id, room]));
    const reached = new Set<string>([Spec.START_ROOM]);
    const queue = [Spec.START_ROOM];
    while (queue.length > 0) {
      const id = queue.shift()!;
      for (const link of byId.get(id)?.links ?? []) {
        if (reached.has(link) || !byId.has(link)) continue;
        reached.add(link);
        queue.push(link);
      }
    }
    for (const id of Spec.PLAN_ROOM_IDS) {
      if (!reached.has(id)) fail(`prototype: plan is disconnected from ${Spec.START_ROOM}: ${id}`);
    }
  }

  for (const [heroId, uniqueItem] of Object.entries(Spec.HERO_UNIQUE_ITEMS)) {
    const hero = heroById(content, heroId);
    const item = itemById(content, uniqueItem);
    if (!hero) continue;
    if (hero.uniqueItem !== uniqueItem) fail(`prototype: hero ${heroId} uniqueItem must be ${uniqueItem}`);
    if (item && item.category !== 'unique') fail(`prototype: item ${uniqueItem} must have category unique`);
    const slots = Spec.START_SLOTS[heroId];
    if (slots) {
      for (const slot of slots) {
        if (!(hero.startSlots ?? []).includes(slot)) fail(`prototype: hero ${heroId} must start with ${slot}`);
      }
    }
  }
  for (const itemId of Spec.PROTOTYPE_ITEMS) {
    const item = itemById(content, itemId);
    if (!item) continue;
    const expected = Spec.ITEM_CATEGORIES[itemId];
    if (expected && item.category !== expected) fail(`prototype: item ${itemId} must have category ${expected}`);
  }

  // Monsters and encounters.
  const boss = monsterById(content, Spec.BOSS_MONSTER_ID);
  if (boss) {
    if (boss.boss !== true) fail('prototype: boss_butler must have boss:true');
    if (boss.kitWeak !== true) fail('prototype: boss_butler must have kitWeak:true');
    if (boss.prayImmune !== true) fail('prototype: boss_butler must have prayImmune:true');
    if (boss.pattern !== 'butler') fail('prototype: boss_butler must have pattern butler');
  }
  const bossEncounter = content.encounters.find((entry) => entry.id === Spec.BOSS_ENCOUNTER_ID);
  if (bossEncounter) {
    if (bossEncounter.noFlee !== true) fail('prototype: enc_butler must have noFlee:true');
    if (bossEncounter.kind !== 'boss') fail('prototype: enc_butler must have kind boss');
    const enemies = bossEncounter.enemies;
    if (enemies.length !== 1 || enemies[0]?.monsterId !== Spec.BOSS_MONSTER_ID || enemies[0]?.count !== 1) {
      fail('prototype: enc_butler must contain boss_butler x1');
    }
  }
  const tutorialEncounter = content.encounters.find((entry) => entry.id === Spec.TUTORIAL_ENCOUNTER_ID);
  if (tutorialEncounter) {
    if (tutorialEncounter.tutorial !== true) fail('prototype: enc_tutorial_shadow must have tutorial:true');
    if (tutorialEncounter.kind !== 'scripted') fail('prototype: enc_tutorial_shadow must have kind scripted');
    const enemies = tutorialEncounter.enemies;
    if (enemies.length !== 1 || enemies[0]?.monsterId !== 'wet_shadow' || enemies[0]?.count !== 1) {
      fail('prototype: enc_tutorial_shadow must contain wet_shadow x1');
    }
  }
  for (const [encounterId, rooms] of Object.entries(Spec.RANDOM_ENCOUNTER_ROOMS)) {
    const encounter = content.encounters.find((entry) => entry.id === encounterId);
    if (!encounter) continue;
    if (encounter.kind !== 'random') fail(`prototype: ${encounterId} must have kind random`);
    for (const room of rooms) {
      if (!encounter.rooms.includes(room)) fail(`prototype: ${encounterId} must list room ${room}`);
    }
  }

  // Rooms and map metadata: sizes/layers/tileset are checked generically; here only zones.
  for (const room of content.rooms) {
    const zone = Spec.ROOM_ZONES[room.id];
    if (room.zone && zone && room.zone !== zone) fail(`prototype: room ${room.id} zone must be ${zone}`);
  }

  // Room encounter chances and save points.
  for (const room of content.rooms) {
    const expectedChance = Spec.ROOM_ENCOUNTER_CHANCES[room.id];
    if (expectedChance !== undefined) {
      if (room.encounter?.chancePercent !== expectedChance) {
        fail(`prototype: room ${room.id} encounter chance must be ${expectedChance}`);
      }
    } else if (room.encounter && room.encounter.chancePercent > 0) {
      fail(`prototype: room ${room.id} must not have random encounters`);
    }
  }
  const checkRoomFlag = (roomId: string, flag: string, negated: boolean) => {
    const room = content.rooms.find((entry) => entry.id === roomId);
    const conditions = room?.encounter?.when ?? [];
    if (!conditions.some((condition) => conditionHasFlag(condition, flag, negated))) {
      fail(`prototype: room ${roomId} encounter must be gated by ${negated ? 'flagNot ' : ''}${flag}`);
    }
  };
  checkRoomFlag('z1_cloakroom', 'tutorial_shadow_done', false);
  checkRoomFlag('z3_dining', 'z3_chandelier_down', true);
  for (const roomId of Spec.SAVE_ROOMS) {
    const room = content.rooms.find((entry) => entry.id === roomId);
    if (room && room.savePoint !== true) fail(`prototype: room ${roomId} must be a save point`);
  }

  // Start/porch relocation contract.
  const vestibule = content.spawns.z1_vestibule;
  if (!vestibule?.entry) fail('prototype: z1_vestibule missing spawn entry');
  if (!vestibule?.entry_b) fail('prototype: z1_vestibule missing spawn entry_b');
  const porch = content.rooms.find((room) => room.id === 'z1_porch');
  const porchEvents = new Set<string>(porch?.onEnter ? [porch.onEnter] : []);
  for (const interactable of porch?.interactables ?? []) porchEvents.add(interactable.event);
  let allGroupsTeleport = false;
  for (const eventId of porchEvents) {
    if (
      eventHasAction(
        content,
        eventId,
        (action) =>
          'teleport' in action &&
          action.teleport.room === 'z1_vestibule' &&
          action.teleport.spawn === 'entry' &&
          action.teleport.groups === 'all' &&
          action.teleport.otherSpawn === 'entry_b',
      )
    ) {
      allGroupsTeleport = true;
    }
  }
  if (!allGroupsTeleport) fail('prototype: z1_porch must teleport all groups to z1_vestibule entry/entry_b');

  // Specific exits.
  const dining = content.rooms.find((room) => room.id === 'z3_dining');
  const eastExit = dining?.exits.find((exit) => exit.to === 'z3_east_hall');
  if (!eastExit) fail('prototype: z3_dining must have an exit to z3_east_hall');
  else if (eastExit.requires?.flag !== Spec.EAST_HALL_EXIT_FLAG) {
    fail(`prototype: z3_dining east exit must require ${Spec.EAST_HALL_EXIT_FLAG}`);
  }
  const eastHall = content.rooms.find((room) => room.id === 'z3_east_hall');
  const z4Exit = eastHall?.exits.find((exit) => exit.to === Spec.STUB_ROOM_ID);
  if (!z4Exit) fail('prototype: z3_east_hall must have an exit to z4_corridor');
  else if (z4Exit.requires?.flag !== Spec.EAST_LOCK_FLAG) {
    fail(`prototype: z3_east_hall east exit must require ${Spec.EAST_LOCK_FLAG}`);
  }

  // Events: canonical set.
  const eventIds = new Set(content.events.map((event) => event.id));
  for (const id of Spec.REQUIRED_EVENTS) if (!eventIds.has(id)) fail(`prototype: missing event ${id}`);
  for (const id of Spec.LEGACY_IDS.events) if (eventIds.has(id)) fail(`prototype: legacy event ${id}`);
  for (const event of content.events) {
    if (conditionsHaveHeroAlive(event.if)) {
      fail(`prototype: heroAlive condition is forbidden on the critical path (event ${event.id})`);
    }
    for (const branch of event.elseIf ?? []) {
      if (conditionsHaveHeroAlive(branch.if)) {
        fail(`prototype: heroAlive condition is forbidden on the critical path (event ${event.id})`);
      }
    }
    eventActions(event, (action) => {
      if ('if' in action && conditionsHaveHeroAlive(action.if.if)) {
        fail(`prototype: heroAlive condition is forbidden on the critical path (event ${event.id})`);
      }
    });
  }

  // Flags: every referenced flag must be set by some event/system; legacy flags are banned.
  const knownFlags = collectSetFlags(content);
  const checkFlagRef = (flag: string, label: string) => {
    if (Spec.LEGACY_FLAG_SET.has(flag)) fail(`prototype: legacy flag ${flag} (${label})`);
    else if (!knownFlags.has(flag)) fail(`prototype: unknown flag ${flag} (${label})`);
  };
  const checkConditionFlags = (condition: Condition, label: string) => {
    if ('flag' in condition) checkFlagRef(condition.flag, label);
    else if ('flagNot' in condition) checkFlagRef(condition.flagNot, label);
    else if ('anyOf' in condition) for (const entry of condition.anyOf) checkConditionFlags(entry, label);
    else if ('allOf' in condition) for (const entry of condition.allOf) checkConditionFlags(entry, label);
    else if ('not' in condition) checkConditionFlags(condition.not, label);
  };
  for (const event of content.events) {
    for (const condition of event.if ?? []) checkConditionFlags(condition, `event ${event.id}`);
    for (const branch of event.elseIf ?? []) {
      for (const condition of branch.if) checkConditionFlags(condition, `event ${event.id}`);
    }
    eventActions(event, (action) => {
      if ('if' in action) for (const condition of action.if.if) checkConditionFlags(condition, `event ${event.id}`);
    });
  }
  for (const room of content.rooms) {
    for (const condition of room.encounter?.when ?? []) checkConditionFlags(condition, `room ${room.id}`);
    for (const exit of room.exits) {
      if (exit.requires) checkFlagRef(exit.requires.flag, `exit ${room.id}:${exit.object}`);
    }
  }

  // Notes: truth documents and counters.
  for (const note of content.notes) {
    const isTruth = (Spec.TRUTH_NOTES as readonly string[]).includes(note.id);
    if (isTruth && note.truth !== 1) fail(`prototype: note ${note.id} must have truth:1`);
    if (!isTruth && note.truth === 1) fail(`prototype: note ${note.id} must not have truth:1`);
    const isFresco = (Spec.FRESCO_IDS as readonly string[]).includes(note.id);
    if (isFresco && note.kind !== 'fresco') fail(`prototype: ${note.id} must have kind fresco`);
    if (!isFresco && note.kind !== 'note') fail(`prototype: ${note.id} must have kind note`);
  }
  const flagsPerEvent = new Map<string, Set<string>>();
  const countersPerEvent = new Map<string, string[]>();
  for (const event of content.events) {
    const flags = new Set<string>();
    const counters: string[] = [];
    eventActions(event, (action) => {
      if ('setFlag' in action) flags.add(action.setFlag);
      if ('incCounter' in action) counters.push(action.incCounter.name);
    });
    flagsPerEvent.set(event.id, flags);
    countersPerEvent.set(event.id, counters);
  }
  for (const noteId of Spec.TRUTH_NOTES) {
    const recordFlag = `record_${noteId}`;
    let hasRecord = false;
    let hasCounter = false;
    let recordEvent: string | null = null;
    for (const event of content.events) {
      const flags = flagsPerEvent.get(event.id);
      if (!flags?.has(recordFlag)) continue;
      hasRecord = true;
      recordEvent = event.id;
      if ((countersPerEvent.get(event.id) ?? []).includes('truth_count')) hasCounter = true;
    }
    if (!hasRecord) fail(`prototype: no event sets ${recordFlag}`);
    else if (!hasCounter) fail(`prototype: event ${recordEvent ?? '?'} with ${recordFlag} must incCounter truth_count`);
  }
  for (const noteId of Spec.NON_TRUTH_NOTES) {
    if (knownFlags.has(`record_${noteId}`)) fail(`prototype: non-truth document ${noteId} must not set record_${noteId}`);
    const readFlag = `read_${noteId}`;
    for (const event of content.events) {
      if ((flagsPerEvent.get(event.id)?.has(readFlag) ?? false) && (countersPerEvent.get(event.id) ?? []).includes('truth_count')) {
        fail(`prototype: reading ${noteId} must not increment truth_count`);
      }
    }
  }

  // QTE contracts.
  const qtes = collectQtes(content);
  for (const [qteId, expected] of Object.entries(Spec.QTE_EXPECTED)) {
    const list = qtes.get(qteId) ?? [];
    if (list.length === 0) {
      fail(`prototype: missing qte ${qteId}`);
      continue;
    }
    for (const qte of list) {
      if (qte.windowMs !== expected.windowMs) {
        fail(`prototype: ${qteId} windowMs must be ${expected.windowMs}`);
      }
      for (const key of expected.keys) {
        if (!qte.keys.includes(key)) fail(`prototype: ${qteId} keys must include ${key}`);
      }
      let hasFailDamage = false;
      walkActions(qte.onFail, (action) => {
        if (
          'damage' in action &&
          action.damage.target === 'leader' &&
          action.damage.amount === expected.failDamage
        ) {
          hasFailDamage = true;
        }
      });
      if (!hasFailDamage) fail(`prototype: ${qteId} onFail must damage leader by ${expected.failDamage}`);
    }
  }
  const corridor = content.rooms.find((room) => room.id === 'z2_corridor');
  const corridorEvents = new Set<string>(corridor?.onEnter ? [corridor.onEnter] : []);
  for (const interactable of corridor?.interactables ?? []) corridorEvents.add(interactable.event);
  if (!eventReachesQte(content, [...corridorEvents], Spec.QTE_PLASTER)) {
    fail(`prototype: z2_corridor must trigger ${Spec.QTE_PLASTER}`);
  }

  // Long actions and priority branches.
  const service = content.events.find((event) => event.id === Spec.SERVICE_WINDOW_EVENT);
  if (service) {
    let hasClimb = false;
    eventActions(service, (action) => {
      if (!('longAction' in action)) return;
      const long = action.longAction;
      if (
        long.fastDurationMs === Spec.SERVICE_WINDOW_LONG_ACTION.fastDurationMs &&
        long.durationMs === Spec.SERVICE_WINDOW_LONG_ACTION.durationMs &&
        long.interruptOnEncounter === Spec.SERVICE_WINDOW_LONG_ACTION.interruptOnEncounter
      ) {
        hasClimb = true;
      }
    });
    if (!hasClimb) {
      fail('prototype: ev_service_window must contain longAction 4000/1200 ms with interruptOnEncounter:false');
    }
    const badCondition = eventConditions(service).some(
      (condition) =>
        ('heroAlive' in condition) ||
        ('heroDead' in condition) ||
        ('groupHasFreeSlot' in condition) ||
        conditionHasFlag(condition, 'group_b_alive', false),
    );
    if (badCondition) fail('prototype: ev_service_window must not require a specific hero or second group');
  } else {
    fail(`prototype: missing event ${Spec.SERVICE_WINDOW_EVENT}`);
  }

  const rope = content.events.find((event) => event.id === Spec.CHANDELIER_ROPE_ID);
  if (rope) {
    const durations: number[] = [];
    eventActions(rope, (action) => {
      if ('longAction' in action) durations.push(action.longAction.durationMs);
    });
    const required = [...Spec.CHANDELIER_ROPE_DURATIONS];
    for (const duration of required) {
      const index = durations.indexOf(duration);
      if (index === -1) fail(`prototype: ev_chandelier_rope must contain longAction ${duration} ms`);
      else durations.splice(index, 1);
    }
  } else {
    fail(`prototype: missing event ${Spec.CHANDELIER_ROPE_ID}`);
  }

  // Save events / objects.
  for (const eventId of Spec.SAVE_EVENTS) {
    if (!eventHasAction(content, eventId, (action) => 'openSave' in action)) {
      fail(`prototype: ${eventId} must contain openSave`);
    }
  }
  for (const [roomId, eventId, objectName] of [
    ['z1_vestibule', 'ev_save_z1', 'save_z1'],
    ['z3_parlor', 'ev_save_z3', 'save_z3'],
  ] as const) {
    const room = content.rooms.find((entry) => entry.id === roomId);
    const found = room?.interactables.some((entry) => entry.event === eventId && entry.object === objectName);
    if (!found) fail(`prototype: room ${roomId} must bind ${objectName} to ${eventId}`);
  }

  // ev_proto_end in z4_corridor.
  const stub = content.rooms.find((room) => room.id === Spec.STUB_ROOM_ID);
  if (stub?.onEnter !== Spec.PROTO_END_EVENT) fail(`prototype: z4_corridor onEnter must be ${Spec.PROTO_END_EVENT}`);
  if (!eventHasAction(content, Spec.PROTO_END_EVENT, (action) => 'prototypeEnd' in action)) {
    fail(`prototype: ${Spec.PROTO_END_EVENT} must contain prototypeEnd`);
  }
  const protoEnd = content.events.find((event) => event.id === Spec.PROTO_END_EVENT);
  if (protoEnd && !conditionsHaveFlag(protoEnd.if, Spec.PROTO_END_FLAG, true)) {
    fail(`prototype: ${Spec.PROTO_END_EVENT} must be gated by flagNot ${Spec.PROTO_END_FLAG}`);
  }
  const ending = content.endings.find((entry) => entry.id === 'ending_0');
  if (ending && ending.when.survivors !== 0) fail('prototype: ending_0 must trigger on survivors:0');
  for (const spec of content.testSaves) {
    if (spec.endingId === 'ending_0' && spec.alive.length !== 0) {
      fail('prototype: ending_0 test save must have alive: []');
    }
  }

  // UI hints and prototype assets.
  for (const hint of Spec.HINT_IDS) {
    if (!hasText(content.i18n, `hint.${hint}`)) fail(`prototype: missing hint text hint.${hint}`);
  }
  for (const asset of Spec.ASSETS) {
    if (!opts.fileExists(asset)) fail(`missing asset ${asset}`);
  }

  errors.push(...validatePrototypeBfs(content));
}

function conditionsHaveFlag(conditions: Condition[] | undefined, flag: string, negated: boolean): boolean {
  return (conditions ?? []).some((condition) => conditionHasFlag(condition, flag, negated));
}

export function validateContentDetailed(content: ContentDB, opts: ValidateOptions): ValidateResult {
  const errors: string[] = [];
  const mode: ContentMode = opts.mode ?? content.manifest.mode ?? Spec.PROTOTYPE_MODE;
  if (opts.spritesheetSizes) errors.push(...validateSpritesheets(opts.spritesheetSizes));
  validateGeneric(content, { ...opts, mode }, errors);
  if (mode === Spec.PROTOTYPE_MODE) validatePrototype(content, opts, errors);
  return { mode, errors };
}

export function validateContent(content: ContentDB, opts: ValidateOptions): string[] {
  return validateContentDetailed(content, opts).errors;
}
