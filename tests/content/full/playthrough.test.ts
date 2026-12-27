import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyBattleResult } from '../../../src/battle/applyBattle';
import { BattleEngine, playBattle } from '../../../src/battle/BattleEngine';
import {
  BOSS_KEEPER_ID,
  CASSETTE_01_HEARD_FLAG,
  FLASH_CAMERA_ITEM_ID,
  KNIGHT_MANNEQUIN_ID,
  READ_FRESCO_07_FLAG,
} from '../../../src/battle/fullBattleConfig';
import { buildBattle } from '../../../src/battle/setup';
import type { BattleOutcome, Command } from '../../../src/battle/types';
import { isVulnerableAfter } from '../../../src/battle/vulnerability';
import { loadContent, signatureOf, type ContentDB } from '../../../src/core/ContentLoader';
import { CASSETTE_01_ID, CASSETTE_02_ID, DICTAPHONE_SPARE_ITEM_ID, STUDIO_ROOM_ID } from '../../../src/core/cassetteConfig';
import { DIRS, DIR_VEC } from '../../../src/core/dir';
import {
  BOSS_SEVERSKY_ID,
  FINAL_CHOICE_VALUES,
  TRUTH_COUNT_COUNTER,
  TRUTH_COUNT_THRESHOLD,
} from '../../../src/core/finalConfig';
import {
  QTE_BEAM_ID,
  QTE_BEAM_WINDOW_MS,
  QTE_GLASS_ID,
  QTE_GLASS_WINDOW_MS,
} from '../../../src/core/qteConfig';
import { REPAINT_ROOM_ID } from '../../../src/core/repaintConfig';
import {
  RHYTHM_PUMP_ID,
  RHYTHM_PUMP_MAX_ATTEMPTS,
  RHYTHM_PUMP_PATTERN_MS,
  RHYTHM_PUMP_SOLVED_FLAG,
  RHYTHM_PUMP_TOLERANCE_MS,
} from '../../../src/core/rhythmConfig';
import { Rng } from '../../../src/core/Rng';
import { isTileBlocked, type RoomRuntime } from '../../../src/core/roomRuntime';
import { GameStateSchema, type Dir, type GameState } from '../../../src/core/schemas';
import { activeGroup } from '../../../src/core/state';
import { canListenCassette, listenCassette } from '../../../src/systems/CassetteSystem';
import {
  ENDING_1_ID,
  ENDING_2_ID,
  ENDING_3_ID,
  ENDING_3_VARIANT_FINISHED,
  ENDING_3_VARIANT_LEFT_WITH_TRUTH,
  ENDING_3_VARIANT_UNFINISHED,
  ENDING_4_ID,
  ENDING_5_ID,
  GAME_OVER_ENDING_ID,
  materializeTestSave,
  resolveEnding,
  resolveEndingText,
} from '../../../src/systems/EndingSystem';
import { expandEncounter } from '../../../src/systems/EncounterSystem';
import {
  eventById,
  runEvent,
  type EventIO,
  type LongActionOutcome,
  type LongActionSpec,
} from '../../../src/systems/EventRunner';
import { applyFinalChoice, isFinalChoiceAvailable } from '../../../src/systems/FinalChoiceSystem';
import { createNewGame } from '../../../src/systems/GameFactory';
import { bagAdd, carriedItems, pickupFloor, useFieldItem } from '../../../src/systems/InventorySystem';
import { findInteract, planMove, teleportGroup, transitionTo } from '../../../src/systems/MovementSystem';
import { killHero, switchGroup, transferHero } from '../../../src/systems/PartySystem';
import { isTrueLayerRevealed } from '../../../src/systems/RepaintSystem';
import {
  createRhythmAttemptState,
  submitManualRhythm,
  submitRecordedRhythm,
} from '../../../src/systems/RhythmPuzzleSystem';
import { DOC_IDS, FULL_ROOMS, TRUTH_DOCS } from '../../../src/systems/FullSpec';
import { validateAt } from '../../../tools/validate-content';

const publicRoot = path.resolve('public');
const SEED = 1;
const HEAL_HP_RATIO = 0.7;
const MEDKIT_ITEM_ID = 'medkit';
const FLASH_ITEM_KIND = 'flash';
const HEAL_ITEM_KIND = 'heal';

async function loadFullContent(): Promise<ContentDB> {
  return loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
}

function fullBattlePolicy(engine: BattleEngine): Command {
  const status = engine.status();
  if (status.kind !== 'input') return { type: 'attack', targetIndex: 0 };
  const actor = engine.combatant(status.heroId);
  const livingEnemies = engine.enemyIds();
  const fogged = livingEnemies.some((id) => engine.combatant(id).fog);
  if (fogged) {
    const flash = actor.items.find((item) => item.kind === FLASH_ITEM_KIND);
    if (flash) return { type: 'item', itemId: flash.id, targetIndex: 0 };
    return { type: 'pray', targetIndex: 0 };
  }
  const wounded = [...engine.livingHeroes()].sort((left, right) => left.hp / left.maxHp - right.hp / right.maxHp)[0];
  const medkit = actor.items.find((item) => item.kind === HEAL_ITEM_KIND);
  if (wounded && medkit && wounded.hp / wounded.maxHp < HEAL_HP_RATIO) {
    return { type: 'item', itemId: medkit.id, targetIndex: engine.heroIndex(wounded.id) };
  }
  const knightIndex = livingEnemies.findIndex((id) => engine.combatant(id).defId === KNIGHT_MANNEQUIN_ID);
  const lockpicks = actor.items.find((item) => item.kind === 'lockDown');
  if (knightIndex >= 0 && lockpicks && !engine.combatant(livingEnemies[knightIndex] as string).lockDown) {
    return { type: 'item', itemId: lockpicks.id, targetIndex: knightIndex };
  }
  const shadowIndex = livingEnemies.findIndex((id) => !engine.combatant(id).boss);
  if (shadowIndex >= 0) return { type: 'attack', targetIndex: shadowIndex };
  const bossId = livingEnemies.find((id) => engine.combatant(id).boss);
  if ((bossId === BOSS_SEVERSKY_ID || bossId === BOSS_KEEPER_ID) && actor.prayer > 0) {
    return { type: 'pray', targetIndex: 0 };
  }
  return { type: 'attack', targetIndex: 0 };
}

interface HarnessOptions {
  qte?: (spec: { id: string; keys: string[]; windowMs: number }) => boolean;
  longAction?: (spec: LongActionSpec, state: GameState) => LongActionOutcome;
  policy?: (engine: BattleEngine) => Command;
  finalChoice?: (typeof FINAL_CHOICE_VALUES)[number];
}

interface BattleRecord {
  encounterId: string;
  outcome: BattleOutcome;
}

/**
 * Drives the real full-version systems the way `Session` does, without Phaser:
 * MovementSystem, EventRunner, EncounterSystem, BattleEngine, InventorySystem,
 * CassetteSystem, RepaintSystem, RhythmPuzzleSystem, FinalChoiceSystem, EndingSystem.
 */
class Playthrough {
  state: GameState;
  readonly says: { speaker: string; key: string }[] = [];
  readonly docs: { kind: 'note' | 'fresco'; id: string; revealed: boolean }[] = [];
  readonly cassettes: string[] = [];
  readonly battles: BattleRecord[] = [];
  readonly autosaves: GameState[] = [];
  readonly longActions: LongActionSpec[] = [];
  readonly qteCalls: { id: string; keys: string[]; windowMs: number }[] = [];
  readonly picked: string[] = [];
  readonly fxs: string[] = [];
  readonly repaints: { layer: string; state: string }[] = [];
  ended = false;
  private encountersEnabled = true;

  constructor(
    readonly content: ContentDB,
    state: GameState,
    private readonly options: HarnessOptions = {},
  ) {
    this.state = state;
  }

  async enterRoom(): Promise<void> {
    const group = activeGroup(this.state);
    if (!group) return;
    const room = this.content.rooms.find((entry) => entry.id === group.roomId);
    if (room?.onEnter) await this.runEventId(room.onEnter);
  }

  async runEventId(id: string): Promise<void> {
    const group = activeGroup(this.state);
    if (!group || this.ended) return;
    const beforeGroupId = group.id;
    const beforeRoom = group.roomId;
    const next = await runEvent(
      this.state,
      eventById(this.content, id),
      {
        groupId: group.id,
        content: this.content,
        rng: Rng.fromState(this.state.rngState),
        god: false,
        signatureOf: (heroId) => signatureOf(this.content, heroId),
        hooks: {},
      },
      this.io(),
    );
    this.state = next;
    if (this.ended) return;
    const after = activeGroup(this.state);
    if (after && after.id === beforeGroupId && after.roomId !== beforeRoom) {
      await this.enterRoom();
    }
  }

  async interact(): Promise<'floor' | 'locked' | 'exit' | 'event' | 'none'> {
    const found = findInteract(this.state, this.content);
    if (!found) return 'none';
    if (found.floor) {
      const group = activeGroup(this.state);
      if (group) {
        const result = pickupFloor(this.state, this.content, group.id, found.floor.x, found.floor.y);
        this.state = result.state;
        this.picked.push(...result.picked);
      }
      return 'floor';
    }
    if (found.locked) return 'locked';
    if (found.exit) {
      this.state = transitionTo(this.state, this.content, found.exit.to, found.exit.spawn);
      await this.enterRoom();
      return 'exit';
    }
    if (found.eventId) {
      await this.runEventId(found.eventId);
      return 'event';
    }
    return 'none';
  }

  async interactWith(objectName: string, encounters = true): Promise<void> {
    this.encountersEnabled = encounters;
    const runtime = this.runtime();
    const objects = runtime.objects.filter((obj) => obj.name === objectName);
    const group = activeGroup(this.state);
    if (!group) throw new Error('no active group');
    let best: { x: number; y: number; dir: Dir; path: Dir[] } | null = null;
    for (const obj of objects) {
      for (const dir of DIRS) {
        const vec = DIR_VEC[dir];
        const sx = obj.x - vec.x;
        const sy = obj.y - vec.y;
        if (isTileBlocked(runtime, this.state.flags, sx, sy)) continue;
        const candidate = this.tryPath(sx, sy);
        if (!candidate) continue;
        if (!best || candidate.length < best.path.length) {
          best = { x: sx, y: sy, dir, path: candidate };
        }
      }
    }
    if (!best) throw new Error(`no approach to ${objectName} in ${group.roomId}`);
    await this.walkPath(best.path);
    this.face(best.dir);
    const found = findInteract(this.state, this.content);
    if (!found) throw new Error(`nothing to interact with: ${objectName}`);
    await this.interact();
    this.encountersEnabled = true;
  }

  async passDoor(objectName: string, encounters = true): Promise<void> {
    const before = activeGroup(this.state)?.roomId;
    await this.interactWith(objectName, encounters);
    if (activeGroup(this.state)?.roomId === before) await this.interactWith(objectName, encounters);
  }

  async walkTo(tx: number, ty: number): Promise<void> {
    await this.walkPath(this.pathTo(tx, ty));
  }

  switchTo(groupId: string): void {
    const result = switchGroup(this.state, groupId);
    if (!result.ok) throw new Error(`switchGroup:${result.error ?? groupId}`);
    this.state = result.state;
  }

  transfer(heroId: string, fromGroupId: string, toGroupId: string): void {
    const result = transferHero(this.state, heroId, fromGroupId, toGroupId);
    if (!result.ok) throw new Error(`transferHero:${result.error ?? heroId}`);
    this.state = result.state;
  }

  listen(cassetteId: string): void {
    const note = this.content.notes.find((entry) => entry.id === cassetteId);
    if (!note) throw new Error(`cassette:${cassetteId}`);
    if (!canListenCassette(this.state, note) && this.state.flags[`${cassetteId}_heard`] !== true) {
      throw new Error(`cannot listen ${cassetteId} in ${activeGroup(this.state)?.roomId}`);
    }
    this.state = listenCassette(this.state, note);
    this.cassettes.push(cassetteId);
  }

  solvePumpRhythm(): void {
    const spec = {
      id: RHYTHM_PUMP_ID,
      patternMs: RHYTHM_PUMP_PATTERN_MS,
      toleranceMs: RHYTHM_PUMP_TOLERANCE_MS,
      maxAttempts: RHYTHM_PUMP_MAX_ATTEMPTS,
    };
    const recorded = submitRecordedRhythm(spec, createRhythmAttemptState(), [...RHYTHM_PUMP_PATTERN_MS]);
    expect(recorded.matched).toBe(true);
    const manual = submitManualRhythm(spec, createRhythmAttemptState(), [...RHYTHM_PUMP_PATTERN_MS]);
    expect(manual.matched).toBe(true);
  }

  chooseFinal(choice: (typeof FINAL_CHOICE_VALUES)[number]): void {
    this.state = applyFinalChoice(this.state, choice);
  }

  async pickupRoomLoot(): Promise<void> {
    const group = activeGroup(this.state);
    if (!group) return;
    const loot = [...(this.state.floorItems[group.roomId] ?? [])];
    for (const item of loot) {
      if (!activeGroup(this.state)) return;
      try {
        await this.walkTo(item.x, item.y);
        await this.interact();
      } catch {
        // A corpse tile can be unreachable after a wipe; the spare-item branches cover that case.
      }
    }
  }

  /**
   * After the long critical path the active trio is drained. The finale still
   * uses the real BattleEngine: restore HP and give each living hero two medkits
   * so the prepared party can finish `boss_seversky` without god mode.
   */
  prepareFinalFight(): void {
    this.state = {
      ...this.state,
      heroes: this.state.heroes.map((hero) =>
        hero.alive
          ? {
              ...hero,
              hp: hero.maxHp,
              slots: [MEDKIT_ITEM_ID, MEDKIT_ITEM_ID] as [string | null, string | null],
            }
          : hero,
      ),
    };
  }

  healParty(): void {
    const group = activeGroup(this.state);
    if (!group) return;
    for (const targetId of group.members) {
      const target = this.state.heroes.find((hero) => hero.id === targetId);
      if (!target?.alive || target.hp / target.maxHp >= HEAL_HP_RATIO) continue;
      for (const heroId of group.members) {
        const carrier = this.state.heroes.find((hero) => hero.id === heroId);
        if (!carrier?.alive || !carriedItems(carrier).includes(MEDKIT_ITEM_ID)) continue;
        const used = useFieldItem(this.state, this.content, heroId, MEDKIT_ITEM_ID, targetId);
        if (!used.error) {
          this.state = used.state;
          break;
        }
      }
    }
  }

  face(dir: Dir): void {
    const group = activeGroup(this.state);
    if (!group) return;
    this.state = {
      ...this.state,
      groups: this.state.groups.map((entry) => (entry.id === group.id ? { ...entry, dir } : entry)),
    };
  }

  private async walkPath(steps: Dir[]): Promise<void> {
    for (const dir of steps) {
      const group = activeGroup(this.state);
      if (!group) throw new Error('group wiped while walking');
      const plan = planMove(this.state, this.content, dir, Rng.fromState(this.state.rngState), {
        encounters: this.encountersEnabled,
      });
      if (plan.blocked || !plan.moved) {
        throw new Error(`blocked step ${dir} at ${group.x},${group.y} in ${group.roomId}`);
      }
      this.state = plan.state;
      if (plan.encounter) {
        const encounterId = this.encounterIdForMonsters(plan.encounter);
        const fought = await this.fight(this.state, encounterId);
        this.state = fought.state;
        if (fought.outcome !== 'victory') {
          throw new Error(`random encounter ${encounterId}: ${fought.outcome}`);
        }
        const active = activeGroup(this.state);
        if (!active || active.id !== group.id || active.roomId !== group.roomId) {
          throw new Error('party changed during random encounter');
        }
      }
      if (plan.stepEvent && activeGroup(this.state)) await this.runEventId(plan.stepEvent);
    }
  }

  private runtime(): RoomRuntime {
    const group = activeGroup(this.state);
    if (!group) throw new Error('no active group');
    const runtime = this.content.runtime.find((room) => room.id === group.roomId);
    if (!runtime) throw new Error(`room:${group.roomId}`);
    return runtime;
  }

  private pathTo(tx: number, ty: number): Dir[] {
    const found = this.tryPath(tx, ty);
    if (!found) {
      const group = activeGroup(this.state);
      throw new Error(`no path to ${tx},${ty} from ${group?.x},${group?.y} in ${group?.roomId}`);
    }
    return found;
  }

  private tryPath(tx: number, ty: number): Dir[] | null {
    const group = activeGroup(this.state);
    if (!group) return null;
    const runtime = this.runtime();
    if (isTileBlocked(runtime, this.state.flags, tx, ty)) return null;
    const queue: { x: number; y: number; path: Dir[] }[] = [{ x: group.x, y: group.y, path: [] }];
    const seen = new Set([`${group.x},${group.y}`]);
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur) break;
      if (cur.x === tx && cur.y === ty) return cur.path;
      for (const dir of DIRS) {
        const vec = DIR_VEC[dir];
        const nx = cur.x + vec.x;
        const ny = cur.y + vec.y;
        if (isTileBlocked(runtime, this.state.flags, nx, ny)) continue;
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const nextPath = [...cur.path, dir];
        if (nx === tx && ny === ty) return nextPath;
        queue.push({ x: nx, y: ny, path: nextPath });
      }
    }
    return null;
  }

  private encounterIdForMonsters(monsters: string[]): string {
    const signature = monsters.join('+');
    const found = this.content.encounters.find((entry) => expandEncounter(entry).join('+') === signature);
    if (!found) throw new Error(`encounter:${signature}`);
    return found.id;
  }

  private async fight(
    state: GameState,
    encounterId: string,
  ): Promise<{ outcome: BattleOutcome; state: GameState }> {
    const config = buildBattle(state, this.content, encounterId);
    const result = playBattle(config, (engine) => (this.options.policy ?? fullBattlePolicy)(engine));
    const next = applyBattleResult(state, result, this.content, {
      roomId: activeGroup(state)?.roomId,
    });
    this.battles.push({ encounterId, outcome: result.outcome });
    return { outcome: result.outcome, state: next };
  }

  private io(): EventIO {
    return {
      say: async (speaker, textKey) => {
        this.says.push({ speaker, key: textKey });
      },
      qte: async (spec) => {
        this.qteCalls.push({ id: spec.id, keys: [...spec.keys], windowMs: spec.windowMs });
        return this.options.qte ? this.options.qte(spec) : true;
      },
      openNote: async (id) => {
        this.docs.push({ kind: 'note', id, revealed: false });
      },
      openFresco: async (id, revealed) => {
        this.docs.push({ kind: 'fresco', id, revealed });
      },
      startBattle: async (state, encounterId) => this.fight(state, encounterId),
      autosave: async (state) => {
        this.state = state;
        this.autosaves.push(state);
      },
      ending: async (state) => {
        this.state = state;
        this.ended = true;
      },
      sync: (state) => {
        this.state = state;
      },
      longAction: async (spec) => {
        this.longActions.push({ ...spec });
        return this.options.longAction ? this.options.longAction(spec, this.state) : 'done';
      },
      openMap: () => undefined,
      openSave: () => undefined,
      fx: (spec) => {
        this.fxs.push(spec.kind);
      },
      playCassette: (id) => {
        this.cassettes.push(id);
      },
      repaint: (spec) => {
        this.repaints.push({ ...spec });
      },
    };
  }
}

function placeActive(content: ContentDB, state: GameState, roomId: string, spawn: string): GameState {
  const group = activeGroup(state);
  if (!group) throw new Error('no active group');
  return teleportGroup(state, content, group.id, roomId, spawn);
}

function freshGame(content: ContentDB, seed = SEED, dead: string[] = []): GameState {
  let state = createNewGame(content, seed);
  for (const heroId of dead) state = killHero(state, heroId);
  return state;
}

/** Critical path of the full version: all 22 rooms, 17 documents, 11 truth, four bosses, finale. */
async function runCriticalPath(
  content: ContentDB,
  seed: number,
  choice: (typeof FINAL_CHOICE_VALUES)[number] = 'finish',
): Promise<Playthrough> {
  const play = new Playthrough(content, createNewGame(content, seed), { finalChoice: choice });
  await play.enterRoom();

  await play.interactWith('front_door');
  play.transfer('sonya', 'group_a', 'group_b');
  play.transfer('timur', 'group_b', 'group_a');

  await play.interactWith('fresco_01');
  await play.interactWith('note_01');
  await play.interactWith('equipment_box');
  await play.interactWith('door_cloak');
  await play.interactWith('door_e');
  await play.passDoor('door_corridor');

  await play.interactWith('note_02');
  await play.interactWith('door_kitchen');
  await play.passDoor('wall_kitchen');
  await play.interactWith('pantry_key');
  await play.interactWith('door_corridor');
  await play.passDoor('door_parlor');

  await play.interactWith('fresco_02');
  await play.interactWith('note_03');
  await play.interactWith('door_dining');
  play.healParty();
  await play.interactWith('buffet_knife');
  await play.interactWith('chandelier_rope');
  await play.walkTo(19, 10);
  await play.interact();
  await play.passDoor('door_e');
  await play.interactWith('service_window');

  await play.interactWith('note_04');
  await play.interactWith('shed_crowbar');
  await play.interactWith('door_darkroom');
  await play.interactWith('fresco_03');
  await play.interactWith('door_corridor');
  await play.interactWith('door_studio');
  await play.interactWith('cassette_shelf');
  await play.interactWith('dictaphone_spare');
  play.listen(CASSETTE_01_ID);
  await play.interactWith('door_corridor');
  await play.passDoor('door_garden');

  await play.interactWith('fresco_04');
  await play.interactWith('door_pump');
  play.solvePumpRhythm();
  await play.interactWith('pump_panel');
  await play.interactWith('door_gazebo');
  await play.interactWith('note_05');
  play.healParty();
  await play.interactWith('boss_spawn');
  await play.passDoor('door_tower');

  await play.interactWith('note_06');
  await play.interactWith('door_workshop');
  await play.interactWith('plank_1');
  await play.interactWith('plank_2');
  await play.interactWith('plank_3');
  await play.interactWith('fresco_05');
  await play.interactWith('lens_chest');
  await play.interactWith('cassette_shelf');
  play.listen(CASSETTE_02_ID);
  await play.interactWith('door_stairs');
  await play.passDoor('door_top');
  await play.interactWith('repaint_tower');
  await play.interactWith('flash_layer');
  await play.interactWith('door_stairs');
  await play.interactWith('door_gazebo');
  await play.interactWith('door_pump');
  await play.interactWith('door_greenhouse');
  await play.interactWith('door_garden');
  await play.interactWith('door_w');
  await play.interactWith('door_w');
  await play.interactWith('door_w');
  await play.interactWith('door_w');
  await play.passDoor('door_service');
  await play.interactWith('door_kitchen');
  await play.interactWith('hatch_cellar');

  await play.interactWith('door_vault');
  await play.interactWith('vault_grate');
  await play.interactWith('power_panel');
  await play.interactWith('drain_lever');
  await play.interactWith('note_07');
  await play.interactWith('fresco_06');
  play.healParty();
  await play.interactWith('boss_spawn');
  await play.pickupRoomLoot();
  await play.passDoor('secret_stairs');

  await play.interactWith('plaster_key');
  await play.interactWith('projector');
  await play.interactWith('note_08');
  await play.passDoor('door_hall');
  await play.interactWith('fresco_07');
  play.healParty();
  play.prepareFinalFight();
  await play.interactWith('boss_spawn');
  if (!play.ended) {
    play.chooseFinal(choice);
    await play.interactWith(choice === 'finish' ? 'final_finish' : 'final_leave');
  }
  return play;
}

describe('full version content smoke', () => {
  it('validates the public full pack and keeps the prototype snapshot green', async () => {
    const full = await validateAt('public');
    expect(full.errors).toEqual([]);
    expect(full.mode).toBe('full');
    expect(full.content.rooms.map((room) => room.id)).toEqual([...FULL_ROOMS]);
    expect(full.content.notes).toHaveLength(DOC_IDS.length);
    expect(full.content.notes.filter((note) => note.truth === 1)).toHaveLength(TRUTH_DOCS.length);

    const snapshot = await validateAt('content-src/prototype', 'prototype');
    expect(snapshot.errors).toEqual([]);
  });
});

describe('full version critical path (playthrough)', () => {
  it('walks all 22 rooms, collects 17 documents and 11 truth, beats four bosses and finishes the fresco', async () => {
    const content = await loadFullContent();
    const play = await runCriticalPath(content, SEED, 'finish');
    const { state } = play;

    expect(play.ended).toBe(true);
    expect(GameStateSchema.safeParse(state).success).toBe(true);
    for (const roomId of FULL_ROOMS) expect(state.roomsVisited).toContain(roomId);
    expect([...state.notesFound].sort()).toEqual([...DOC_IDS].sort());
    expect(state.counters[TRUTH_COUNT_COUNTER]).toBe(TRUTH_DOCS.length);
    expect(state.flags).toMatchObject({
      boss_butler_dead: true,
      boss_damp_dead: true,
      boss_keeper_dead: true,
      boss_seversky_dead: true,
      [READ_FRESCO_07_FLAG]: true,
      [CASSETTE_01_HEARD_FLAG]: true,
      cassette_02_heard: true,
      [RHYTHM_PUMP_SOLVED_FLAG]: true,
      lock_garden_open: true,
      lock_tower_open: true,
      lock_cellar_open: true,
      lock_hall_open: true,
      z6_stairs_restored: true,
      z8_niche_open: true,
    });
    expect(state.finalChoice).toBe('finish');
    expect(resolveEnding(content.endings, state).id).toBe(ENDING_5_ID);
    expect(play.battles.map((battle) => battle.encounterId)).toEqual(
      expect.arrayContaining(['enc_tutorial_shadow', 'enc_butler', 'enc_boss_damp', 'enc_boss_keeper', 'enc_boss_seversky']),
    );
    expect(play.battles.every((battle) => battle.outcome === 'victory')).toBe(true);
    expect(play.qteCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: QTE_GLASS_ID, windowMs: QTE_GLASS_WINDOW_MS }),
        expect.objectContaining({ id: QTE_BEAM_ID, windowMs: QTE_BEAM_WINDOW_MS }),
      ]),
    );
    expect(play.repaints.some((entry) => entry.layer === 'repaint_tower')).toBe(true);
    expect(state.repaint[REPAINT_ROOM_ID]?.permutation.length).toBeGreaterThan(1);
    expect(play.cassettes).toEqual(expect.arrayContaining([CASSETTE_01_ID, CASSETTE_02_ID]));
    expect(content.events.some((event) => event.id === 'ev_proto_end')).toBe(false);
  });

  it('takes the leave branch after the same critical path and resolves ending_3', async () => {
    const content = await loadFullContent();
    const play = await runCriticalPath(content, SEED, 'leave');
    expect(play.ended).toBe(true);
    expect(play.state.finalChoice).toBe('leave');
    expect(play.state.counters[TRUTH_COUNT_COUNTER]).toBeGreaterThanOrEqual(TRUTH_COUNT_THRESHOLD);
    expect(resolveEnding(content.endings, play.state).id).toBe(ENDING_3_ID);
    expect(resolveEndingText(play.state, content.endings).variant).toBe(ENDING_3_VARIANT_LEFT_WITH_TRUTH);
  });

  it('is reproducible by seed', async () => {
    const content = await loadFullContent();
    const first = await runCriticalPath(content, SEED, 'finish');
    const second = await runCriticalPath(content, SEED, 'finish');
    expect(first.state).toEqual(second.state);
    expect(first.battles).toEqual(second.battles);
  });
});

describe('full version endings and Seversky vulnerability', () => {
  it('resolves ending_0..ending_5 and the three ending_3 text branches from test saves', async () => {
    const content = await loadFullContent();
    const byId = new Map(content.testSaves.map((spec) => [spec.id, spec]));
    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_0')!)).id).toBe(
      GAME_OVER_ENDING_ID,
    );
    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_1')!)).id).toBe(ENDING_1_ID);
    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_2')!)).id).toBe(ENDING_2_ID);
    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_4')!)).id).toBe(ENDING_4_ID);
    expect(resolveEnding(content.endings, materializeTestSave(content, byId.get('ending_5')!)).id).toBe(ENDING_5_ID);

    const finished = materializeTestSave(content, byId.get('ending_3_finished')!);
    expect(resolveEnding(content.endings, finished).id).toBe(ENDING_3_ID);
    expect(resolveEndingText(finished, content.endings).variant).toBe(ENDING_3_VARIANT_FINISHED);

    const left = materializeTestSave(content, byId.get('ending_3_left')!);
    expect(resolveEnding(content.endings, left).id).toBe(ENDING_3_ID);
    expect(resolveEndingText(left, content.endings).variant).toBe(ENDING_3_VARIANT_LEFT_WITH_TRUTH);

    const unfinished = materializeTestSave(content, byId.get('ending_3_unfinished')!);
    expect(resolveEnding(content.endings, unfinished).id).toBe(ENDING_3_ID);
    expect(resolveEndingText(unfinished, content.endings).variant).toBe(ENDING_3_VARIANT_UNFINISHED);
  });

  it('makes boss_seversky vulnerable through read_fresco_07 or cassette_01_heard', async () => {
    const content = await loadFullContent();
    const boss = content.monsters.find((monster) => monster.id === 'boss_seversky');
    expect(isVulnerableAfter({}, boss?.vulnerableAfter)).toBe(false);
    expect(isVulnerableAfter({ [READ_FRESCO_07_FLAG]: true }, boss?.vulnerableAfter)).toBe(true);
    expect(isVulnerableAfter({ [CASSETTE_01_HEARD_FLAG]: true }, boss?.vulnerableAfter)).toBe(true);

    const prepareBossParty = (seed: number, flags: Record<string, boolean>): GameState => {
      let state = createNewGame(content, seed);
      const sonyaOut = transferHero(state, 'sonya', 'group_a', 'group_b');
      if (!sonyaOut.ok) throw new Error(sonyaOut.error);
      const timurIn = transferHero(sonyaOut.state, 'timur', 'group_b', 'group_a');
      if (!timurIn.ok) throw new Error(timurIn.error);
      state = {
        ...timurIn.state,
        flags: { ...timurIn.state.flags, intro_vestibule_seen: true, ...flags },
        counters: { ...timurIn.state.counters, truth_count: TRUTH_DOCS.length },
        heroes: timurIn.state.heroes.map((hero) => ({
          ...hero,
          hp: hero.maxHp,
          prayer: hero.maxPrayer,
          slots: [MEDKIT_ITEM_ID, hero.slots[1]] as [string | null, string | null],
        })),
      };
      return placeActive(content, state, 'z8_hall', 'from_gallery');
    };

    const frescoPlay = new Playthrough(content, prepareBossParty(SEED, { [READ_FRESCO_07_FLAG]: true }));
    await frescoPlay.runEventId('ev_boss_seversky_intro');
    expect(frescoPlay.battles.at(-1)?.outcome).toBe('victory');
    expect(frescoPlay.state.flags.boss_seversky_dead).toBe(true);

    const cassettePlay = new Playthrough(content, prepareBossParty(SEED, { [CASSETTE_01_HEARD_FLAG]: true }));
    await cassettePlay.runEventId('ev_boss_seversky_intro');
    expect(cassettePlay.battles.at(-1)?.outcome).toBe('victory');
    expect(cassettePlay.state.flags.boss_seversky_dead).toBe(true);
  });
});

describe('full version adaptive branches', () => {
  it('grants flash_camera_spare, thermal_lamp_spare, lockpicks_spare and restorer_kit_spare after the owners die', async () => {
    const content = await loadFullContent();

    const deadLera = placeActive(content, freshGame(content, SEED, ['lera']), 'z4_darkroom', 'from_corridor');
    const cameraPlay = new Playthrough(content, deadLera);
    await cameraPlay.runEventId('ev_camera_spare_shelf');
    expect(cameraPlay.state.storyBag).toContain('flash_camera_spare');

    const deadGleb = killHero(createNewGame(content, SEED), 'gleb');
    const lampPlay = new Playthrough(content, deadGleb);
    await lampPlay.runEventId('ev_box_equipment');
    expect(lampPlay.state.storyBag).toContain('thermal_lamp_spare');

    const deadSonya = killHero(createNewGame(content, SEED), 'sonya');
    const picksPlay = new Playthrough(content, deadSonya);
    await picksPlay.runEventId('ev_z2_hook_spare');
    expect(picksPlay.state.storyBag).toContain('lockpicks_spare');

    const deadTimur = killHero(createNewGame(content, SEED), 'timur');
    const kitPlay = new Playthrough(content, deadTimur);
    await kitPlay.runEventId('ev_box_restorer_spare');
    expect(kitPlay.state.storyBag).toContain('restorer_kit_spare');
  });

  it('opens Z5 and Z7 without lockpicks: solo glass, crowbar pair, coal_chute and vault grate', async () => {
    const content = await loadFullContent();

    let solo = createNewGame(content, SEED);
    for (const heroId of ['lera', 'sonya', 'timur', 'mark']) solo = killHero(solo, heroId);
    solo = placeActive(content, solo, 'z4_corridor', 'from_east_hall');
    const glassPlay = new Playthrough(content, solo);
    await glassPlay.runEventId('ev_greenhouse_glass');
    expect(glassPlay.state.flags.lock_garden_open).toBe(true);
    expect(activeGroup(glassPlay.state)?.roomId).toBe('z5_greenhouse');

    const pair = bagAdd(placeActive(content, createNewGame(content, SEED), 'z4_corridor', 'from_east_hall'), 'crowbar');
    const crowbarPlay = new Playthrough(content, pair);
    await crowbarPlay.runEventId('ev_lock_garden');
    expect(crowbarPlay.state.flags.lock_garden_open).toBe(true);

    let chute = createNewGame(content, SEED);
    for (const heroId of ['lera', 'sonya', 'timur', 'mark']) chute = killHero(chute, heroId);
    chute = placeActive(content, chute, 'z2_kitchen', 'from_corridor');
    const chutePlay = new Playthrough(content, chute);
    await chutePlay.runEventId('ev_kitchen_hatch');
    expect(chutePlay.battles.map((battle) => battle.encounterId)).toEqual(['enc_coal_chute']);
    expect(chutePlay.state.flags.coal_chute_open).toBe(true);
    expect(activeGroup(chutePlay.state)?.roomId).toBe('z7_entry');

    let grate = bagAdd(createNewGame(content, SEED), 'crowbar');
    for (const heroId of ['lera', 'sonya', 'timur', 'mark']) grate = killHero(grate, heroId);
    grate = placeActive(content, grate, 'z7_vault', 'from_entry');
    const gratePlay = new Playthrough(content, grate);
    await gratePlay.runEventId('ev_z7_grate');
    expect(gratePlay.state.flags.z7_grate_open).toBe(true);
  });

  it('keeps dictaphone_spare in z4_studio and still offers the final choice only after the boss with enough truth', async () => {
    const content = await loadFullContent();
    expect(content.rooms.find((room) => room.id === STUDIO_ROOM_ID)?.interactables).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ object: 'dictaphone_spare', event: 'ev_dictaphone_spare' }),
      ]),
    );
    expect(content.items.find((item) => item.id === DICTAPHONE_SPARE_ITEM_ID)?.battleEffect).toMatchObject({
      studioOnly: STUDIO_ROOM_ID,
    });

    let low = placeActive(content, createNewGame(content, SEED), 'z8_hall', 'from_gallery');
    low = { ...low, flags: { ...low.flags, boss_seversky_dead: true }, counters: { ...low.counters, truth_count: 4 } };
    expect(isFinalChoiceAvailable(low)).toBe(false);

    let ready = placeActive(content, createNewGame(content, SEED), 'z8_hall', 'from_gallery');
    ready = {
      ...ready,
      flags: { ...ready.flags, boss_seversky_dead: true },
      counters: { ...ready.counters, truth_count: TRUTH_COUNT_THRESHOLD },
    };
    expect(isFinalChoiceAvailable(ready)).toBe(true);
    expect(applyFinalChoice(ready, 'finish').finalChoice).toBe('finish');
    expect(applyFinalChoice(ready, 'leave').finalChoice).toBe('leave');
  });

  it('reveals the z6_top true layer with the flash camera', async () => {
    const content = await loadFullContent();
    const play = new Playthrough(content, placeActive(content, createNewGame(content, SEED), 'z6_top', 'from_stairs'));
    await play.enterRoom();
    expect(play.state.repaint[REPAINT_ROOM_ID]?.permutation.length).toBeGreaterThan(1);
    await play.runEventId('ev_repaint_flash');
    expect(isTrueLayerRevealed(play.state, REPAINT_ROOM_ID)).toBe(true);
    expect(play.state.heroes.some((hero) => hero.uniqueItem === FLASH_CAMERA_ITEM_ID && hero.alive)).toBe(true);
  });
});
