import type { ContentDB } from '../core/ContentLoader';
import type { RoomRuntime } from '../core/roomRuntime';
import type { Action, Condition, EventDef } from '../core/schemas';
import {
  ALL_ROOMS,
  GOAL_FLAGS,
  HERO_IDS,
  PROTOTYPE_ROOMS,
  STUB_ROOM_ID,
  type PrototypeHeroId,
} from './PrototypeSpec';

const MAX_ITERATIONS = 500;
const MAX_CALL_DEPTH = 16;

interface RoomAnalysis {
  roomId: string;
  /** Component id per cell (`-1` when statically blocked). */
  cellComp: number[][];
  compCount: number;
  /** Approach components per map object name (union for duplicate names). */
  approach: Map<string, Set<number>>;
  /** Spawn name → component of its tile. */
  spawnComp: Map<string, number>;
  /** Static blocked prefixes flags of exit objects, per object name. */
  exitUntilFlags: Map<string, string[]>;
}

export interface PrototypeBfsResult {
  alive: readonly string[];
  flags: ReadonlySet<string>;
  storyBag: ReadonlySet<string>;
  floors: ReadonlySet<string>;
  reachedRooms: ReadonlySet<string>;
  prototypeEnd: boolean;
}

function roomKey(roomId: string, comp: number): string {
  return `${roomId}#${comp}`;
}

function isStaticBlocked(runtime: RoomRuntime, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= runtime.width || y >= runtime.height) return true;
  if (runtime.blocked[y]?.[x]) return true;
  return runtime.objects.some((obj) => obj.x === x && obj.y === y && !!obj.untilFlag);
}

export function analyzeRoom(runtime: RoomRuntime): RoomAnalysis {
  const cellComp = Array.from({ length: runtime.height }, () => Array<number>(runtime.width).fill(-1));
  let compCount = 0;
  for (let y = 0; y < runtime.height; y += 1) {
    for (let x = 0; x < runtime.width; x += 1) {
      if (cellComp[y]?.[x] !== -1 || isStaticBlocked(runtime, x, y)) continue;
      const comp = compCount;
      compCount += 1;
      const queue: Array<[number, number]> = [[x, y]];
      cellComp[y]![x] = comp;
      while (queue.length > 0) {
        const [cx, cy] = queue.shift()!;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= runtime.width || ny >= runtime.height) continue;
          if (cellComp[ny]?.[nx] !== -1) continue;
          if (isStaticBlocked(runtime, nx, ny)) continue;
          cellComp[ny]![nx] = comp;
          queue.push([nx, ny]);
        }
      }
    }
  }

  const approach = new Map<string, Set<number>>();
  const spawnComp = new Map<string, number>();
  const exitUntilFlags = new Map<string, string[]>();
  const addApproach = (name: string, comp: number) => {
    let set = approach.get(name);
    if (!set) {
      set = new Set<number>();
      approach.set(name, set);
    }
    set.add(comp);
  };

  for (const obj of runtime.objects) {
    if (!obj.name) continue;
    if (obj.untilFlag) {
      const list = exitUntilFlags.get(obj.name) ?? [];
      list.push(obj.untilFlag);
      exitUntilFlags.set(obj.name, list);
    }
    const comp = cellComp[obj.y]?.[obj.x] ?? -1;
    if (comp >= 0) {
      addApproach(obj.name, comp);
      if (obj.type === 'spawn' && !spawnComp.has(obj.name)) spawnComp.set(obj.name, comp);
    } else {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const neighbor = cellComp[obj.y + dy]?.[obj.x + dx] ?? -1;
        if (neighbor >= 0) addApproach(obj.name, neighbor);
      }
    }
  }

  return { roomId: runtime.id, cellComp, compCount, approach, spawnComp, exitUntilFlags };
}

export function analyzeRooms(content: ContentDB): Map<string, RoomAnalysis> {
  const result = new Map<string, RoomAnalysis>();
  for (const runtime of content.runtime) result.set(runtime.id, analyzeRoom(runtime));
  return result;
}

/** Static BFS checks of map connectivity (components/approaches). */
function staticMapErrors(content: ContentDB, analyses: Map<string, RoomAnalysis>): string[] {
  const errors: string[] = [];
  for (const room of content.rooms) {
    const runtime = content.runtime.find((entry) => entry.id === room.id);
    const analysis = analyses.get(room.id);
    if (!runtime || !analysis) continue;
    const known = (name: string) => analysis.approach.has(name);
    for (const exit of room.exits) {
      if (!known(exit.object)) {
        errors.push(`prototype BFS: ${room.id} exit ${exit.object} has no approach component`);
      }
    }
    for (const interactable of room.interactables) {
      if (!known(interactable.object)) {
        errors.push(`prototype BFS: ${room.id} object ${interactable.object} has no approach component`);
      }
    }
    for (const [name, spawn] of Object.entries(content.spawns[room.id] ?? {})) {
      if (isStaticBlocked(runtime, spawn.x, spawn.y) || !analysis.spawnComp.has(name)) {
        errors.push(`prototype BFS: ${room.id} spawn ${name} has no walkable component`);
      }
    }
  }

  const corridor = analyses.get('z2_corridor');
  if (corridor) {
    const west = corridor.spawnComp.get('from_vestibule');
    const east = corridor.spawnComp.get('from_pantry');
    if (west !== undefined && east !== undefined && west === east) {
      errors.push('prototype BFS: z2_corridor beam must separate west and east components');
    }
    const service = corridor.approach.get('door_service');
    if (service && east !== undefined && !service.has(east)) {
      errors.push('prototype BFS: z2_corridor service door must be approachable from the east component');
    }
    const kitchen = corridor.approach.get('door_kitchen');
    if (kitchen && west !== undefined && !kitchen.has(west)) {
      errors.push('prototype BFS: z2_corridor kitchen door must be approachable from the west component');
    }
  }
  return errors;
}

interface Facts {
  alive: Set<string>;
  flags: Set<string>;
  storyBag: Set<string>;
  heroItems: Set<string>;
  floors: Set<string>;
  notes: Set<string>;
  slotUsed: Map<string, number>;
  slottedItems: Set<string>;
  reachable: Set<string>;
  prototypeEnd: boolean;
  version: number;
  /** First branch of an event that actually changed facts (prevents branch switching). */
  appliedBranches: Map<string, number>;
}

function touch(facts: Facts, changed: boolean): boolean {
  if (changed) facts.version += 1;
  return changed;
}

function addSet(set: Set<string>, value: string): boolean {
  if (set.has(value)) return false;
  set.add(value);
  return true;
}

function snapshotFacts(facts: Facts): Facts {
  return {
    ...facts,
    alive: facts.alive,
    flags: new Set(facts.flags),
    storyBag: new Set(facts.storyBag),
    heroItems: new Set(facts.heroItems),
    floors: new Set(facts.floors),
    notes: new Set(facts.notes),
    slotUsed: new Map(facts.slotUsed),
    slottedItems: new Set(facts.slottedItems),
  };
}

function evalCondition(facts: Facts, condition: Condition): boolean {
  if ('flag' in condition) return facts.flags.has(condition.flag);
  if ('flagNot' in condition) return !facts.flags.has(condition.flagNot);
  if ('hasItem' in condition) {
    const item = condition.hasItem.item;
    if (condition.hasItem.scope === 'bag') return facts.storyBag.has(item);
    return facts.storyBag.has(item) || facts.heroItems.has(item);
  }
  if ('groupHasItem' in condition) {
    return facts.storyBag.has(condition.groupHasItem) || facts.heroItems.has(condition.groupHasItem);
  }
  if ('heroAlive' in condition) return facts.alive.has(condition.heroAlive);
  if ('heroDead' in condition) return !facts.alive.has(condition.heroDead);
  if ('groupHasFreeSlot' in condition) {
    for (const hero of HERO_IDS) {
      if (!facts.alive.has(hero)) continue;
      if ((facts.slotUsed.get(hero) ?? 0) < 2) return true;
    }
    return false;
  }
  if ('anyOf' in condition) return condition.anyOf.some((entry) => evalCondition(facts, entry));
  if ('allOf' in condition) return condition.allOf.every((entry) => evalCondition(facts, entry));
  if ('not' in condition) return !evalCondition(facts, condition.not);
  // Full-version-only conditions never appear in the prototype snapshot (ADR-full-mode §3).
  return false;
}

function evalConditions(facts: Facts, conditions: Condition[]): boolean {
  return conditions.every((condition) => evalCondition(facts, condition));
}

function addSpawn(facts: Facts, analyses: Map<string, RoomAnalysis>, roomId: string, spawn: string): void {
  const analysis = analyses.get(roomId);
  if (!analysis) return;
  const comp = analysis.spawnComp.get(spawn);
  if (comp === undefined) return;
  touch(facts, addSet(facts.reachable, roomKey(roomId, comp)));
}

function objectReachable(facts: Facts, analyses: Map<string, RoomAnalysis>, roomId: string, objectName: string): boolean {
  const analysis = analyses.get(roomId);
  if (!analysis) return false;
  const comps = analysis.approach.get(objectName);
  if (!comps) return false;
  for (const comp of comps) if (facts.reachable.has(roomKey(roomId, comp))) return true;
  return false;
}

function roomReached(facts: Facts, roomId: string): boolean {
  const prefix = `${roomId}#`;
  for (const key of facts.reachable) if (key.startsWith(prefix)) return true;
  return false;
}

function giveItem(
  facts: Facts,
  content: ContentDB,
  action: Extract<Action, { giveItem: unknown }>['giveItem'],
): void {
  const category = content.items.find((item) => item.id === action.item)?.category;
  if (action.to === 'bag') {
    touch(facts, addSet(facts.storyBag, action.item));
    return;
  }
  if (action.to === 'floor') {
    touch(facts, addSet(facts.floors, action.item));
    return;
  }
  if (facts.slottedItems.has(action.item)) return;
  for (const hero of HERO_IDS) {
    if (!facts.alive.has(hero)) continue;
    const used = facts.slotUsed.get(hero) ?? 0;
    if (used >= 2) continue;
    facts.slotUsed.set(hero, used + 1);
    facts.slottedItems.add(action.item);
    if (category === 'normal') {
      // A normal item can also be used in battle; it stays available for reachability
      // through the holder only while it occupies a slot.
      touch(facts, addSet(facts.heroItems, action.item));
    }
    touch(facts, true);
    return;
  }
}

function applyEvent(
  facts: Facts,
  content: ContentDB,
  analyses: Map<string, RoomAnalysis>,
  event: EventDef,
  depth: number,
): void {
  if (depth > MAX_CALL_DEPTH) return;
  // Branch selection uses the facts snapshot taken before the event: a then-branch
  // that mutates flags/items must not make a later elseIf/else branch of the same
  // event fire in the same application. Only the first matching branch is applied.
  const snapshot = snapshotFacts(facts);
  const branches: Array<{ conditions: Condition[]; actions: Action[] }> = [
    { conditions: event.if ?? [], actions: event.then },
    ...(event.elseIf ?? []).map((branch) => ({ conditions: branch.if, actions: branch.then })),
    ...(event.else ? [{ conditions: [] as Condition[], actions: event.else }] : []),
  ];
  const previousBranch = facts.appliedBranches.get(event.id);
  for (let index = 0; index < branches.length; index += 1) {
    const branch = branches[index]!;
    if (!evalConditions(snapshot, branch.conditions)) continue;
    if (previousBranch !== undefined && previousBranch !== index) break;
    const beforeVersion = facts.version;
    applyActions(facts, content, analyses, branch.actions, depth + 1);
    if (previousBranch === undefined && facts.version !== beforeVersion) {
      facts.appliedBranches.set(event.id, index);
    }
    break;
  }
}

function applyActions(
  facts: Facts,
  content: ContentDB,
  analyses: Map<string, RoomAnalysis>,
  actions: Action[] | undefined,
  depth: number,
): void {
  if (!actions || depth > MAX_CALL_DEPTH) return;
  for (const action of actions) {
    if ('setFlag' in action) {
      touch(facts, addSet(facts.flags, action.setFlag));
    } else if ('clearFlag' in action) {
      // Monotone model: clearing a key/consumable flag never improves reachability.
    } else if ('incCounter' in action) {
      if (action.incCounter.onceFlag) {
        touch(facts, addSet(facts.flags, action.incCounter.onceFlag));
      }
    } else if ('giveItem' in action) {
      giveItem(facts, content, action.giveItem);
    } else if ('removeItem' in action) {
      // Monotone model: consumed keys stay "known" for unlocking purposes.
    } else if ('pickupFloor' in action) {
      const itemId = action.pickupFloor.item;
      if (itemId && facts.floors.has(itemId)) {
        touch(facts, addSet(facts.storyBag, itemId));
        facts.floors.delete(itemId);
        facts.version += 1;
      } else if (!itemId && facts.floors.size > 0) {
        for (const value of facts.floors) touch(facts, addSet(facts.storyBag, value));
        facts.floors.clear();
        facts.version += 1;
      }
    } else if ('teleport' in action) {
      addSpawn(facts, analyses, action.teleport.room, action.teleport.spawn);
      if (action.teleport.otherSpawn) {
        addSpawn(facts, analyses, action.teleport.room, action.teleport.otherSpawn);
      }
    } else if ('addNote' in action) {
      touch(facts, addSet(facts.notes, action.addNote));
    } else if ('openFresco' in action) {
      touch(facts, addSet(facts.notes, action.openFresco.id));
    } else if ('runEvent' in action) {
      const target = content.events.find((entry) => entry.id === action.runEvent.event);
      if (target) applyEvent(facts, content, analyses, target, depth + 1);
    } else if ('if' in action) {
      if (evalConditions(facts, action.if.if)) {
        applyActions(facts, content, analyses, action.if.then, depth + 1);
      } else if (action.if.else) {
        applyActions(facts, content, analyses, action.if.else, depth + 1);
      }
    } else if ('qte' in action) {
      // Reachability models the successful QTE input.
      applyActions(facts, content, analyses, action.qte.onPass, depth + 1);
    } else if ('longAction' in action) {
      // The long action is assumed to complete successfully.
    } else if ('startBattle' in action) {
      // Any non-empty living subset can win the scripted/boss fight (existential playthrough).
    } else if ('prototypeEnd' in action) {
      if (!facts.prototypeEnd) {
        facts.prototypeEnd = true;
        facts.version += 1;
      }
    }
  }
}

function initialFacts(content: ContentDB, analyses: Map<string, RoomAnalysis>, alive: Set<string>): Facts {
  const facts: Facts = {
    alive,
    flags: new Set<string>(),
    storyBag: new Set<string>(),
    heroItems: new Set<string>(),
    floors: new Set<string>(),
    notes: new Set<string>(),
    slotUsed: new Map<string, number>(),
    slottedItems: new Set<string>(),
    reachable: new Set<string>(),
    prototypeEnd: false,
    version: 1,
    appliedBranches: new Map<string, number>(),
  };
  for (const hero of HERO_IDS) {
    if (!alive.has(hero)) {
      facts.flags.add(`hero_${hero}_dead`);
      continue;
    }
    const def = content.heroes.find((entry) => entry.id === hero);
    if (def?.uniqueItem) facts.heroItems.add(def.uniqueItem);
    const slots = def?.startSlots ?? [];
    facts.slotUsed.set(hero, slots.filter(Boolean).length);
    for (const item of slots) if (item) facts.heroItems.add(item);
  }
  const startRoom = content.manifest.startRoom;
  for (const group of content.manifest.groups) addSpawn(facts, analyses, startRoom, group.spawn);
  return facts;
}

function runSubset(
  content: ContentDB,
  analyses: Map<string, RoomAnalysis>,
  aliveHeroes: PrototypeHeroId[],
): Facts {
  const alive = new Set<string>(aliveHeroes);
  const facts = initialFacts(content, analyses, alive);

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration += 1) {
    const before = facts.version;
    for (const room of content.rooms) {
      if (room.onEnter && roomReached(facts, room.id)) {
        const event = content.events.find((entry) => entry.id === room.onEnter);
        if (event) applyEvent(facts, content, analyses, event, 0);
      }
      for (const interactable of room.interactables) {
        if (!objectReachable(facts, analyses, room.id, interactable.object)) continue;
        const event = content.events.find((entry) => entry.id === interactable.event);
        if (event) applyEvent(facts, content, analyses, event, 0);
      }
      for (const exit of room.exits) {
        if (!objectReachable(facts, analyses, room.id, exit.object)) continue;
        if (exit.requires && !facts.flags.has(exit.requires.flag)) continue;
        const analysis = analyses.get(room.id);
        const untilFlags = analysis?.exitUntilFlags.get(exit.object) ?? [];
        if (untilFlags.some((flag) => !facts.flags.has(flag))) continue;
        addSpawn(facts, analyses, exit.to, exit.spawn);
      }
    }
    if (facts.version === before) break;
  }
  return facts;
}

function availableItem(facts: Facts, itemIds: readonly string[]): boolean {
  return itemIds.some((id) => facts.storyBag.has(id) || facts.heroItems.has(id) || facts.floors.has(id));
}

function missingFacts(facts: Facts, alive: ReadonlySet<string>, analyses: Map<string, RoomAnalysis>): string[] {
  const missing: string[] = [];
  for (const flag of GOAL_FLAGS) {
    if (!facts.flags.has(flag)) missing.push(flag);
  }
  for (const room of ALL_ROOMS) {
    if (!roomReached(facts, room)) missing.push(`room:${room}`);
  }
  if (!facts.prototypeEnd) missing.push('action:prototypeEnd');

  if (!alive.has('gleb') && !availableItem(facts, ['thermal_lamp_spare'])) {
    missing.push('item:thermal_lamp_spare');
  }
  if (!alive.has('sonya') && !availableItem(facts, ['lockpicks_spare', 'key_parlor'])) {
    missing.push('item:lockpicks_spare|key_parlor');
  }
  if (!alive.has('timur') && !availableItem(facts, ['restorer_kit_spare'])) {
    missing.push('item:restorer_kit_spare');
  }
  // Reachability must not depend on the optional `read_fresco_02` / flash camera path.
  void analyses;
  return missing;
}

/** Runs the 31-subset reachability proof of PLAN §4.3. */
export function validatePrototypeBfs(content: ContentDB): string[] {
  const errors: string[] = [];
  const analyses = analyzeRooms(content);
  errors.push(...staticMapErrors(content, analyses));

  const heroCount = HERO_IDS.length;
  for (let mask = 1; mask < 1 << heroCount; mask += 1) {
    const aliveHeroes = HERO_IDS.filter((_, index) => (mask & (1 << index)) !== 0);
    const alive = new Set<string>(aliveHeroes);
    const facts = runSubset(content, analyses, aliveHeroes);
    const missing = missingFacts(facts, alive, analyses);
    if (missing.length > 0) {
      errors.push(`prototype BFS: subset [${aliveHeroes.join(',')}] cannot reach ${missing.join(', ')}`);
    }
  }
  return errors;
}

/** Helper used by tests: returns the reached facts for a single subset. */
export function simulateSubset(content: ContentDB, aliveHeroes: readonly string[]): PrototypeBfsResult {
  const analyses = analyzeRooms(content);
  const facts = runSubset(content, analyses, aliveHeroes as PrototypeHeroId[]);
  const reachedRooms = new Set<string>();
  for (const room of PROTOTYPE_ROOMS) if (roomReached(facts, room)) reachedRooms.add(room);
  if (roomReached(facts, STUB_ROOM_ID)) reachedRooms.add(STUB_ROOM_ID);
  return {
    alive: aliveHeroes,
    flags: facts.flags,
    storyBag: facts.storyBag,
    floors: facts.floors,
    reachedRooms,
    prototypeEnd: facts.prototypeEnd,
  };
}
