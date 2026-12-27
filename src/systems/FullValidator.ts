/**
 * BFS/fixed-point reachability validator of the full version (docs/PLAN-NEXT.md §3.3,
 * F8 #111; docs/FULL-DESIGN.md §8, F0).
 *
 * Walks all 31 non-empty living-hero subsets over the 22 registry rooms:
 * room components (reused from `PrototypeValidator.analyzeRooms`) + fixed point on
 * facts `flags + notes + counters + items (hero slots / story bag / floor) + living
 * heroes + reachable rooms`. Goals per subset: the final ending (with both final
 * choices), `truth_count >= TRUTH_THRESHOLD`, both `boss_seversky` vulnerability
 * branches, every registry room and every registry document.
 *
 * Errors are readable: `full BFS: subset [gleb,mark] cannot reach ...`; a fixed
 * iteration budget guards against non-converging content.
 */

import type { ContentDB } from '../core/ContentLoader';
import { recordFlag } from '../core/cassetteConfig';
import { cassetteHeardFlag } from '../core/constants';
import type { Action, Condition, EventDef } from '../core/schemas';
import * as Full from './FullSpec';
import { analyzeRooms } from './PrototypeValidator';

/** Fixed-point budget per subset (guards against non-converging content). */
export const FULL_BFS_MAX_ITERATIONS = 1000;

/** Maximum nested `runEvent`/`if`/`qte` depth (same guard as the prototype validator). */
const MAX_CALL_DEPTH = 16;

/** Hero inventory slots (`GameState.heroes[].slots` is a 2-tuple; schemas.ts). */
const HERO_SLOT_COUNT = 2;

/** Separator between room id and walkable component id. */
const ROOM_COMP_SEPARATOR = '#';

/** Normal item category / fallback when the pack does not declare an item (schemas enum). */
const NORMAL_ITEM_CATEGORY: Full.FullItemCategory = 'normal';

type RoomAnalyses = ReturnType<typeof analyzeRooms>;

export interface FullBfsOptions {
  /** Defaults to `FULL_BFS_MAX_ITERATIONS`; tests can lower it to check the guard. */
  maxIterations?: number;
}

export interface FullBfsResult {
  alive: readonly string[];
  flags: ReadonlySet<string>;
  storyBag: ReadonlySet<string>;
  heroItems: ReadonlySet<string>;
  notes: ReadonlySet<string>;
  counters: ReadonlyMap<string, number>;
  truthCount: number;
  finalChoices: ReadonlySet<string>;
  endingReached: boolean;
  reachedRooms: ReadonlySet<string>;
  iterations: number;
  converged: boolean;
}

interface Facts {
  alive: ReadonlySet<string>;
  flags: Set<string>;
  storyBag: Set<string>;
  heroItems: Set<string>;
  /** Floor items keyed by room id. */
  floors: Map<string, Set<string>>;
  notes: Set<string>;
  counters: Map<string, number>;
  finalChoices: Set<string>;
  endingReached: boolean;
  slotUsed: Map<string, number>;
  slottedItems: Set<string>;
  reachable: Set<string>;
  version: number;
}

interface CompiledBranch {
  conditions: readonly Condition[];
  actions: readonly Action[];
}

interface CompiledEvent {
  id: string;
  branches: readonly CompiledBranch[];
}

interface CompiledInteractable {
  object: string;
  event?: CompiledEvent;
}

interface CompiledExit {
  object: string;
  to: string;
  spawn: string;
  requiresFlag?: string;
  untilFlags: readonly string[];
}

interface CompiledRoom {
  id: string;
  onEnter?: CompiledEvent;
  interactables: readonly CompiledInteractable[];
  exits: readonly CompiledExit[];
}

interface CompiledContent {
  events: Map<string, CompiledEvent>;
  rooms: readonly CompiledRoom[];
  analyses: RoomAnalyses;
}

interface SubsetRun {
  facts: Facts;
  iterations: number;
  converged: boolean;
}

function compileEvent(event: EventDef): CompiledEvent {
  const branches: CompiledBranch[] = [];
  branches.push({ conditions: event.if ?? [], actions: event.then });
  for (const branch of event.elseIf ?? []) {
    branches.push({ conditions: branch.if, actions: branch.then });
  }
  if (event.else) branches.push({ conditions: [], actions: event.else });
  return { id: event.id, branches };
}

function compileContent(content: ContentDB, analyses: RoomAnalyses): CompiledContent {
  const events = new Map<string, CompiledEvent>();
  for (const event of content.events) events.set(event.id, compileEvent(event));
  const rooms: CompiledRoom[] = content.rooms.map((room) => {
    const analysis = analyses.get(room.id);
    return {
      id: room.id,
      onEnter: room.onEnter ? events.get(room.onEnter) : undefined,
      interactables: room.interactables.map((interactable) => ({
        object: interactable.object,
        event: events.get(interactable.event),
      })),
      exits: room.exits.map((exit) => ({
        object: exit.object,
        to: exit.to,
        spawn: exit.spawn,
        requiresFlag: exit.requires?.flag,
        untilFlags: analysis?.exitUntilFlags.get(exit.object) ?? [],
      })),
    };
  });
  return { events, rooms, analyses };
}

function roomKey(roomId: string, comp: number): string {
  return `${roomId}${ROOM_COMP_SEPARATOR}${comp}`;
}

function addValue(facts: Facts, set: Set<string>, value: string): void {
  if (set.has(value)) return;
  set.add(value);
  facts.version += 1;
}

function incrementCounter(facts: Facts, name: string, by: number, onceFlag?: string): void {
  if (onceFlag && facts.flags.has(onceFlag)) return;
  facts.counters.set(name, (facts.counters.get(name) ?? 0) + by);
  if (onceFlag) facts.flags.add(onceFlag);
  facts.version += 1;
}

function truthCount(facts: Facts): number {
  return facts.counters.get(Full.TRUTH_COUNTER) ?? 0;
}

function itemCategory(content: ContentDB, itemId: string): Full.FullItemCategory {
  return content.items.find((item) => item.id === itemId)?.category ??
    Full.FULL_ITEM_CATEGORIES[itemId] ??
    NORMAL_ITEM_CATEGORY;
}

function hasItem(facts: Facts, item: string, scope: 'bag' | 'group' | 'any'): boolean {
  if (scope === 'bag') return facts.storyBag.has(item);
  return facts.storyBag.has(item) || facts.heroItems.has(item);
}

function freeSlotHero(facts: Facts): string | undefined {
  for (const heroId of Full.HERO_IDS) {
    if (!facts.alive.has(heroId)) continue;
    const used = facts.slotUsed.get(heroId) ?? 0;
    if (used < HERO_SLOT_COUNT) return heroId;
  }
  return undefined;
}

function groupHasFreeSlot(facts: Facts): boolean {
  return freeSlotHero(facts) !== undefined;
}

function evalCondition(facts: Facts, condition: Condition): boolean {
  if ('flag' in condition) return facts.flags.has(condition.flag);
  if ('flagNot' in condition) return !facts.flags.has(condition.flagNot);
  if ('hasItem' in condition) return hasItem(facts, condition.hasItem.item, condition.hasItem.scope);
  if ('groupHasItem' in condition) return hasItem(facts, condition.groupHasItem, 'group');
  if ('heroAlive' in condition) return facts.alive.has(condition.heroAlive);
  if ('heroDead' in condition) return !facts.alive.has(condition.heroDead);
  if ('groupHasFreeSlot' in condition) return groupHasFreeSlot(facts);
  if ('truthAtLeast' in condition) return truthCount(facts) >= condition.truthAtLeast;
  if ('finalChoice' in condition) return facts.finalChoices.has(condition.finalChoice);
  if ('cassetteHeard' in condition) return facts.flags.has(cassetteHeardFlag(condition.cassetteHeard));
  if ('anyOf' in condition) return condition.anyOf.some((entry) => evalCondition(facts, entry));
  if ('allOf' in condition) return condition.allOf.every((entry) => evalCondition(facts, entry));
  return !evalCondition(facts, condition.not);
}

function evalConditions(facts: Facts, conditions: readonly Condition[]): boolean {
  return conditions.every((condition) => evalCondition(facts, condition));
}

function addSpawn(facts: Facts, analyses: RoomAnalyses, roomId: string, spawn: string): void {
  const analysis = analyses.get(roomId);
  if (!analysis) return;
  const comp = analysis.spawnComp.get(spawn);
  if (comp === undefined) return;
  const key = roomKey(roomId, comp);
  if (facts.reachable.has(key)) return;
  facts.reachable.add(key);
  facts.version += 1;
}

function objectReachable(
  facts: Facts,
  analyses: RoomAnalyses,
  roomId: string,
  objectName: string,
): boolean {
  const analysis = analyses.get(roomId);
  if (!analysis) return false;
  const comps = analysis.approach.get(objectName);
  if (!comps) return false;
  for (const comp of comps) if (facts.reachable.has(roomKey(roomId, comp))) return true;
  return false;
}

function roomReached(facts: Facts, roomId: string): boolean {
  const prefix = `${roomId}${ROOM_COMP_SEPARATOR}`;
  for (const key of facts.reachable) if (key.startsWith(prefix)) return true;
  return false;
}

function applyGiveItem(
  facts: Facts,
  give: Extract<Action, { giveItem: unknown }>['giveItem'],
  roomId: string,
): void {
  if (give.to === 'bag') {
    addValue(facts, facts.storyBag, give.item);
    return;
  }
  if (give.to === 'floor') {
    const targetRoom = give.room ?? roomId;
    let floor = facts.floors.get(targetRoom);
    if (!floor) {
      floor = new Set<string>();
      facts.floors.set(targetRoom, floor);
    }
    addValue(facts, floor, give.item);
    return;
  }
  if (facts.slottedItems.has(give.item)) return;
  const heroId = freeSlotHero(facts);
  if (!heroId) return;
  facts.slotUsed.set(heroId, (facts.slotUsed.get(heroId) ?? 0) + 1);
  facts.slottedItems.add(give.item);
  facts.heroItems.add(give.item);
  facts.version += 1;
}

function applyPickupFloor(
  facts: Facts,
  content: ContentDB,
  pickup: Extract<Action, { pickupFloor: unknown }>['pickupFloor'],
  roomId: string,
): void {
  const floor = facts.floors.get(roomId);
  if (!floor || floor.size === 0) return;
  const candidates = pickup.item ? [...floor].filter((item) => item === pickup.item) : [...floor];
  for (const itemId of candidates) {
    if (itemCategory(content, itemId) === NORMAL_ITEM_CATEGORY) {
      const heroId = freeSlotHero(facts);
      if (!heroId) continue;
      facts.slotUsed.set(heroId, (facts.slotUsed.get(heroId) ?? 0) + 1);
      addValue(facts, facts.heroItems, itemId);
      floor.delete(itemId);
      facts.version += 1;
      continue;
    }
    addValue(facts, facts.storyBag, itemId);
    floor.delete(itemId);
    facts.version += 1;
  }
}

/** `listenCassette` semantics (CassetteSystem): heard flag, notesFound and one-shot truth. */
function applyPlayCassette(
  facts: Facts,
  content: ContentDB,
  cassetteId: string,
  roomId: string,
): void {
  const note = content.notes.find((entry) => entry.id === cassetteId);
  if (!note || note.kind !== 'cassette') return;
  if (!facts.storyBag.has(note.id)) return;
  const canPlay = hasItem(facts, Full.DICTAPHONE_ID, 'any') || roomId === Full.STUDIO_ROOM;
  if (!canPlay) return;
  addValue(facts, facts.flags, note.flagOnHeard ?? cassetteHeardFlag(note.id));
  addValue(facts, facts.notes, note.id);
  if (note.truth === 1) incrementCounter(facts, Full.TRUTH_COUNTER, 1, recordFlag(note.id));
}

function applyEvent(
  facts: Facts,
  content: ContentDB,
  compiled: CompiledContent,
  event: CompiledEvent,
  roomId: string,
  depth: number,
): void {
  if (depth > MAX_CALL_DEPTH) return;
  // Branch guards are checked before any action runs: only the first matching
  // branch fires (EventRunner semantics), and nested `if` actions see live facts.
  for (const branch of event.branches) {
    if (!evalConditions(facts, branch.conditions)) continue;
    applyActions(facts, content, compiled, branch.actions, roomId, depth + 1);
    break;
  }
}

function applyActions(
  facts: Facts,
  content: ContentDB,
  compiled: CompiledContent,
  actions: readonly Action[] | undefined,
  roomId: string,
  depth: number,
): void {
  if (!actions || depth > MAX_CALL_DEPTH) return;
  for (const action of actions) {
    if ('setFlag' in action) {
      addValue(facts, facts.flags, action.setFlag);
    } else if ('clearFlag' in action) {
      // Monotone model: clearing a flag never improves reachability.
    } else if ('incCounter' in action) {
      incrementCounter(facts, action.incCounter.name, action.incCounter.by, action.incCounter.onceFlag);
    } else if ('giveItem' in action) {
      applyGiveItem(facts, action.giveItem, roomId);
    } else if ('removeItem' in action) {
      // Monotone model: consumed keys stay "known" for unlocking purposes.
    } else if ('pickupFloor' in action) {
      applyPickupFloor(facts, content, action.pickupFloor, roomId);
    } else if ('addNote' in action) {
      addValue(facts, facts.notes, action.addNote);
    } else if ('openFresco' in action) {
      addValue(facts, facts.notes, action.openFresco.id);
    } else if ('playCassette' in action) {
      applyPlayCassette(facts, content, action.playCassette, roomId);
    } else if ('teleport' in action) {
      addSpawn(facts, compiled.analyses, action.teleport.room, action.teleport.spawn);
      if (action.teleport.otherSpawn) {
        addSpawn(facts, compiled.analyses, action.teleport.room, action.teleport.otherSpawn);
      }
    } else if ('runEvent' in action) {
      const target = compiled.events.get(action.runEvent.event);
      if (target) applyEvent(facts, content, compiled, target, roomId, depth + 1);
    } else if ('if' in action) {
      if (evalConditions(facts, action.if.if)) {
        applyActions(facts, content, compiled, action.if.then, roomId, depth + 1);
      } else if (action.if.else) {
        applyActions(facts, content, compiled, action.if.else, roomId, depth + 1);
      }
    } else if ('qte' in action) {
      // Reachability models the successful QTE input.
      applyActions(facts, content, compiled, action.qte.onPass, roomId, depth + 1);
    } else if ('setFinalChoice' in action) {
      addValue(facts, facts.finalChoices, action.setFinalChoice.choice);
    } else if ('ending' in action) {
      if (!facts.endingReached) {
        facts.endingReached = true;
        facts.version += 1;
      }
    }
    // say/longAction/startBattle/openNote/autosave/prototypeEnd/openMap/openSave/
    // fx/damage/heal/repaint have no reachability effect.
  }
}

function initialFacts(
  content: ContentDB,
  analyses: RoomAnalyses,
  aliveHeroes: readonly string[],
): Facts {
  const alive = new Set<string>(aliveHeroes);
  const facts: Facts = {
    alive,
    flags: new Set<string>(),
    storyBag: new Set<string>(),
    heroItems: new Set<string>(),
    floors: new Map<string, Set<string>>(),
    notes: new Set<string>(),
    counters: new Map<string, number>(),
    finalChoices: new Set<string>(),
    endingReached: false,
    slotUsed: new Map<string, number>(),
    slottedItems: new Set<string>(),
    reachable: new Set<string>(),
    version: 1,
  };
  for (const heroId of Full.HERO_IDS) {
    if (!alive.has(heroId)) {
      facts.flags.add(Full.heroDeadFlag(heroId));
      continue;
    }
    const def = content.heroes.find((entry) => entry.id === heroId);
    if (def?.uniqueItem) facts.heroItems.add(def.uniqueItem);
    const slots = (def?.startSlots ?? []).filter((item) => !!item);
    facts.slotUsed.set(heroId, slots.length);
    for (const item of slots) facts.heroItems.add(item);
  }
  const startRoom = content.manifest.startRoom;
  for (const group of content.manifest.groups) {
    addSpawn(facts, analyses, startRoom, group.spawn);
  }
  return facts;
}

function runSubset(
  content: ContentDB,
  compiled: CompiledContent,
  analyses: RoomAnalyses,
  aliveHeroes: readonly string[],
  maxIterations: number,
): SubsetRun {
  const facts = initialFacts(content, analyses, aliveHeroes);
  let iteration = 0;
  let converged = false;
  for (; iteration < maxIterations; iteration += 1) {
    const before = facts.version;
    for (const room of compiled.rooms) {
      if (room.onEnter && roomReached(facts, room.id)) {
        applyEvent(facts, content, compiled, room.onEnter, room.id, 0);
      }
      for (const interactable of room.interactables) {
        if (!interactable.event) continue;
        if (!objectReachable(facts, analyses, room.id, interactable.object)) continue;
        applyEvent(facts, content, compiled, interactable.event, room.id, 0);
      }
      for (const exit of room.exits) {
        if (!objectReachable(facts, analyses, room.id, exit.object)) continue;
        if (exit.requiresFlag !== undefined && !facts.flags.has(exit.requiresFlag)) continue;
        if (exit.untilFlags.some((flag) => !facts.flags.has(flag))) continue;
        addSpawn(facts, analyses, exit.to, exit.spawn);
      }
    }
    if (facts.version === before) {
      converged = true;
      break;
    }
  }
  return { facts, iterations: converged ? iteration + 1 : iteration, converged };
}

function staticMapErrors(content: ContentDB, analyses: RoomAnalyses): string[] {
  const errors: string[] = [];
  for (const room of content.rooms) {
    const analysis = analyses.get(room.id);
    if (!analysis) continue;
    for (const exit of room.exits) {
      if (!analysis.approach.has(exit.object)) {
        errors.push(`full BFS: ${room.id} exit ${exit.object} has no approach component`);
      }
    }
    for (const interactable of room.interactables) {
      if (!analysis.approach.has(interactable.object)) {
        errors.push(`full BFS: ${room.id} object ${interactable.object} has no approach component`);
      }
    }
    for (const name of Object.keys(content.spawns[room.id] ?? {})) {
      if (!analysis.spawnComp.has(name)) {
        errors.push(`full BFS: ${room.id} spawn ${name} has no walkable component`);
      }
    }
  }
  return errors;
}

function missingTargets(facts: Facts): string[] {
  const missing: string[] = [];
  const vulnerabilityLabels = new Set(
    Full.SEVERSKY_VULNERABILITY_BRANCHES.map((branch) => branch.label),
  );
  for (const flag of Full.GOAL_FLAGS) {
    // The two vulnerability flags are reported as explicit vulnerability targets below.
    if (vulnerabilityLabels.has(flag)) continue;
    if (!facts.flags.has(flag)) missing.push(`flag:${flag}`);
  }
  for (const branch of Full.SEVERSKY_VULNERABILITY_BRANCHES) {
    if (!evalCondition(facts, branch.condition)) missing.push(`vulnerability:${branch.label}`);
  }
  if (truthCount(facts) < Full.TRUTH_THRESHOLD) {
    missing.push(`truth_count>=${Full.TRUTH_THRESHOLD}`);
  }
  for (const choice of Full.FINAL_CHOICES) {
    if (!facts.finalChoices.has(choice)) missing.push(`final:${choice}`);
  }
  if (!facts.endingReached) missing.push('final:ending');
  for (const roomId of Full.FULL_ROOMS) {
    if (!roomReached(facts, roomId)) missing.push(`room:${roomId}`);
  }
  for (const docId of Full.DOC_IDS) {
    if (!facts.notes.has(docId)) missing.push(`doc:${docId}`);
  }
  return missing;
}

/** Runs the 31-subset reachability proof of docs/PLAN-NEXT.md §3.3 (F8, #111). */
export function validateFullBfs(content: ContentDB, options: FullBfsOptions = {}): string[] {
  const errors: string[] = [];
  const analyses = analyzeRooms(content);
  errors.push(...staticMapErrors(content, analyses));
  const compiled = compileContent(content, analyses);
  const maxIterations = options.maxIterations ?? FULL_BFS_MAX_ITERATIONS;
  const heroCount = Full.HERO_IDS.length;
  for (let mask = 1; mask < 1 << heroCount; mask += 1) {
    const aliveHeroes = Full.HERO_IDS.filter((_, index) => (mask & (1 << index)) !== 0);
    const run = runSubset(content, compiled, analyses, aliveHeroes, maxIterations);
    const label = `[${aliveHeroes.join(',')}]`;
    if (!run.converged) {
      errors.push(
        `full BFS: subset ${label} did not converge within ${maxIterations} iterations`,
      );
      continue;
    }
    const missing = missingTargets(run.facts);
    if (missing.length > 0) {
      errors.push(`full BFS: subset ${label} cannot reach ${missing.join(', ')}`);
    }
  }
  return errors;
}

/** Helper used by tests: returns the reached facts for a single subset. */
export function simulateFullSubset(
  content: ContentDB,
  aliveHeroes: readonly string[],
  options: FullBfsOptions = {},
): FullBfsResult {
  const analyses = analyzeRooms(content);
  const compiled = compileContent(content, analyses);
  const run = runSubset(
    content,
    compiled,
    analyses,
    aliveHeroes,
    options.maxIterations ?? FULL_BFS_MAX_ITERATIONS,
  );
  const reachedRooms = new Set<string>();
  for (const roomId of Full.FULL_ROOMS) {
    if (roomReached(run.facts, roomId)) reachedRooms.add(roomId);
  }
  return {
    alive: aliveHeroes,
    flags: run.facts.flags,
    storyBag: run.facts.storyBag,
    heroItems: run.facts.heroItems,
    notes: run.facts.notes,
    counters: run.facts.counters,
    truthCount: truthCount(run.facts),
    finalChoices: run.facts.finalChoices,
    endingReached: run.facts.endingReached,
    reachedRooms,
    iterations: run.iterations,
    converged: run.converged,
  };
}
