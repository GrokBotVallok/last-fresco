import type { ContentDB } from '../core/ContentLoader';
import { Rng } from '../core/Rng';
import type { Action, Condition, EventDef, GameState } from '../core/schemas';
import { activeGroup, groupMembers, heroById, mapHero } from '../core/state';
import { clearFlag, hasFlag, setFlag } from './FlagSystem';
import { grantItem, groupHasItem } from './InventorySystem';
import { transitionTo } from './MovementSystem';
import { killHero } from './PartySystem';

export type BattleOutcome = 'victory' | 'flee' | 'retreat' | 'groupWipe';

export interface EventIO {
  say(speaker: string, textKey: string): Promise<void>;
  qte(spec: { id: string; keys: string[]; windowMs: number }): Promise<boolean>;
  openNote(id: string): Promise<void>;
  openFresco(id: string, revealed: boolean): Promise<void>;
  startBattle(state: GameState, monsters: string[], boss: boolean): Promise<{ outcome: BattleOutcome; state: GameState }>;
  autosave(state: GameState): Promise<void>;
  ending(state: GameState): Promise<void>;
  sync(state: GameState): void;
}

export interface EventCtx {
  groupId: string;
  content: ContentDB;
  rng: Rng;
  god: boolean;
  signatureOf: (heroId: string) => string;
}

function conditionOk(state: GameState, condition: Condition, ctx: EventCtx): boolean {
  if ('groupHasItem' in condition) return groupHasItem(state, ctx.groupId, condition.groupHasItem);
  if ('flag' in condition) return hasFlag(state, condition.flag);
  if ('flagNot' in condition) return !hasFlag(state, condition.flagNot);
  return state.heroes.some((hero) => hero.id === condition.heroAlive && hero.alive);
}

function branchActions(state: GameState, event: EventDef, ctx: EventCtx): Action[] | null {
  if (!event.if || event.if.every((condition) => conditionOk(state, condition, ctx))) return event.then;
  for (const branch of event.elseIf ?? []) {
    if (branch.if.every((condition) => conditionOk(state, condition, ctx))) return branch.then;
  }
  return event.else ?? null;
}

function syncRng(state: GameState, rng: Rng): GameState {
  return { ...state, rngState: rng.getState() };
}

async function applyDamage(state: GameState, ctx: EventCtx, target: string, amount: number): Promise<GameState> {
  const members = groupMembers(state, ctx.groupId).filter((hero) => hero.alive);
  const first = members[0];
  if (!first) return state;
  let hero = first;
  if (target === 'randomMember') hero = members[ctx.rng.int(0, members.length - 1)] ?? hero;
  else if (target !== 'leader') hero = members.find((entry) => entry.id === target) ?? hero;
  const dealt = ctx.god ? 0 : amount;
  const hp = hero.hp - dealt;
  let next = mapHero(state, hero.id, (current) => ({ ...current, hp: Math.max(0, hp) }));
  if (hp <= 0 && !ctx.god) next = killHero(next, hero.id);
  return syncRng(next, ctx.rng);
}

async function runActions(state: GameState, actions: Action[], ctx: EventCtx, io: EventIO): Promise<GameState> {
  let current = state;
  for (const action of actions) {
    if ('say' in action) {
      await io.say(action.say.speaker, action.say.text);
    } else if ('qte' in action) {
      const ok = await io.qte({ id: action.qte.id, keys: action.qte.keys, windowMs: action.qte.windowMs });
      if (!ok && action.qte.onFail) current = await runActions(current, action.qte.onFail, ctx, io);
    } else if ('setFlag' in action) {
      current = setFlag(current, action.setFlag, true);
    } else if ('clearFlag' in action) {
      current = clearFlag(current, action.clearFlag);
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
      const granted = grantItem(current, ctx.groupId, action.giveItem.item, ctx.signatureOf);
      if (granted.ok) current = granted.state;
      else if (group) {
        current = {
          ...current,
          floorItems: [
            ...current.floorItems,
            { itemId: action.giveItem.item, roomId: group.roomId, x: group.x, y: group.y },
          ],
        };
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
      current = transitionTo(current, ctx.content, action.teleport.room, action.teleport.spawn);
    } else if ('startBattle' in action) {
      current = syncRng(current, ctx.rng);
      io.sync(current);
      const fought = await io.startBattle(current, action.startBattle.monsters, action.startBattle.boss === true);
      current = fought.state;
      ctx.rng = Rng.fromState(current.rngState);
      io.sync(current);
      if (fought.outcome !== 'victory') return current;
    } else if ('autosave' in action) {
      current = syncRng(current, ctx.rng);
      await io.autosave(current);
    } else {
      current = syncRng(current, ctx.rng);
      await io.ending(current);
    }
    current = syncRng(current, ctx.rng);
    io.sync(current);
    if (!activeGroup(current) && current.groups.length === 0) return current;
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
