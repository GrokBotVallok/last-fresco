import type { ContentDB } from '../core/ContentLoader';
import { isTileBlocked } from '../core/roomRuntime';
import { Rng } from '../core/Rng';
import type { Action, EventDef, GameState, HeroState } from '../core/schemas';
import { groupMembers, heroById, mapGroup, mapHero } from '../core/state';
import { conditionsOk } from './Conditions';
import { expandEncounter } from './EncounterSystem';
import { clearFlag, setFlag } from './FlagSystem';
import {
  addFloorItem,
  bagAdd,
  bagRemove,
  carriedItems,
  grantItem,
  pickupFloorAction,
  removeOne,
} from './InventorySystem';
import { killHero, type PartyHooks } from './PartySystem';

export type BattleOutcome = 'victory' | 'flee' | 'retreat' | 'groupWipe';
export type LongActionOutcome = 'done' | 'interrupted' | 'cancelled';

export interface LongActionSpec {
  id: string;
  durationMs: number;
  fastDurationMs?: number;
  fastIfSecondGroupInRoom?: boolean;
  interruptOnEncounter?: boolean;
  labelKey?: string;
}

export type LongActionResult = LongActionOutcome | { result: LongActionOutcome; state?: GameState };

export interface EventIO {
  say(speaker: string, textKey: string): Promise<void>;
  qte(spec: { id: string; keys: string[]; windowMs: number }): Promise<boolean>;
  openNote(id: string): Promise<void>;
  openFresco(id: string, revealed: boolean): Promise<void>;
  startBattle(state: GameState, monsters: string[], boss: boolean): Promise<{ outcome: BattleOutcome; state: GameState }>;
  autosave(state: GameState): Promise<void>;
  ending(state: GameState): Promise<void>;
  sync(state: GameState): void;
  prototypeEnd?(state: GameState): Promise<void> | void;
  longAction?(spec: LongActionSpec, state: GameState): Promise<LongActionResult | void> | LongActionResult | void;
  openMap?(): Promise<void> | void;
  openSave?(): Promise<void> | void;
  fx?(spec: { kind: 'flash' | 'fade'; durationMs?: number }): Promise<void> | void;
}

export interface EventCtx {
  groupId: string;
  content: ContentDB;
  rng: Rng;
  god: boolean;
  signatureOf: (heroId: string) => string;
  /** Optional Session hooks so event deaths trigger GroupWipe/onBecomeActive. */
  hooks?: PartyHooks;
}

function branchActions(state: GameState, event: EventDef, ctx: EventCtx): Action[] | null {
  const conditionCtx = { groupId: ctx.groupId };
  if (!event.if || conditionsOk(state, event.if, conditionCtx)) return event.then;
  for (const branch of event.elseIf ?? []) {
    if (conditionsOk(state, branch.if, conditionCtx)) return branch.then;
  }
  return event.else ?? null;
}

function syncRng(state: GameState, rng: Rng): GameState {
  return { ...state, rngState: rng.getState() };
}

function hasSecondLivingGroupInRoom(state: GameState, groupId: string): boolean {
  const group = state.groups.find((entry) => entry.id === groupId);
  if (!group) return false;
  return state.groups.some(
    (entry) =>
      entry.id !== groupId &&
      entry.roomId === group.roomId &&
      entry.members.some((id) => heroById(state, id).alive),
  );
}

/** `say` with a dead hero id is skipped (PLAN §2.6). */
function isDeadSpeaker(state: GameState, ctx: EventCtx, speaker: string): boolean {
  if (!ctx.content.heroes.some((hero) => hero.id === speaker)) return false;
  const hero = state.heroes.find((entry) => entry.id === speaker);
  return !hero || !hero.alive;
}

function groupWiped(state: GameState, groupId: string): boolean {
  return !state.groups.some((entry) => entry.id === groupId);
}

function nearestFreeTile(
  state: GameState,
  ctx: EventCtx,
  roomId: string,
  origin: { x: number; y: number },
  taken: Set<string>,
): { x: number; y: number } {
  const runtime = ctx.content.runtime.find((entry) => entry.id === roomId);
  if (!runtime) return origin;
  const seen = new Set<string>([`${origin.x},${origin.y}`]);
  const queue: { x: number; y: number }[] = [origin];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) break;
    const key = `${cur.x},${cur.y}`;
    const blocked = isTileBlocked(runtime, state.flags, cur.x, cur.y);
    if (!blocked && !taken.has(key)) return cur;
    if (blocked && (cur.x !== origin.x || cur.y !== origin.y)) continue;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nextKey = `${nx},${ny}`;
      if (seen.has(nextKey)) continue;
      if (nx < 0 || ny < 0 || nx >= runtime.width || ny >= runtime.height) continue;
      seen.add(nextKey);
      queue.push({ x: nx, y: ny });
    }
  }
  return origin;
}

function applyTeleport(
  state: GameState,
  ctx: EventCtx,
  spec: { room: string; spawn: string; groups?: 'active' | 'all'; otherSpawn?: string },
): GameState {
  const spawn = ctx.content.spawns[spec.room]?.[spec.spawn];
  if (!spawn) throw new Error(`spawn:${spec.room}:${spec.spawn}`);
  const activeId = state.activeGroupId;
  if (!state.groups.some((entry) => entry.id === activeId)) return state;
  let next = mapGroup(state, activeId, (entry) => ({
    ...entry,
    roomId: spec.room,
    x: spawn.x,
    y: spawn.y,
  }));
  if (spec.groups === 'all') {
    const otherOrigin = spec.otherSpawn
      ? ctx.content.spawns[spec.room]?.[spec.otherSpawn]
      : spawn;
    if (!otherOrigin) throw new Error(`spawn:${spec.room}:${spec.otherSpawn}`);
    const taken = new Set<string>([`${spawn.x},${spawn.y}`]);
    for (const group of state.groups) {
      if (group.id === activeId) continue;
      if (!group.members.some((id) => heroById(next, id).alive)) continue;
      const pos = nearestFreeTile(next, ctx, spec.room, otherOrigin, taken);
      taken.add(`${pos.x},${pos.y}`);
      next = mapGroup(next, group.id, (entry) => ({
        ...entry,
        roomId: spec.room,
        x: pos.x,
        y: pos.y,
      }));
    }
  }
  if (!next.roomsVisited.includes(spec.room)) {
    next = { ...next, roomsVisited: [...next.roomsVisited, spec.room] };
  }
  return next;
}

async function applyDamage(state: GameState, ctx: EventCtx, target: string, amount: number): Promise<GameState> {
  const members = groupMembers(state, ctx.groupId).filter((hero) => hero.alive);
  if (members.length === 0) return state;
  let hero: HeroState | null;
  if (target === 'randomMember') {
    hero = members[ctx.rng.int(0, members.length - 1)] ?? null;
  } else if (target === 'leader' || target === 'firstAlive') {
    hero = members[0] ?? null;
  } else {
    // Named hero target: a dead/absent hero is not silently replaced by the leader.
    hero = members.find((entry) => entry.id === target) ?? null;
  }
  if (!hero) return state;
  const dealt = ctx.god ? 0 : amount;
  const hp = hero.hp - dealt;
  let next = mapHero(state, hero.id, (current) => ({ ...current, hp: Math.max(0, hp) }));
  if (hp <= 0 && !ctx.god) next = killHero(next, hero.id, { hooks: ctx.hooks });
  return syncRng(next, ctx.rng);
}

async function runActions(state: GameState, actions: Action[], ctx: EventCtx, io: EventIO): Promise<GameState> {
  let current = state;
  const conditionCtx = { groupId: ctx.groupId };
  for (const action of actions) {
    if ('say' in action) {
      if (!isDeadSpeaker(current, ctx, action.say.speaker)) {
        await io.say(action.say.speaker, action.say.text);
      }
    } else if ('qte' in action) {
      const ok = await io.qte({ id: action.qte.id, keys: action.qte.keys, windowMs: action.qte.windowMs });
      if (ok && action.qte.onPass) current = await runActions(current, action.qte.onPass, ctx, io);
      if (!ok && action.qte.onFail) current = await runActions(current, action.qte.onFail, ctx, io);
    } else if ('if' in action) {
      const branch = conditionsOk(current, action.if.if, conditionCtx) ? action.if.then : action.if.else;
      if (branch) current = await runActions(current, branch, ctx, io);
    } else if ('runEvent' in action) {
      const nested = ctx.content.events.find((entry) => entry.id === action.runEvent.event);
      if (nested) current = await runEvent(current, nested, ctx, io);
    } else if ('setFlag' in action) {
      current = setFlag(current, action.setFlag, true);
    } else if ('clearFlag' in action) {
      current = clearFlag(current, action.clearFlag);
    } else if ('incCounter' in action) {
      const onceFlag = action.incCounter.onceFlag;
      if (!onceFlag || current.flags[onceFlag] !== true) {
        const counters = {
          ...current.counters,
          [action.incCounter.name]: (current.counters[action.incCounter.name] ?? 0) + action.incCounter.by,
        };
        current = { ...current, counters };
        if (onceFlag) current = setFlag(current, onceFlag, true);
      }
    } else if ('damage' in action) {
      current = await applyDamage(current, ctx, action.damage.target, action.damage.amount);
    } else if ('heal' in action) {
      const members = groupMembers(current, ctx.groupId).filter((hero) => hero.alive);
      const lead = members[0];
      const targets =
        action.heal.target === 'all'
          ? members
          : members.filter((hero) => (action.heal.target === 'leader' ? hero.id === lead?.id : hero.id === action.heal.target));
      for (const hero of targets) {
        current = mapHero(current, hero.id, (entry) => ({
          ...entry,
          hp: Math.min(entry.maxHp, entry.hp + action.heal.amount),
        }));
      }
    } else if ('giveItem' in action) {
      const group = current.groups.find((entry) => entry.id === ctx.groupId);
      const to = action.giveItem.to ?? 'slot';
      if (to === 'bag') {
        current = bagAdd(current, action.giveItem.item);
      } else if (to === 'floor') {
        const roomId = action.giveItem.room ?? group?.roomId;
        if (roomId) {
          current = addFloorItem(current, roomId, action.giveItem.item, action.giveItem.x ?? group?.x ?? 0, action.giveItem.y ?? group?.y ?? 0);
        }
      } else {
        // `to: 'slot'`: first living member with a free slot; otherwise nothing is given.
        const granted = grantItem(current, ctx.groupId, action.giveItem.item, ctx.signatureOf);
        if (granted.ok) current = granted.state;
      }
    } else if ('removeItem' in action) {
      const from = action.removeItem.from;
      if (from === 'bag') {
        current = bagRemove(current, action.removeItem.item);
      } else if (from === 'group') {
        const group = current.groups.find((entry) => entry.id === ctx.groupId);
        const holder = group?.members.find((id) => carriedItems(heroById(current, id)).includes(action.removeItem.item));
        if (holder) current = removeOne(current, holder, action.removeItem.item);
      } else {
        const group = current.groups.find((entry) => entry.id === ctx.groupId);
        if (group) {
          const list = current.floorItems[group.roomId] ?? [];
          const index = list.findIndex((item) => item.itemId === action.removeItem.item);
          if (index >= 0) {
            const nextList = [...list.slice(0, index), ...list.slice(index + 1)];
            const floorItems = { ...current.floorItems };
            if (nextList.length > 0) floorItems[group.roomId] = nextList;
            else delete floorItems[group.roomId];
            current = { ...current, floorItems };
          }
        }
      }
    } else if ('pickupFloor' in action) {
      const group = current.groups.find((entry) => entry.id === ctx.groupId);
      if (group) {
        const x = action.pickupFloor.x ?? group.x;
        const y = action.pickupFloor.y ?? group.y;
        const result = pickupFloorAction(current, ctx.content, ctx.groupId, x, y, action.pickupFloor.item);
        current = result.state;
        if (result.picked.length === 0) {
          current = syncRng(current, ctx.rng);
          io.sync(current);
          return current;
        }
      }
    } else if ('addNote' in action) {
      if (!current.notesFound.includes(action.addNote)) {
        current = { ...current, notesFound: [...current.notesFound, action.addNote] };
      }
    } else if ('openNote' in action) {
      await io.openNote(action.openNote);
    } else if ('openFresco' in action) {
      await io.openFresco(action.openFresco.id, action.openFresco.revealed);
    } else if ('teleport' in action) {
      current = applyTeleport(current, ctx, action.teleport);
    } else if ('startBattle' in action) {
      const encounter = ctx.content.encounters.find((entry) => entry.id === action.startBattle.encounter);
      if (!encounter) throw new Error(`encounter:${action.startBattle.encounter}`);
      const monsters = expandEncounter(encounter);
      const boss =
        encounter.kind === 'boss' ||
        monsters.some((monsterId) => ctx.content.monsters.find((monster) => monster.id === monsterId)?.boss === true);
      current = syncRng(current, ctx.rng);
      io.sync(current);
      const fought = await io.startBattle(current, monsters, boss);
      current = fought.state;
      ctx.rng = Rng.fromState(current.rngState);
      io.sync(current);
      if (fought.outcome !== 'victory') return current;
    } else if ('autosave' in action) {
      current = syncRng(current, ctx.rng);
      await io.autosave(current);
    } else if ('ending' in action) {
      current = syncRng(current, ctx.rng);
      io.sync(current);
      await io.ending(current);
      return current;
    } else if ('longAction' in action) {
      const spec: LongActionSpec = { ...action.longAction };
      if (
        spec.fastIfSecondGroupInRoom === true &&
        spec.fastDurationMs != null &&
        hasSecondLivingGroupInRoom(current, ctx.groupId)
      ) {
        spec.durationMs = spec.fastDurationMs;
      }
      const raw = io.longAction ? await io.longAction(spec, current) : undefined;
      if (raw && typeof raw === 'object' && 'state' in raw && raw.state) {
        current = raw.state;
        ctx.rng = Rng.fromState(current.rngState);
      }
      const outcome: LongActionOutcome =
        typeof raw === 'string' ? raw : raw && typeof raw === 'object' && 'result' in raw ? raw.result : 'done';
      if (outcome !== 'done') {
        current = syncRng(current, ctx.rng);
        io.sync(current);
        return current;
      }
    } else if ('prototypeEnd' in action) {
      current = syncRng(current, ctx.rng);
      io.sync(current);
      if (io.prototypeEnd) await io.prototypeEnd(current);
      return current;
    } else if ('openMap' in action) {
      if (io.openMap) await io.openMap();
    } else if ('openSave' in action) {
      if (io.openSave) await io.openSave();
    } else if ('fx' in action) {
      if (io.fx) await io.fx({ kind: action.fx.kind, durationMs: action.fx.durationMs });
    }
    current = syncRng(current, ctx.rng);
    io.sync(current);
    // GroupWipe of the acting group stops the event immediately.
    if (groupWiped(current, ctx.groupId)) return current;
  }
  return syncRng(current, ctx.rng);
}

export async function runEvent(state: GameState, event: EventDef, ctx: EventCtx, io: EventIO): Promise<GameState> {
  const group = state.groups.find((entry) => entry.id === ctx.groupId);
  if (!group) return state;
  const actions = branchActions(state, event, ctx);
  if (!actions || actions.length === 0) return state;
  return runActions(state, actions, ctx, io);
}

export function eventById(content: ContentDB, id: string): EventDef {
  const event = content.events.find((entry) => entry.id === id);
  if (!event) throw new Error(`event:${id}`);
  return event;
}

export function leaderOf(state: GameState, groupId: string): string | null {
  const group = state.groups.find((entry) => entry.id === groupId);
  if (!group) return null;
  return group.members.find((id) => heroById(state, id).alive) ?? null;
}
