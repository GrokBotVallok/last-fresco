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
  'party.no_second',
  'party.wiped',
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

const GOAL_FLAGS = ['hall_door_open', 'study_door_open', 'fresco_truth_seen', 'hall_glass_cleared', 'boss_defeated'];
const CRITICAL_ITEMS = ['lighter', 'camera', 'lockpick', 'vacuum'];

export interface ValidateOptions {
  fileExists(path: string): boolean;
}

interface Gate {
  id: string;
  roomId: string;
  needItems: string[];
  needFlags: string[];
  grantFlags: string[];
  grantItems: string[];
  ending: boolean;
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

interface Link {
  from: string;
  to: string;
  needFlag?: string;
}

function solve(startItems: Set<string>, gates: Gate[], links: Link[]): { flags: Set<string>; reached: Set<string>; ending: boolean } {
  const items = new Set(startItems);
  const flags = new Set<string>();
  const reached = new Set<string>(['hall']);
  let ending = false;
  let changed = true;
  for (let guard = 0; changed && guard < 40; guard += 1) {
    changed = false;
    for (const link of links) {
      if (!reached.has(link.from)) continue;
      if (link.needFlag && !flags.has(link.needFlag)) continue;
      if (!reached.has(link.to)) {
        reached.add(link.to);
        changed = true;
      }
    }
    for (const gate of gates) {
      if (!reached.has(gate.roomId)) continue;
      if (!gate.needItems.every((item) => items.has(item))) continue;
      if (!gate.needFlags.every((flag) => flags.has(flag))) continue;
      for (const flag of gate.grantFlags) {
        if (!flags.has(flag)) {
          flags.add(flag);
          changed = true;
        }
      }
      for (const item of gate.grantItems) {
        if (!items.has(item)) {
          items.add(item);
          changed = true;
        }
      }
      if (gate.ending) ending = true;
    }
  }
  return { flags, reached, ending };
}

function canReach(from: string, goal: string, flags: Set<string>, links: Link[]): boolean {
  const seen = new Set<string>([from]);
  const queue = [from];
  while (queue.length > 0) {
    const room = queue.shift();
    if (!room) break;
    if (room === goal) return true;
    for (const link of links) {
      if (link.from !== room) continue;
      if (link.needFlag && !flags.has(link.needFlag)) continue;
      if (!seen.has(link.to)) {
        seen.add(link.to);
        queue.push(link.to);
      }
    }
  }
  return false;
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
  const links: Link[] = [];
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
      links.push({ from: room.id, to: exit.to, needFlag: exit.requires?.flag });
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

  const gates: Gate[] = [];
  const textKeys = new Set<string>(UI_KEYS);
  for (const event of content.events) {
    if (!usedEvents.has(event.id)) fail(`event ${event.id} is not used`);
    const rooms = content.rooms.filter(
      (room) => room.onEnter === event.id || room.interactables.some((entry) => entry.event === event.id),
    );
    const roomId = rooms[0]?.id ?? 'hall';
    for (const condition of event.if ?? []) checkCondition(condition, `event ${event.id}`);
    for (const branch of event.elseIf ?? []) {
      for (const condition of branch.if) checkCondition(condition, `event ${event.id}`);
    }
    if (event.if?.some(conditionHasHeroAlive)) fail(`event ${event.id} requires a living hero`);
    const needItems = (event.if ?? []).flatMap((condition) => ('groupHasItem' in condition ? [condition.groupHasItem] : []));
    const needFlags = (event.if ?? []).flatMap((condition) => ('flag' in condition ? [condition.flag] : []));
    for (const item of needItems) if (!itemIds.has(item)) fail(`event ${event.id} item ${item}`);
    const grantFlags: string[] = [];
    const grantItems: string[] = [];
    let ending = false;
    const visit = (action: Action) => {
      if ('setFlag' in action) grantFlags.push(action.setFlag);
      if ('giveItem' in action) {
        grantItems.push(action.giveItem.item);
        if (!itemIds.has(action.giveItem.item)) fail(`give ${action.giveItem.item}`);
        if (action.giveItem.room && !roomIds.has(action.giveItem.room)) fail(`give room ${action.giveItem.room}`);
      }
      if ('ending' in action) ending = true;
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
    if (grantFlags.length > 0 || grantItems.length > 0 || ending) {
      gates.push({ id: event.id, roomId, needItems, needFlags, grantFlags, grantItems, ending });
    }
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
    'art/sprites/soot.png',
    'art/sprites/shard.png',
    'art/sprites/draft.png',
    'art/sprites/walled.png',
    'art/sprites/glass.png',
    'audio/explore.wav',
    'audio/battle.wav',
    'audio/hit.wav',
    'audio/heal.wav',
    'audio/ui.wav',
  ]) {
    if (!opts.fileExists(asset)) fail(`missing ${asset}`);
  }

  const pool = new Set(content.heroes.map((hero) => hero.uniqueItem));
  const solved = solve(pool, gates, links);
  for (const flag of GOAL_FLAGS) if (!solved.flags.has(flag)) fail(`puzzle flag ${flag} unreachable`);
  if (!solved.ending) fail('ending unreachable');
  for (const item of CRITICAL_ITEMS) {
    const reduced = new Set(pool);
    reduced.delete(item);
    const without = solve(reduced, gates, links);
    if (GOAL_FLAGS.every((flag) => without.flags.has(flag))) fail(`puzzles still close without ${item}`);
  }
  for (const hero of content.heroes) {
    const dropped = new Set(pool);
    const afterDeath = solve(dropped, gates, links);
    if (!GOAL_FLAGS.every((flag) => afterDeath.flags.has(flag)) || !afterDeath.ending) {
      fail(`softlock if ${hero.id} dies: their tool must remain on the floor`);
    }
  }
  const allFlags = new Set<string>();
  for (const gate of gates) for (const flag of gate.grantFlags) allFlags.add(flag);
  for (const room of content.rooms) {
    if (!canReach(room.id, 'hall', allFlags, links)) fail(`${room.id} cannot return to the hall`);
  }
  for (const link of links) {
    if (link.needFlag && !allFlags.has(link.needFlag)) fail(`door flag ${link.needFlag} is never set`);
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
