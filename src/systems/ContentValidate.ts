import { BOOT_SPRITESHEETS } from '../bootConfig';
import uiSpritesheets from '../uiSpritesheets.json';
import { CASSETTE_02_ID, recordFlag } from '../core/cassetteConfig';
import { cassetteHeardFlag, MAP_H, MAP_W, TILE, WORLD_SCALE } from '../core/constants';
import type { ContentDB } from '../core/ContentLoader';
import { t } from '../core/i18n';
import { QTE_BEAM_ID, QTE_GLASS_ID } from '../core/qteConfig';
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
  type EndingDef,
  type EventDef,
  type HeroDef,
  type I18nTree,
  type ItemDef,
  type MonsterDef,
} from '../core/schemas';
import { isTileBlocked } from '../core/roomRuntime';
import {
  VOICE_ACTIVE,
  VOICE_MONSTER_PREFIX,
  VOICE_NARRATOR,
  VOICE_NPC_PREFIX,
} from '../core/voiceConfig';
import {
  ENDING_3_VARIANT_FINISHED,
  ENDING_3_VARIANT_LEFT_WITH_TRUTH,
  ENDING_3_VARIANT_UNFINISHED,
  materializeTestSave,
  resolveEnding,
  resolveEndingText,
} from './EndingSystem';
import * as Full from './FullSpec';
import { validateFullBfs } from './FullValidator';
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
            speaker === VOICE_NARRATOR ||
            speaker === VOICE_ACTIVE ||
            heroIds.has(speaker) ||
            (speaker.startsWith(VOICE_NPC_PREFIX) &&
              hasText(content.i18n, `npc.${speaker.slice(VOICE_NPC_PREFIX.length)}`)) ||
            (speaker.startsWith(VOICE_MONSTER_PREFIX) &&
              monsterIds.has(speaker.slice(VOICE_MONSTER_PREFIX.length)));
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

function conditionHasHeroDead(condition: Condition): boolean {
  if ('heroDead' in condition) return true;
  if ('anyOf' in condition) return condition.anyOf.some(conditionHasHeroDead);
  if ('allOf' in condition) return condition.allOf.some(conditionHasHeroDead);
  if ('not' in condition) return conditionHasHeroDead(condition.not);
  return false;
}

function conditionsHaveHeroDead(conditions: Condition[] | undefined): boolean {
  return (conditions ?? []).some(conditionHasHeroDead);
}

function conditionHasCassetteHeard(condition: Condition, cassetteId: string): boolean {
  if ('cassetteHeard' in condition && condition.cassetteHeard === cassetteId) return true;
  if ('anyOf' in condition) return condition.anyOf.some((entry) => conditionHasCassetteHeard(entry, cassetteId));
  if ('allOf' in condition) return condition.allOf.some((entry) => conditionHasCassetteHeard(entry, cassetteId));
  if ('not' in condition) return conditionHasCassetteHeard(condition.not, cassetteId);
  return false;
}

function collectConditionItems(condition: Condition, out: Set<string>): void {
  if ('hasItem' in condition) out.add(condition.hasItem.item);
  else if ('groupHasItem' in condition) out.add(condition.groupHasItem);
  else if ('anyOf' in condition) for (const entry of condition.anyOf) collectConditionItems(entry, out);
  else if ('allOf' in condition) for (const entry of condition.allOf) collectConditionItems(entry, out);
  else if ('not' in condition) collectConditionItems(condition.not, out);
}

function collectConditionTruthAtLeast(condition: Condition, out: Set<number>): void {
  if ('truthAtLeast' in condition) out.add(condition.truthAtLeast);
  else if ('anyOf' in condition) for (const entry of condition.anyOf) collectConditionTruthAtLeast(entry, out);
  else if ('allOf' in condition) for (const entry of condition.allOf) collectConditionTruthAtLeast(entry, out);
  else if ('not' in condition) collectConditionTruthAtLeast(condition.not, out);
}

function eventItemRefs(event: EventDef): Set<string> {
  const refs = new Set<string>();
  for (const condition of eventConditions(event)) collectConditionItems(condition, refs);
  eventActions(event, (action) => {
    if ('giveItem' in action) refs.add(action.giveItem.item);
    if ('removeItem' in action) refs.add(action.removeItem.item);
    if ('pickupFloor' in action && action.pickupFloor.item) refs.add(action.pickupFloor.item);
  });
  return refs;
}

function eventHasHeroAliveConditions(event: EventDef): boolean {
  if (conditionsHaveHeroAlive(event.if)) return true;
  for (const branch of event.elseIf ?? []) if (conditionsHaveHeroAlive(branch.if)) return true;
  let found = false;
  eventActions(event, (action) => {
    if ('if' in action && conditionsHaveHeroAlive(action.if.if)) found = true;
  });
  return found;
}

function eventHasHeroDeadConditions(event: EventDef): boolean {
  if (conditionsHaveHeroDead(event.if)) return true;
  for (const branch of event.elseIf ?? []) if (conditionsHaveHeroDead(branch.if)) return true;
  let found = false;
  eventActions(event, (action) => {
    if ('if' in action && conditionsHaveHeroDead(action.if.if)) found = true;
  });
  return found;
}

function eventHasHeroSpecificConditions(event: EventDef): boolean {
  return eventHasHeroAliveConditions(event) || eventHasHeroDeadConditions(event);
}

function eventContainsQte(event: EventDef, qteId: string): boolean {
  let found = false;
  eventActions(event, (action) => {
    if ('qte' in action && action.qte.id === qteId) found = true;
  });
  return found;
}

function eventClosure(content: ContentDB, startIds: readonly string[]): Set<string> {
  const result = new Set<string>();
  const queue = [...startIds];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (result.has(id)) continue;
    result.add(id);
    const event = content.events.find((entry) => entry.id === id);
    if (!event) continue;
    eventActions(event, (action) => {
      if ('runEvent' in action) queue.push(action.runEvent.event);
    });
  }
  return result;
}

function roomEventClosure(content: ContentDB, roomId: string): Set<string> {
  const room = content.rooms.find((entry) => entry.id === roomId);
  if (!room) return new Set();
  const starts: string[] = [];
  if (room.onEnter) starts.push(room.onEnter);
  for (const interactable of room.interactables) starts.push(interactable.event);
  return eventClosure(content, starts);
}

function eventChainReachesBattle(
  content: ContentDB,
  startIds: readonly string[],
  encounterId: string,
): boolean {
  for (const id of eventClosure(content, startIds)) {
    const event = content.events.find((entry) => entry.id === id);
    if (!event) continue;
    let found = false;
    eventActions(event, (action) => {
      if ('startBattle' in action && action.startBattle.encounter === encounterId) found = true;
    });
    if (found) return true;
  }
  return false;
}

function eventChainHasTeleport(content: ContentDB, startIds: readonly string[], roomId: string): boolean {
  for (const id of eventClosure(content, startIds)) {
    const event = content.events.find((entry) => entry.id === id);
    if (!event) continue;
    let found = false;
    eventActions(event, (action) => {
      if ('teleport' in action && action.teleport.room === roomId) found = true;
    });
    if (found) return true;
  }
  return false;
}

function eventSettingFlagEvents(content: ContentDB, flag: string): EventDef[] {
  return content.events.filter((event) =>
    eventHasAction(content, event.id, (action) => 'setFlag' in action && action.setFlag === flag),
  );
}

function conditionsMentionAnyItem(conditions: Condition[], items: readonly string[]): boolean {
  const refs = new Set<string>();
  for (const condition of conditions) collectConditionItems(condition, refs);
  return items.some((item) => refs.has(item));
}

function actionsSetFlagWithoutItems(
  content: ContentDB,
  actions: Action[] | undefined,
  flag: string,
  forbidden: readonly string[],
  visited: Set<string>,
): boolean {
  if (!actions) return false;
  for (const action of actions) {
    if ('setFlag' in action && action.setFlag === flag) return true;
    if ('runEvent' in action) {
      const target = action.runEvent.event;
      if (!visited.has(target) && eventSetsFlagWithoutItems(content, target, flag, forbidden, visited)) {
        return true;
      }
    }
    if ('if' in action) {
      const blocked = conditionsMentionAnyItem(action.if.if, forbidden);
      if (!blocked && actionsSetFlagWithoutItems(content, action.if.then, flag, forbidden, visited)) {
        return true;
      }
      if (actionsSetFlagWithoutItems(content, action.if.else, flag, forbidden, visited)) return true;
    }
    if ('qte' in action) {
      if (actionsSetFlagWithoutItems(content, action.qte.onPass, flag, forbidden, visited)) return true;
      if (actionsSetFlagWithoutItems(content, action.qte.onFail, flag, forbidden, visited)) return true;
    }
  }
  return false;
}

function eventSetsFlagWithoutItems(
  content: ContentDB,
  eventId: string,
  flag: string,
  forbidden: readonly string[],
  visited: Set<string> = new Set(),
): boolean {
  if (visited.has(eventId)) return false;
  visited.add(eventId);
  const event = content.events.find((entry) => entry.id === eventId);
  if (!event) return false;
  if (!conditionsMentionAnyItem(event.if ?? [], forbidden)) {
    if (actionsSetFlagWithoutItems(content, event.then, flag, forbidden, visited)) return true;
  }
  for (const branch of event.elseIf ?? []) {
    if (!conditionsMentionAnyItem(branch.if, forbidden)) {
      if (actionsSetFlagWithoutItems(content, branch.then, flag, forbidden, visited)) return true;
    }
  }
  return actionsSetFlagWithoutItems(content, event.else, flag, forbidden, visited);
}

interface FlagBranch {
  flag: string;
  conditions: Condition[];
}

function collectFlagBranches(
  actions: Action[] | undefined,
  conditions: Condition[],
  out: FlagBranch[],
): void {
  for (const action of actions ?? []) {
    if ('setFlag' in action) out.push({ flag: action.setFlag, conditions });
    if ('if' in action) {
      collectFlagBranches(action.if.then, [...conditions, ...action.if.if], out);
      collectFlagBranches(action.if.else, conditions, out);
    }
    if ('qte' in action) {
      collectFlagBranches(action.qte.onPass, conditions, out);
      collectFlagBranches(action.qte.onFail, conditions, out);
    }
  }
}

function eventFlagBranches(event: EventDef): FlagBranch[] {
  const out: FlagBranch[] = [];
  collectFlagBranches(event.then, event.if ?? [], out);
  for (const branch of event.elseIf ?? []) collectFlagBranches(branch.then, branch.if ?? [], out);
  collectFlagBranches(event.else, [], out);
  return out;
}

function flagsSetWithBagItems(event: EventDef, requiredItems: readonly string[]): string[] {
  const out: string[] = [];
  for (const branch of eventFlagBranches(event)) {
    if (conditionsHaveHeroAlive(branch.conditions) || conditionsHaveHeroDead(branch.conditions)) continue;
    const scopes = new Set<string>();
    for (const condition of branch.conditions) {
      if ('hasItem' in condition && condition.hasItem.scope === 'bag') scopes.add(condition.hasItem.item);
    }
    if (requiredItems.every((item) => scopes.has(item))) out.push(branch.flag);
  }
  return out;
}

function sameWhen(actual: EndingDef['when'], expected: EndingDef['when']): boolean {
  const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
  for (const key of keys) {
    const left = (actual as Record<string, unknown>)[key];
    const right = (expected as Record<string, unknown>)[key];
    if (left !== right) return false;
  }
  return true;
}

function collectFullFlags(content: ContentDB): Set<string> {
  const flags = collectSetFlags(content);
  for (const note of content.notes) {
    if (note.kind !== 'cassette') continue;
    flags.add(note.flagOnHeard ?? cassetteHeardFlag(note.id));
  }
  return flags;
}

function fullRoomZone(roomId: string): Full.FullZone | undefined {
  return (Full.FULL_ROOM_ZONES as Readonly<Record<string, Full.FullZone>>)[roomId];
}

function collectPositiveFlags(condition: Condition, out: Set<string>): void {
  if ('flag' in condition) out.add(condition.flag);
  else if ('anyOf' in condition) for (const entry of condition.anyOf) collectPositiveFlags(entry, out);
  else if ('allOf' in condition) for (const entry of condition.allOf) collectPositiveFlags(entry, out);
}

function conditionHasTruthAtLeast(condition: Condition, value: number): boolean {
  if ('truthAtLeast' in condition) return condition.truthAtLeast >= value;
  if ('anyOf' in condition) return condition.anyOf.some((entry) => conditionHasTruthAtLeast(entry, value));
  if ('allOf' in condition) return condition.allOf.some((entry) => conditionHasTruthAtLeast(entry, value));
  return false;
}

function conditionHasFinalChoice(condition: Condition): boolean {
  if ('finalChoice' in condition) return true;
  if ('anyOf' in condition) return condition.anyOf.some(conditionHasFinalChoice);
  if ('allOf' in condition) return condition.allOf.some(conditionHasFinalChoice);
  if ('not' in condition) return conditionHasFinalChoice(condition.not);
  return false;
}

/** Top-level gate: positive `flag` on the branch, or a `flagNot` guard before the rest of the event. */
function eventGatesOnFlag(event: EventDef, flag: string): boolean {
  const top = event.if ?? [];
  if (top.some((condition) => conditionHasFlag(condition, flag, false))) return true;
  if (top.some((condition) => conditionHasFlag(condition, flag, true))) {
    return (event.elseIf?.length ?? 0) > 0 || (event.else?.length ?? 0) > 0;
  }
  return (event.elseIf ?? []).some((branch) =>
    branch.if.some((condition) => conditionHasFlag(condition, flag, false)),
  );
}

function validateFull(content: ContentDB, opts: ValidateOptions, errors: string[]): void {
  const fail = (message: string) => errors.push(`full: ${message}`);
  const checkExactSet = (
    label: string,
    actual: readonly string[],
    expected: readonly string[],
    allowedExtra: readonly string[] = [],
  ) => {
    const allowed = new Set<string>([...expected, ...allowedExtra]);
    for (const id of expected) if (!actual.includes(id)) fail(`missing ${label} ${id}`);
    for (const id of actual) if (!allowed.has(id)) fail(`unexpected ${label} ${id}`);
  };

  // --- Manifest, start and groups (Z1–Z3 canon preserved; docs/FULL-DESIGN.md §2.2) ---
  if (content.manifest.mode !== Spec.FULL_MODE) fail(`manifest.mode must be "${Spec.FULL_MODE}"`);
  if (content.manifest.startRoom !== Full.START_ROOM) fail(`startRoom must be ${Full.START_ROOM}`);
  if (content.manifest.plan !== Full.PLAN_FILE) fail(`manifest.plan must be ${Full.PLAN_FILE}`);
  if (content.manifest.groups.length !== Full.START_GROUPS.length) {
    fail(`expected ${Full.START_GROUPS.length} groups`);
  }
  for (const expected of Full.START_GROUPS) {
    const actual = content.manifest.groups.find((group) => group.id === expected.id);
    if (!actual) {
      fail(`missing group ${expected.id}`);
      continue;
    }
    if (!sameList(actual.members, expected.members)) {
      fail(`group ${expected.id} members must be [${expected.members.join(',')}]`);
    }
    if (actual.spawn !== expected.spawn) fail(`group ${expected.id} spawn must be ${expected.spawn}`);
  }

  // --- Exact canonical entity sets (PLAN-NEXT §3.3; FULL-DESIGN §2–§7) ---
  const qtes = collectQtes(content);
  checkExactSet('hero', content.heroes.map((hero) => hero.id), Full.HERO_IDS);
  checkExactSet('item', content.items.map((item) => item.id), Full.FULL_ITEMS);
  checkExactSet('monster', content.monsters.map((monster) => monster.id), Full.FULL_MONSTER_IDS);
  checkExactSet('encounter', content.encounters.map((entry) => entry.id), Full.FULL_ENCOUNTERS);
  checkExactSet('room', content.rooms.map((room) => room.id), Full.FULL_ROOMS);
  checkExactSet('note', content.notes.map((note) => note.id), Full.DOC_IDS);
  checkExactSet('ending', content.endings.map((ending) => ending.id), Full.ENDING_IDS);
  checkExactSet('qte', [...qtes.keys()], Object.keys(Full.FULL_QTE));
  checkExactSet('cassette', content.notes.filter((note) => note.kind === 'cassette').map((note) => note.id), Full.CASSETTE_IDS);

  // --- Rooms: zones, save points and the 22-room plan without fog ---
  for (const room of content.rooms) {
    const zone = fullRoomZone(room.id);
    if (zone && room.zone !== zone) fail(`room ${room.id} zone must be ${zone}`);
  }
  for (const roomId of Full.FULL_SAVE_ROOMS) {
    const room = content.rooms.find((entry) => entry.id === roomId);
    if (!room) continue;
    if (room.savePoint !== true) fail(`room ${roomId} must be a save point`);
    const events = roomEventClosure(content, roomId);
    const hasSave = [...events].some((eventId) =>
      eventHasAction(content, eventId, (action) => 'openSave' in action),
    );
    if (!hasSave) fail(`room ${roomId} must have an openSave event`);
  }
  const plan = content.plan;
  if (!plan) {
    fail('missing plan');
  } else {
    checkExactSet('plan room', plan.rooms.map((room) => room.id), Full.FULL_PLAN_ROOM_IDS);
    if (plan.fog.length > 0) fail('plan fog must be empty');
    const byId = new Map(plan.rooms.map((room) => [room.id, room]));
    const reached = new Set<string>([Full.START_ROOM]);
    const queue = [Full.START_ROOM];
    while (queue.length > 0) {
      const id = queue.shift()!;
      for (const link of byId.get(id)?.links ?? []) {
        if (reached.has(link) || !byId.has(link)) continue;
        reached.add(link);
        queue.push(link);
      }
    }
    for (const id of Full.FULL_PLAN_ROOM_IDS) {
      if (!reached.has(id)) fail(`plan is disconnected from ${Full.START_ROOM}: ${id}`);
    }
  }

  // --- Documents: kinds, truth flags and the truth_count contract (FULL-DESIGN §3) ---
  const truthDocs = new Set<string>(Full.TRUTH_DOCS);
  const nonTruthDocs = new Set<string>(Full.NON_TRUTH_DOCS);
  for (const note of content.notes) {
    const expectedKind = Full.DOC_KINDS[note.id];
    if (expectedKind && note.kind !== expectedKind) fail(`note ${note.id} kind must be ${expectedKind}`);
    const isTruth = truthDocs.has(note.id);
    if (isTruth && note.truth !== 1) fail(`note ${note.id} must have truth:1`);
    if (nonTruthDocs.has(note.id) && note.truth === 1) fail(`note ${note.id} must not have truth:1`);
    if (note.kind === 'cassette') {
      const heard = note.flagOnHeard ?? cassetteHeardFlag(note.id);
      if (heard !== cassetteHeardFlag(note.id)) {
        fail(`cassette ${note.id} flagOnHeard must be ${cassetteHeardFlag(note.id)}`);
      }
    }
  }
  if (Full.MAX_TRUTH_COUNT < Full.TRUTH_THRESHOLD) {
    fail(`truth_count threshold ${Full.TRUTH_THRESHOLD} is unreachable (max ${Full.MAX_TRUTH_COUNT})`);
  }
  const truthAtLeastValues = new Set<number>();
  for (const event of content.events) {
    for (const condition of eventConditions(event)) collectConditionTruthAtLeast(condition, truthAtLeastValues);
  }
  if (!truthAtLeastValues.has(Full.TRUTH_THRESHOLD)) {
    fail(`no condition uses truthAtLeast ${Full.TRUTH_THRESHOLD}`);
  }
  for (const value of truthAtLeastValues) {
    if (value > Full.MAX_TRUTH_COUNT) {
      fail(`truthAtLeast ${value} exceeds max truth_count ${Full.MAX_TRUTH_COUNT}`);
    }
  }

  const truthCounterEvents = new Map<string, Set<string>>();
  for (const event of content.events) {
    eventActions(event, (action) => {
      if (!('incCounter' in action) || action.incCounter.name !== Full.TRUTH_COUNTER) return;
      const onceFlag = action.incCounter.onceFlag;
      const docId = onceFlag ? Full.TRUTH_DOCS.find((id) => recordFlag(id) === onceFlag) : undefined;
      if (!onceFlag || !docId) {
        fail(`event ${event.id} ${Full.TRUTH_COUNTER} increment must be one-shot with record_<truth document>`);
        return;
      }
      if (action.incCounter.by !== 1) {
        fail(`event ${event.id} ${Full.TRUTH_COUNTER} increment by ${action.incCounter.by} must be 1`);
      }
      const list = truthCounterEvents.get(onceFlag) ?? new Set<string>();
      list.add(event.id);
      truthCounterEvents.set(onceFlag, list);
    });
  }
  for (const docId of Full.TRUTH_DOCS) {
    if (docId === Full.CASSETTE_IDS[0]) continue;
    const flag = recordFlag(docId);
    const setters = eventSettingFlagEvents(content, flag);
    if (setters.length === 0) {
      fail(`no event sets ${flag}`);
    } else if (!setters.some((event) => truthCounterEvents.get(flag)?.has(event.id))) {
      fail(`event ${setters[0]!.id} with ${flag} must incCounter ${Full.TRUTH_COUNTER}`);
    }
  }
  for (const docId of Full.NON_TRUTH_DOCS) {
    const flag = recordFlag(docId);
    if (eventSettingFlagEvents(content, flag).length > 0) {
      fail(`non-truth document ${docId} must not set ${flag}`);
    }
  }

  // --- Endings, final choice and test saves (FULL-DESIGN §4) ---
  const canonicalOrder = Full.ENDING_RULES.map((rule) => rule.id);
  if (!sameList(content.endings.map((ending) => ending.id), canonicalOrder)) {
    fail(`endings must follow canonical order ${canonicalOrder.join(', ')}`);
  }
  for (const rule of Full.ENDING_RULES) {
    const ending = content.endings.find((entry) => entry.id === rule.id);
    if (ending && !sameWhen(ending.when, rule.when)) {
      fail(`ending ${rule.id} when must be ${JSON.stringify(rule.when)}`);
    }
  }
  const ending3Variants = new Set<number>();
  for (const spec of content.testSaves) {
    if (spec.truthCount !== undefined && (spec.truthCount < 0 || spec.truthCount > Full.MAX_TRUTH_COUNT)) {
      fail(`test save ${spec.id} truthCount ${spec.truthCount}`);
    }
    if (spec.endingId === Full.ENDING_IDS[0] && spec.alive.length !== 0) {
      fail(`test save ${spec.id}: ${Full.ENDING_IDS[0]} must have alive: []`);
    }
    if (spec.endingId === Full.ENDING_3) {
      try {
        const state = materializeTestSave(content, spec);
        const text = resolveEndingText(state, content.endings);
        if (text.endingId === Full.ENDING_3 && text.variant !== null) ending3Variants.add(text.variant);
      } catch {
        // A broken test save is already reported by validateGeneric.
      }
    }
  }
  for (const ending of content.endings) {
    if (!content.testSaves.some((spec) => spec.endingId === ending.id)) fail(`no test save for ${ending.id}`);
  }
  for (const variant of [
    ENDING_3_VARIANT_FINISHED,
    ENDING_3_VARIANT_LEFT_WITH_TRUTH,
    ENDING_3_VARIANT_UNFINISHED,
  ]) {
    if (!ending3Variants.has(variant)) fail(`ending_3 test saves must cover text variant ${variant}`);
  }
  // --- Final choice: both actions and the truth/boss gates on the choice flow (FULL-DESIGN §4.1) ---
  const setterEvents = content.events.filter((event) =>
    eventHasAction(content, event.id, (action) => 'setFinalChoice' in action),
  );
  const finalChoices = new Set<string>();
  for (const event of setterEvents) {
    eventActions(event, (action) => {
      if ('setFinalChoice' in action) finalChoices.add(action.setFinalChoice.choice);
    });
  }
  for (const choice of Full.FINAL_CHOICES) {
    if (!finalChoices.has(choice)) fail(`missing setFinalChoice action for ${choice}`);
  }
  // The setter actions sit behind a "choice ready" flag; the final-choice event is the setter
  // events plus every event they run, and it must own both gates.
  const choiceReadyFlags = new Set<string>();
  for (const event of setterEvents) {
    for (const condition of eventConditions(event)) collectPositiveFlags(condition, choiceReadyFlags);
  }
  const finalChoiceFlow = eventClosure(content, setterEvents.map((event) => event.id));
  const isChoiceEvent = (event: EventDef): boolean =>
    eventHasAction(content, event.id, (action) => 'setFinalChoice' in action || 'ending' in action) ||
    eventFlagBranches(event).some((branch) => choiceReadyFlags.has(branch.flag)) ||
    eventConditions(event).some((condition) => conditionHasFinalChoice(condition));
  const choiceGateEvents = content.events.filter(
    (event) => finalChoiceFlow.has(event.id) && isChoiceEvent(event),
  );
  const thresholdGate = choiceGateEvents.some(
    (event) =>
      (eventHasAction(content, event.id, (action) => 'setFinalChoice' in action) &&
        eventConditions(event).some((condition) => conditionHasTruthAtLeast(condition, Full.TRUTH_THRESHOLD))) ||
      eventFlagBranches(event).some(
        (branch) =>
          choiceReadyFlags.has(branch.flag) &&
          branch.conditions.some((condition) => conditionHasTruthAtLeast(condition, Full.TRUTH_THRESHOLD)),
      ),
  );
  if (!thresholdGate) fail(`final choice must be gated by truthAtLeast ${Full.TRUTH_THRESHOLD}`);
  const severskyGate = choiceGateEvents.some((event) => eventGatesOnFlag(event, Full.SEVERSKY_DEAD_FLAG));
  if (!severskyGate) fail(`final choice must be gated by ${Full.SEVERSKY_DEAD_FLAG}`);

  // --- Items: categories, keys and battle effects (FULL-DESIGN §7) ---
  for (const item of content.items) {
    const category = Full.FULL_ITEM_CATEGORIES[item.id];
    if (category && item.category !== category) fail(`item ${item.id} category must be ${category}`);
  }
  for (const keyItem of Full.CONSUMABLE_KEY_ITEMS) {
    const item = itemById(content, keyItem);
    if (item && item.consumeOnUse !== true) fail(`item ${keyItem} must have consumeOnUse:true`);
  }
  const dictaphoneSpare = itemById(content, Full.DICTAPHONE_SPARE_ID);
  if (dictaphoneSpare) {
    const effect = dictaphoneSpare.battleEffect;
    if (!effect || effect.type !== 'dictaphone') {
      fail(`item ${Full.DICTAPHONE_SPARE_ID} battleEffect must be dictaphone`);
    } else {
      if (effect.prayerBonus !== Full.DICTAPHONE_SPARE_PRAYER) {
        fail(`item ${Full.DICTAPHONE_SPARE_ID} prayerBonus must be ${Full.DICTAPHONE_SPARE_PRAYER}`);
      }
      if (effect.studioOnly !== Full.STUDIO_ROOM) {
        fail(`item ${Full.DICTAPHONE_SPARE_ID} studioOnly must be ${Full.STUDIO_ROOM}`);
      }
    }
  }
  const flashSpare = itemById(content, Full.FLASH_CAMERA_SPARE_ID);
  if (flashSpare) {
    const effect = flashSpare.battleEffect;
    if (!effect || effect.type !== 'flash') {
      fail(`item ${Full.FLASH_CAMERA_SPARE_ID} battleEffect must be flash`);
    } else if (effect.chancePercent !== Full.FLASH_SPARE_CHANCE_PERCENT) {
      fail(`item ${Full.FLASH_CAMERA_SPARE_ID} chancePercent must be ${Full.FLASH_SPARE_CHANCE_PERCENT}`);
    }
  }

  // --- Enemies and bosses (FULL-DESIGN §6) ---
  const fullFlags = collectFullFlags(content);
  for (const monster of content.monsters) {
    const stats = Full.FULL_MONSTER_STATS[monster.id];
    if (stats) {
      for (const key of ['hp', 'atk', 'def', 'spd'] as const) {
        if (monster[key] !== stats[key]) fail(`monster ${monster.id} ${key} must be ${stats[key]}`);
      }
    }
    const traits = Full.FULL_MONSTER_TRAITS[monster.id];
    if (traits) {
      if (traits.kitWeak !== undefined && monster.kitWeak !== traits.kitWeak) {
        fail(`monster ${monster.id} kitWeak must be ${traits.kitWeak}`);
      }
      if (traits.prayImmune !== undefined && monster.prayImmune !== traits.prayImmune) {
        fail(`monster ${monster.id} prayImmune must be ${traits.prayImmune}`);
      }
      if (traits.noFlee !== undefined && monster.noFlee !== traits.noFlee) {
        fail(`monster ${monster.id} noFlee must be ${traits.noFlee}`);
      }
      if (traits.fog !== undefined && monster.fog !== traits.fog) {
        fail(`monster ${monster.id} fog must be ${traits.fog}`);
      }
    }
    if ((Full.FULL_BOSSES as readonly string[]).includes(monster.id)) {
      if (monster.boss !== true) fail(`monster ${monster.id} must have boss:true`);
      if (monster.noFlee !== true) fail(`monster ${monster.id} must have noFlee:true`);
      const pattern = Full.BOSS_PATTERNS[monster.id];
      if (pattern && monster.pattern !== pattern) fail(`monster ${monster.id} pattern must be ${pattern}`);
      const deadFlag = Full.bossDeadFlag(monster.id);
      if (!fullFlags.has(deadFlag)) fail(`monster ${monster.id} must set ${deadFlag}`);
    }
  }
  for (const [bossId, reward] of Object.entries(Full.BOSS_REWARDS)) {
    const kills = eventSettingFlagEvents(content, Full.bossDeadFlag(bossId));
    if (kills.length === 0) {
      fail(`no event sets ${Full.bossDeadFlag(bossId)}`);
    } else if (
      !kills.some((event) =>
        eventHasAction(content, event.id, (action) => 'giveItem' in action && action.giveItem.item === reward),
      )
    ) {
      fail(`boss ${bossId} victory must award ${reward}`);
    }
  }

  // --- boss_seversky: phases, fog, summon and both vulnerability branches (FULL-DESIGN §6.2, §8) ---
  const seversky = monsterById(content, Full.SEVERSKY_ID);
  if (seversky) {
    if (seversky.fog !== true) fail('monster boss_seversky must have fog:true');
    if (
      !seversky.summon ||
      seversky.summon.monsterId !== Full.SEVERSKY_SUMMON_ID ||
      seversky.summon.count !== 'aliveMinusOne'
    ) {
      fail(`monster boss_seversky summon must be ${Full.SEVERSKY_SUMMON_ID} aliveMinusOne`);
    }
    const vulnerableAfter = seversky.vulnerableAfter ?? [];
    if (!vulnerableAfter.some((condition) => conditionHasFlag(condition, Full.READ_FRESCO_07, false))) {
      fail(`monster boss_seversky vulnerability must include flag ${Full.READ_FRESCO_07}`);
    }
    if (!vulnerableAfter.some((condition) => conditionHasCassetteHeard(condition, Full.CASSETTE_IDS[0]!))) {
      fail(`monster boss_seversky vulnerability must include cassetteHeard ${Full.CASSETTE_IDS[0]}`);
    }
  }
  const frescoBranchEvents = content.events.filter(
    (event) =>
      eventHasAction(content, event.id, (action) => 'setFlag' in action && action.setFlag === Full.READ_FRESCO_07) &&
      eventHasAction(
        content,
        event.id,
        (action) =>
          ('addNote' in action && action.addNote === Full.FRESCO_07) ||
          ('openFresco' in action && action.openFresco.id === Full.FRESCO_07),
      ),
  );
  const frescoReachable = frescoBranchEvents.some((event) => {
    const refs = eventItemRefs(event);
    const usesFlash = refs.has(Full.FLASH_CAMERA_ID) || refs.has(Full.FLASH_CAMERA_SPARE_ID);
    return usesFlash && !eventHasHeroSpecificConditions(event);
  });
  if (!frescoReachable) {
    fail(`boss_seversky ${Full.FRESCO_07} branch must be reachable without a specific hero (flash_camera or flash_camera_spare)`);
  }
  const studioEvents = [...roomEventClosure(content, Full.STUDIO_ROOM)]
    .map((id) => content.events.find((event) => event.id === id))
    .filter((event): event is EventDef => event !== undefined);
  const givesCassette = studioEvents.some(
    (event) =>
      eventHasAction(content, event.id, (action) => 'giveItem' in action && action.giveItem.item === Full.CASSETTE_IDS[0]) &&
      !eventHasHeroSpecificConditions(event),
  );
  if (!givesCassette) fail(`room ${Full.STUDIO_ROOM} must let any hero pick up ${Full.CASSETTE_IDS[0]}`);
  const playsCassette = studioEvents.some(
    (event) =>
      eventHasAction(content, event.id, (action) => 'playCassette' in action && action.playCassette === Full.CASSETTE_IDS[0]) &&
      !eventHasHeroSpecificConditions(event),
  );
  if (!playsCassette) {
    fail(`room ${Full.STUDIO_ROOM} must let any hero play ${Full.CASSETTE_IDS[0]} (dictaphone_spare is always available)`);
  }
  const givesRecorder = studioEvents.some(
    (event) =>
      eventHasAction(
        content,
        event.id,
        (action) => 'giveItem' in action && action.giveItem.item === Full.DICTAPHONE_SPARE_ID,
      ) && !eventHasHeroSpecificConditions(event),
  );
  if (!givesRecorder) fail(`room ${Full.STUDIO_ROOM} must provide ${Full.DICTAPHONE_SPARE_ID} to any hero`);

  // --- Encounters: bosses, mandatory noFlee fights and Z8 with no random encounters ---
  for (const [encounterId, monsterId] of Object.entries(Full.BOSS_ENCOUNTERS)) {
    const encounter = content.encounters.find((entry) => entry.id === encounterId);
    if (!encounter) continue;
    if (encounter.kind !== 'boss') fail(`encounter ${encounterId} must have kind boss`);
    if (encounter.noFlee !== true) fail(`encounter ${encounterId} must have noFlee:true`);
    const enemies = encounter.enemies;
    if (enemies.length !== 1 || enemies[0]?.monsterId !== monsterId || enemies[0]?.count !== 1) {
      fail(`encounter ${encounterId} must contain ${monsterId} x1`);
    }
  }
  for (const encounterId of Full.MANDATORY_ENCOUNTERS) {
    const encounter = content.encounters.find((entry) => entry.id === encounterId);
    if (encounter && encounter.noFlee !== true) fail(`encounter ${encounterId} must have noFlee:true`);
  }
  const tutorialEncounter = content.encounters.find((entry) => entry.id === Full.TUTORIAL_ENCOUNTER_ID);
  if (tutorialEncounter) {
    if (tutorialEncounter.kind !== 'scripted' || tutorialEncounter.tutorial !== true) {
      fail(`encounter ${Full.TUTORIAL_ENCOUNTER_ID} must be a tutorial scripted encounter`);
    }
  }
  const scarecrowEncounter = content.encounters.find((entry) => entry.id === Full.SCARECROW_ENCOUNTER_ID);
  if (
    scarecrowEncounter &&
    !scarecrowEncounter.enemies.some((enemy) => enemy.monsterId === Full.GARDEN_SCARECROW_MONSTER)
  ) {
    fail(`encounter ${Full.SCARECROW_ENCOUNTER_ID} must contain ${Full.GARDEN_SCARECROW_MONSTER}`);
  }
  for (const encounter of content.encounters) {
    if (encounter.kind !== 'random') continue;
    for (const roomId of encounter.rooms) {
      if (fullRoomZone(roomId) === 'Z8') fail(`random encounter ${encounter.id} must not list Z8 room ${roomId}`);
    }
  }
  for (const room of content.rooms) {
    if (fullRoomZone(room.id) === 'Z8' && (room.encounter?.chancePercent ?? 0) > 0) {
      fail(`room ${room.id} must have no random encounters in Z8`);
    }
  }

  // --- QTE: parameters, zones and the mandatory fight after qte_glass (FULL-DESIGN §6.3, §8) ---
  for (const [qteId, expected] of Object.entries(Full.FULL_QTE)) {
    const list = qtes.get(qteId) ?? [];
    if (list.length === 0) {
      fail(`missing qte ${qteId}`);
      continue;
    }
    for (const qte of list) {
      if (qte.windowMs !== expected.windowMs) fail(`${qteId} windowMs must be ${expected.windowMs}`);
      for (const key of expected.keys) {
        if (!qte.keys.includes(key)) fail(`${qteId} keys must include ${key}`);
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
      if (!hasFailDamage) fail(`${qteId} onFail must damage leader by ${expected.failDamage}`);
    }
  }
  if (!eventReachesQte(content, [...roomEventClosure(content, Full.QTE_GLASS_ROOM)], QTE_GLASS_ID)) {
    fail(`${Full.QTE_GLASS_ROOM} must trigger ${QTE_GLASS_ID}`);
  }
  if (!eventReachesQte(content, [...roomEventClosure(content, Full.QTE_BEAM_ROOM)], QTE_BEAM_ID)) {
    fail(`${Full.QTE_BEAM_ROOM} must trigger ${QTE_BEAM_ID}`);
  }
  const qteGlassEvents = content.events.filter((event) => eventContainsQte(event, QTE_GLASS_ID));
  for (const qteEvent of qteGlassEvents) {
    const callers = content.events
      .filter((event) =>
        eventHasAction(content, event.id, (action) => 'runEvent' in action && action.runEvent.event === qteEvent.id),
      )
      .map((event) => event.id);
    if (callers.length === 0) {
      if (!eventChainReachesBattle(content, [qteEvent.id], Full.SCARECROW_ENCOUNTER_ID)) {
        fail(`${QTE_GLASS_ID} must trigger the mandatory ${Full.SCARECROW_ENCOUNTER_ID} battle`);
      }
      continue;
    }
    for (const callerId of callers) {
      if (!eventChainReachesBattle(content, [callerId], Full.SCARECROW_ENCOUNTER_ID)) {
        fail(`event ${callerId} running ${QTE_GLASS_ID} must trigger the mandatory ${Full.SCARECROW_ENCOUNTER_ID} battle`);
      }
    }
  }

  // --- Z5/Z7 doors without lockpicks (FULL-DESIGN §8, §8.1) ---
  const gardenOpeners = eventSettingFlagEvents(content, Full.LOCK_FLAGS.garden);
  if (gardenOpeners.length === 0) {
    fail(`no event opens ${Full.LOCK_FLAGS.garden}`);
  } else {
    for (const event of gardenOpeners) {
      if ((Full.LOCKPICKS_ITEMS as readonly string[]).some((item) => eventItemRefs(event).has(item))) {
        fail(`event ${event.id} must not open ${Full.LOCK_FLAGS.garden} with lockpicks`);
      }
    }
    if (
      !gardenOpeners.some(
        (event) => !eventHasHeroSpecificConditions(event) && eventItemRefs(event).size === 0,
      )
    ) {
      fail(`z5 door (${Full.LOCK_FLAGS.garden}) needs a solo path without items (greenhouse glass)`);
    }
    if (
      !gardenOpeners.some(
        (event) =>
          eventItemRefs(event).has(Full.CROWBAR_ITEM) && eventHasHeroAliveConditions(event),
      )
    ) {
      fail(`z5 crowbar path (${Full.CROWBAR_ITEM}) must require two living heroes`);
    }
  }
  const cellarOpeners = eventSettingFlagEvents(content, Full.LOCK_FLAGS.cellar);
  if (cellarOpeners.length === 0) {
    fail(`no event opens ${Full.LOCK_FLAGS.cellar}`);
  } else {
    for (const event of cellarOpeners) {
      if ((Full.LOCKPICKS_ITEMS as readonly string[]).some((item) => eventItemRefs(event).has(item))) {
        fail(`event ${event.id} must not open ${Full.LOCK_FLAGS.cellar} with lockpicks`);
      }
    }
    const codePath = cellarOpeners.some((event) =>
      eventConditions(event).some((condition) => conditionHasCassetteHeard(condition, CASSETTE_02_ID)),
    );
    if (!codePath) fail(`${Full.LOCK_FLAGS.cellar} must open from ${CASSETTE_02_ID} (cassetteHeard)`);
  }

  // --- Z7 coal chute and Z8 ceiling collapses never block the retreat (FULL-DESIGN §8) ---
  const coalEvents = content.events.filter((event) =>
    eventHasAction(
      content,
      event.id,
      (action) => 'startBattle' in action && action.startBattle.encounter === Full.COAL_CHUTE.encounter,
    ),
  );
  if (coalEvents.length === 0) {
    fail(`missing coal chute battle ${Full.COAL_CHUTE.encounter}`);
  }
  for (const event of coalEvents) {
    if ((Full.LOCKPICKS_ITEMS as readonly string[]).some((item) => eventItemRefs(event).has(item))) {
      fail(`event ${event.id} must not depend on lockpicks (coal chute)`);
    }
    if (eventHasHeroSpecificConditions(event)) {
      fail(`event ${event.id} must be available to any living hero (coal chute)`);
    }
  }
  if (
    cellarOpeners.length > 0 &&
    !cellarOpeners.some((event) => eventChainReachesBattle(content, [event.id], Full.COAL_CHUTE.encounter))
  ) {
    fail(`${Full.COAL_CHUTE.entryRoom} hatch must keep the coal chute fallback (${Full.COAL_CHUTE.encounter})`);
  }
  if (
    coalEvents.length > 0 &&
    !coalEvents.some((event) => eventChainHasTeleport(content, [event.id], Full.COAL_CHUTE.room))
  ) {
    fail(`coal chute must return to ${Full.COAL_CHUTE.room}`);
  }
  for (const roomId of Full.COLLAPSE_ROOMS) {
    const room = content.rooms.find((entry) => entry.id === roomId);
    if (!room) continue;
    if (!room.exits.some((exit) => exit.requires === undefined)) {
      fail(`room ${roomId} must keep an exit without requirements (ceiling collapse never seals the retreat)`);
    }
  }

  // --- Door/key contract (FULL-DESIGN §8.1) ---
  const requireExitFlag = (roomId: string, to: string, flag: string, label: string) => {
    const room = content.rooms.find((entry) => entry.id === roomId);
    const exit = room?.exits.find((entry) => entry.to === to);
    if (!exit) fail(`${label}: room ${roomId} must have an exit to ${to}`);
    else if (exit.requires?.flag !== flag) fail(`${label}: exit ${roomId}->${to} must require ${flag}`);
  };
  const requireFreeExit = (roomId: string, to: string, label: string) => {
    const room = content.rooms.find((entry) => entry.id === roomId);
    const exit = room?.exits.find((entry) => entry.to === to);
    if (!exit) fail(`${label}: room ${roomId} must have an exit to ${to}`);
    else if (exit.requires !== undefined) fail(`${label}: exit ${roomId}->${to} must not require a flag`);
  };
  for (const exit of Full.FULL_LOCKED_EXITS) requireExitFlag(exit.room, exit.to, exit.flag, exit.label);
  for (const exit of Full.FULL_OPEN_RETREATS) requireFreeExit(exit.room, exit.to, exit.label);

  const towerOpeners = eventSettingFlagEvents(content, Full.LOCK_FLAGS.tower);
  if (towerOpeners.length === 0) {
    fail(`no event opens ${Full.LOCK_FLAGS.tower}`);
  } else if (
    !towerOpeners.some(
      (event) =>
        eventItemRefs(event).has(Full.KEY_TOWER_ITEM) &&
        eventHasAction(content, event.id, (action) => 'removeItem' in action && action.removeItem.item === Full.KEY_TOWER_ITEM),
    )
  ) {
    fail(`${Full.LOCK_FLAGS.tower} must open with ${Full.KEY_TOWER_ITEM} and consume it`);
  }
  const hallOpeners = eventSettingFlagEvents(content, Full.LOCK_FLAGS.hall);
  if (hallOpeners.length === 0) {
    fail(`no event opens ${Full.LOCK_FLAGS.hall}`);
  } else if (
    !hallOpeners.some((event) => {
      const refs = eventItemRefs(event);
      const removes = new Set<string>();
      eventActions(event, (action) => {
        if ('removeItem' in action) removes.add(action.removeItem.item);
      });
      return (
        refs.has(Full.KEY_HALL_1_ITEM) &&
        refs.has(Full.KEY_HALL_2_ITEM) &&
        removes.has(Full.KEY_HALL_1_ITEM) &&
        removes.has(Full.KEY_HALL_2_ITEM)
      );
    })
  ) {
    fail(`${Full.LOCK_FLAGS.hall} must require ${Full.KEY_HALL_1_ITEM} and ${Full.KEY_HALL_2_ITEM} and consume both`);
  }
  const keyHall2Events = content.events.filter((event) =>
    eventHasAction(content, event.id, (action) => 'giveItem' in action && action.giveItem.item === Full.KEY_HALL_2_ITEM),
  );
  if (keyHall2Events.length === 0) {
    fail(`no event gives ${Full.KEY_HALL_2_ITEM}`);
  } else if (!keyHall2Events.some((event) => !eventHasHeroSpecificConditions(event))) {
    fail(`${Full.KEY_HALL_2_ITEM} must be obtainable without a specific hero`);
  }

  // --- Z6 repaint, Z5 pump rhythm and Z8 projector (FULL-DESIGN §5.1–5.3) ---
  const repaintActions: Array<{ event: EventDef; repaint: { layer: string; state: string } }> = [];
  for (const event of content.events) {
    eventActions(event, (action) => {
      if ('repaint' in action) repaintActions.push({ event, repaint: action.repaint });
    });
  }
  for (const entry of repaintActions) {
    if (entry.repaint.layer !== Full.REPAINT.layer) {
      fail(`event ${entry.event.id} repaint layer must be ${Full.REPAINT.layer}`);
    }
    if (entry.repaint.state !== Full.REPAINT.shifted && entry.repaint.state !== Full.REPAINT.revealed) {
      fail(`event ${entry.event.id} repaint state must be ${Full.REPAINT.shifted} or ${Full.REPAINT.revealed}`);
    }
  }
  const repaintRoomEvents = roomEventClosure(content, Full.REPAINT.room);
  if (
    !repaintActions.some(
      (entry) => entry.repaint.state === Full.REPAINT.shifted && repaintRoomEvents.has(entry.event.id),
    )
  ) {
    fail(`room ${Full.REPAINT.room} must trigger ${Full.REPAINT.layer} ${Full.REPAINT.shifted}`);
  }
  const revealActions = repaintActions.filter((entry) => entry.repaint.state === Full.REPAINT.revealed);
  if (revealActions.length === 0) {
    fail(`missing ${Full.REPAINT.layer} ${Full.REPAINT.revealed} action`);
  } else if (
    !revealActions.some((entry) => {
      const refs = eventItemRefs(entry.event);
      return refs.has(Full.FLASH_CAMERA_ID) || refs.has(Full.FLASH_CAMERA_SPARE_ID);
    })
  ) {
    fail(`repaint reveal must be triggered by ${Full.FLASH_CAMERA_ID} or ${Full.FLASH_CAMERA_SPARE_ID}`);
  }
  const repaintRoom = content.rooms.find((room) => room.id === Full.REPAINT.room);
  if (repaintRoom && !repaintRoom.exits.some((exit) => exit.requires === undefined)) {
    fail(`room ${Full.REPAINT.room} must keep an exit without requirements`);
  }

  const pumpEvents = [...roomEventClosure(content, Full.RHYTHM.room)];
  if (pumpEvents.length === 0) {
    fail(`room ${Full.RHYTHM.room} has no events`);
  } else {
    if (
      !pumpEvents.some((eventId) =>
        eventSetsFlagWithoutItems(content, eventId, Full.RHYTHM.solvedFlag, Full.RHYTHM.optionalPlayers),
      )
    ) {
      fail(`room ${Full.RHYTHM.room} must allow solving the pump rhythm without dictaphone`);
    }
    const usesRecorder = pumpEvents.some((eventId) => {
      const event = content.events.find((entry) => entry.id === eventId);
      if (!event) return false;
      const refs = eventItemRefs(event);
      return (Full.RHYTHM.optionalPlayers as readonly string[]).some((item) => refs.has(item));
    });
    if (!usesRecorder) {
      fail(`room ${Full.RHYTHM.room} pump must accept a dictaphone recording`);
    }
  }

  const galleryEvents = roomEventClosure(content, Full.PROJECTOR.room);
  const nicheFlags = new Set<string>();
  for (const eventId of galleryEvents) {
    const event = content.events.find((entry) => entry.id === eventId);
    if (!event) continue;
    for (const flag of flagsSetWithBagItems(event, Full.PROJECTOR.items)) nicheFlags.add(flag);
  }
  if (nicheFlags.size === 0) {
    fail(`projector in ${Full.PROJECTOR.room} must require ${Full.PROJECTOR.items.join(' + ')} and set a niche flag`);
  } else if (
    ![...nicheFlags].some((flag) =>
      content.events.some(
        (event) =>
          eventHasAction(
            content,
            event.id,
            (action) =>
              ('addNote' in action && action.addNote === Full.PROJECTOR.document) ||
              ('openNote' in action && action.openNote === Full.PROJECTOR.document),
          ) &&
          eventConditions(event).some(
            (condition) => conditionHasFlag(condition, flag, false) || conditionHasFlag(condition, flag, true),
          ),
      ),
    )
  ) {
    fail(`projector niche flag must gate ${Full.PROJECTOR.document}`);
  }

  // --- Goal flags and assets (PLAN-NEXT §3.3; FULL-DESIGN §10.2) ---
  for (const flag of Full.GOAL_FLAGS) {
    if (!fullFlags.has(flag)) fail(`goal flag ${flag} is never set`);
  }
  for (const asset of Full.ASSETS) {
    if (!opts.fileExists(asset)) fail(`missing asset ${asset}`);
  }

  // --- BFS/fixed point over all 31 living-hero subsets on the 22 rooms (F8, #111) ---
  errors.push(...validateFullBfs(content));
}

export function validateContentDetailed(content: ContentDB, opts: ValidateOptions): ValidateResult {
  const errors: string[] = [];
  const mode: ContentMode = opts.mode ?? content.manifest.mode ?? Spec.PROTOTYPE_MODE;
  if (opts.spritesheetSizes) errors.push(...validateSpritesheets(opts.spritesheetSizes));
  validateGeneric(content, { ...opts, mode }, errors);
  if (mode === Spec.PROTOTYPE_MODE) validatePrototype(content, opts, errors);
  else if (mode === Spec.FULL_MODE) validateFull(content, opts, errors);
  return { mode, errors };
}

export function validateContent(content: ContentDB, opts: ValidateOptions): string[] {
  return validateContentDetailed(content, opts).errors;
}
