import type { ContentDB } from '../core/ContentLoader';
import { t } from '../core/i18n';
import type { Action, Condition, I18nTree } from '../core/schemas';
import { isTileBlocked } from '../core/roomRuntime';
import { materializeTestSave, resolveEnding } from './EndingSystem';

const BANNED = ['sweet home', 'sweethome', 'mamiya', 'kazuo', 'ichirou', 'ichiro', 'taguchi', 'capcom'];

const UI_KEYS = [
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
  'item.full',
  'item.missing',
  'item.not_now',
  'item.empty',
  'item.healed',
  'item.picked',
  'save.point',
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
  'battle.enemy_flee',
  'battle.immune',
  'battle.retreat',
  'battle.stun',
  'battle.flash',
  'battle.item_fail',
  'battle.win',
  'battle.wipe',
  'battle.escape',
  'battle.your',
  'qte.ok',
  'qte.fail',
  'qte.falling_beam',
  'qte.chandelier',
  'qte.chandelier_warn',
  'key.Space',
  'key.ArrowUp',
  'key.ArrowDown',
  'key.ArrowLeft',
  'key.ArrowRight',
  'ending.stairs',
  'ending.blocked',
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

export interface ValidateOptions {
  fileExists(path: string): boolean;
}

function conditionHasHeroAlive(condition: Condition): boolean {
  if ('heroAlive' in condition) return true;
  if ('anyOf' in condition) return condition.anyOf.some(conditionHasHeroAlive);
  if ('allOf' in condition) return condition.allOf.some(conditionHasHeroAlive);
  if ('not' in condition) return conditionHasHeroAlive(condition.not);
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

function hasText(tree: I18nTree, key: string): boolean {
  return t(tree, key) !== key && t(tree, key).length > 0;
}

function stringsOf(value: unknown, out: string[]): void {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const entry of value) stringsOf(entry, out);
  else if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) stringsOf(entry, out);
  }
}

export function validateContent(content: ContentDB, opts: ValidateOptions): string[] {
  const errors: string[] = [];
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

  const signatures = content.heroes.map((hero) => hero.uniqueItem);
  if (new Set(signatures).size !== signatures.length) fail('heroes share a unique item');

  const checkCondition = (condition: Condition, label: string): void => {
    if ('flag' in condition || 'flagNot' in condition || 'groupHasFreeSlot' in condition) return;
    if ('hasItem' in condition) {
      if (!itemIds.has(condition.hasItem.item)) fail(`${label} condition item ${condition.hasItem.item}`);
      return;
    }
    if ('groupHasItem' in condition) {
      if (!itemIds.has(condition.groupHasItem)) fail(`${label} condition item ${condition.groupHasItem}`);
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

  const usedEvents = new Set<string>();
  for (const room of content.rooms) {
    if (room.onEnter) usedEvents.add(room.onEnter);
    for (const interactable of room.interactables) usedEvents.add(interactable.event);
  }
  for (const event of content.events) {
    const collect = (action: Action) => {
      if ('runEvent' in action) usedEvents.add(action.runEvent.event);
    };
    walkActions(event.then, collect);
    for (const branch of event.elseIf ?? []) walkActions(branch.then, collect);
    walkActions(event.else, collect);
  }
  for (const hero of content.heroes) {
    if (!itemIds.has(hero.uniqueItem)) fail(`hero ${hero.id} item ${hero.uniqueItem}`);
    for (const key of [hero.nameKey, hero.roleKey, hero.blurbKey]) {
      if (!hasText(content.i18n, key)) fail(`missing text ${key}`);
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

  const runtimeById = new Map(content.runtime.map((room) => [room.id, room]));
  for (const room of content.rooms) {
    if (!hasText(content.i18n, room.nameKey)) fail(`missing text ${room.nameKey}`);
    if (!opts.fileExists(room.map)) fail(`missing map ${room.map}`);
    const runtime = runtimeById.get(room.id);
    if (!runtime) {
      fail(`runtime ${room.id}`);
      continue;
    }
    if (runtime.width !== 24 || runtime.height !== 16) fail(`map size ${room.id}`);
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
      const obj = runtime.objects.find((entry) => entry.name === exit.object);
      if (obj && runtime.blocked[obj.y]?.[obj.x]) fail(`exit ${exit.object} sits in a wall`);
    }
    for (const interactable of room.interactables) {
      if (!eventIds.has(interactable.event)) fail(`event ${interactable.event}`);
      if (!names.has(interactable.object)) fail(`object ${room.id}:${interactable.object}`);
    }
    for (const [name, spawn] of Object.entries(content.spawns[room.id] ?? {})) {
      if (isTileBlocked(runtime, {}, spawn.x, spawn.y)) fail(`spawn ${room.id}:${name} blocked`);
    }
    for (const obj of runtime.objects) {
      if (obj.trigger === 'step' && runtime.blocked[obj.y]?.[obj.x]) fail(`step ${obj.name} in a wall`);
    }
  }

  const textKeys = new Set<string>(UI_KEYS);
  for (const event of content.events) {
    if (!usedEvents.has(event.id)) fail(`event ${event.id} is not used`);
    for (const condition of event.if ?? []) checkCondition(condition, `event ${event.id}`);
    for (const branch of event.elseIf ?? []) {
      for (const condition of branch.if) checkCondition(condition, `event ${event.id}`);
    }
    if (event.if?.some(conditionHasHeroAlive)) fail(`event ${event.id} requires a living hero`);
    const visit = (action: Action) => {
      if ('giveItem' in action) {
        if (!itemIds.has(action.giveItem.item)) fail(`give ${action.giveItem.item}`);
        if (action.giveItem.room && !roomIds.has(action.giveItem.room)) fail(`give room ${action.giveItem.room}`);
      }
      if ('say' in action) textKeys.add(action.say.text);
      if ('addNote' in action && !noteIds.has(action.addNote)) fail(`note ${action.addNote}`);
      if ('openNote' in action && !noteIds.has(action.openNote)) fail(`note ${action.openNote}`);
      if ('openFresco' in action) {
        const note = content.notes.find((entry) => entry.id === action.openFresco.id);
        if (!note || note.kind !== 'fresco') fail(`fresco ${action.openFresco.id}`);
      }
      if ('teleport' in action) {
        if (!roomIds.has(action.teleport.room)) fail(`teleport ${action.teleport.room}`);
        if (!content.spawns[action.teleport.room]?.[action.teleport.spawn]) fail(`teleport spawn ${action.teleport.spawn}`);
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
      if ('runEvent' in action && !eventIds.has(action.runEvent.event)) fail(`runEvent ${action.runEvent.event}`);
      if ('removeItem' in action && !itemIds.has(action.removeItem.item)) fail(`remove item ${action.removeItem.item}`);
      if ('pickupFloor' in action && action.pickupFloor.item && !itemIds.has(action.pickupFloor.item)) {
        fail(`pickup item ${action.pickupFloor.item}`);
      }
      if ('if' in action) {
        for (const condition of action.if.if) checkCondition(condition, `event ${event.id}`);
      }
      if ('longAction' in action && action.longAction.labelKey) textKeys.add(action.longAction.labelKey);
      if ('qte' in action) textKeys.add(`qte.${action.qte.id === 'falling_beam' ? 'falling_beam' : action.qte.id}`);
    };
    walkActions(event.then, visit);
    for (const branch of event.elseIf ?? []) walkActions(branch.then, visit);
    walkActions(event.else, visit);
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

  for (const asset of [
    'tilesets/mansion.png',
    'art/sprites/heroes.png',
    'art/portraits.png',
    'art/icons.png',
    'art/sprites/glass.png',
    'audio/explore.wav',
    'audio/battle.wav',
    'audio/hit.wav',
    'audio/heal.wav',
    'audio/ui.wav',
  ]) {
    if (!opts.fileExists(asset)) fail(`missing ${asset}`);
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
  return errors;
}
