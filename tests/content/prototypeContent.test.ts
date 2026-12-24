import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import { signatureOf } from '../../src/core/ContentLoader';
import { Rng } from '../../src/core/Rng';
import {
  EncounterSchema,
  EndingSchema,
  EventSchema,
  HeroDefSchema,
  I18nSchema,
  ItemSchema,
  ManifestSchema,
  MonsterSchema,
  NoteSchema,
  RoomSchema,
  TestSaveSchema,
  type Action,
  type Condition,
  type EventDef,
  type I18nTree,
} from '../../src/core/schemas';
import { activeGroup, mapHero } from '../../src/core/state';
import { t } from '../../src/core/i18n';
import { materializeTestSave, resolveEnding } from '../../src/systems/EndingSystem';
import { eventById, runEvent, type EventIO } from '../../src/systems/EventRunner';
import { createNewGame } from '../../src/systems/GameFactory';
import { setFlag } from '../../src/systems/FlagSystem';

const snapshotRoot = path.resolve('content-src/prototype');

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(snapshotRoot, file), 'utf8')) as T;
}

const manifest = ManifestSchema.parse(readJson('manifest.json'));
const heroes = HeroDefSchema.array().parse(readJson(manifest.files.heroes));
const items = ItemSchema.array().parse(readJson(manifest.files.items));
const rooms = RoomSchema.array().parse(readJson(manifest.files.rooms));
const events = EventSchema.array().parse(readJson(manifest.files.events));
const monsters = MonsterSchema.array().parse(readJson(manifest.files.monsters));
const encounters = EncounterSchema.array().parse(readJson(manifest.files.encounters));
const notes = NoteSchema.array().parse(readJson(manifest.files.notes));
const endings = EndingSchema.array().parse(readJson(manifest.files.endings));
const testSaves = TestSaveSchema.array().parse(readJson(manifest.files.testSaves));
const i18n = I18nSchema.parse(readJson(manifest.files.i18n)) as I18nTree;

function walkActions(actions: Action[] | undefined, visit: (action: Action) => void): void {
  for (const action of actions ?? []) {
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

function walkEvent(event: EventDef, visit: (action: Action) => void): void {
  walkActions(event.then, visit);
  for (const branch of event.elseIf ?? []) walkActions(branch.then, visit);
  walkActions(event.else, visit);
}

function conditionsFlags(condition: Condition): string[] {
  if ('flag' in condition) return [condition.flag];
  if ('flagNot' in condition) return [condition.flagNot];
  if ('anyOf' in condition) return condition.anyOf.flatMap(conditionsFlags);
  if ('allOf' in condition) return condition.allOf.flatMap(conditionsFlags);
  if ('not' in condition) return conditionsFlags(condition.not);
  return [];
}

/**
 * Real shipped content JSON/i18n for event behaviour tests. The maps arrive in
 * issue #22; start spawns use the canonical PLAN §3.2 coordinates only so
 * createNewGame can build a party for these unit tests (not for validation).
 */
function shippedContentForTest(): ContentDB {
  return {
    manifest,
    heroes,
    items,
    rooms,
    events,
    monsters,
    encounters,
    notes,
    endings,
    i18n,
    testSaves,
    runtime: [],
    spawns: {
      z1_porch: {
        party_a: { x: 14, y: 12 },
        party_b: { x: 15, y: 12 },
      },
    },
  };
}

function hasText(key: string): boolean {
  return t(i18n, key) !== key && t(i18n, key).length > 0;
}

function scriptIo() {
  const says: string[] = [];
  const opened: string[] = [];
  const fx: string[] = [];
  const io: EventIO = {
    say: async (_speaker, textKey) => {
      says.push(textKey);
    },
    qte: async () => true,
    openNote: async (id) => {
      opened.push(`note:${id}`);
    },
    openFresco: async (id, revealed) => {
      opened.push(`fresco:${id}:${revealed}`);
    },
    startBattle: async (state) => ({ outcome: 'victory', state }),
    autosave: async () => undefined,
    ending: async () => undefined,
    sync: () => undefined,
    fx: async (spec) => {
      fx.push(spec.kind);
    },
    longAction: async () => ({ result: 'done' as const }),
    openMap: async () => undefined,
    openSave: async () => undefined,
    prototypeEnd: async () => undefined,
  };
  return { io, says, opened, fx };
}

describe('prototype Z1-Z3 content JSON', () => {
  it('matches GameState v2 schemas and canonical entity sets in the snapshot', () => {
    expect(manifest.mode).toBe('prototype');
    expect(manifest.schemaVersion).toBe(2);
    expect(manifest.startRoom).toBe('z1_porch');
    expect(manifest.plan).toBe('content/plan.json');
    expect(manifest.groups).toEqual([
      { id: 'group_a', members: ['gleb', 'lera', 'sonya'], spawn: 'party_a' },
      { id: 'group_b', members: ['timur', 'mark'], spawn: 'party_b' },
    ]);
    expect(heroes.map((hero) => hero.id)).toEqual(['gleb', 'lera', 'timur', 'sonya', 'mark']);
    expect(items.map((item) => item.id)).toEqual([
      'thermal_lamp',
      'flash_camera',
      'restorer_kit',
      'lockpicks',
      'dictaphone',
      'thermal_lamp_spare',
      'lockpicks_spare',
      'restorer_kit_spare',
      'key_parlor',
      'kitchen_knife',
      'medkit',
      'galoshes',
    ]);
    expect(monsters.map((monster) => monster.id)).toEqual([
      'wet_shadow',
      'mold_rat',
      'rag_doll',
      'boss_butler',
    ]);
    expect(encounters.map((encounter) => encounter.id)).toEqual([
      'enc_tutorial_shadow',
      'enc_butler',
      'enc_z1_cloakroom',
      'enc_z2_shadow',
      'enc_z2_rats',
      'enc_z3_doll',
      'enc_z3_pair',
    ]);
    expect(rooms.map((room) => room.id)).toEqual([
      'z1_porch',
      'z1_vestibule',
      'z1_cloakroom',
      'z2_corridor',
      'z2_kitchen',
      'z2_pantry',
      'z3_parlor',
      'z3_dining',
      'z3_east_hall',
      'z4_corridor',
    ]);
    expect(notes.map((note) => note.id)).toEqual([
      'note_01',
      'note_02',
      'note_03',
      'fresco_01',
      'fresco_02',
    ]);
    expect(endings.map((ending) => ending.id)).toEqual(['ending_0']);
    expect(testSaves).toEqual([{ id: 'ending_0', endingId: 'ending_0', alive: [], flags: [] }]);
  });

  it('has no legacy slice entities, flags, items, monsters or endings', () => {
    const text = [
      JSON.stringify(manifest),
      JSON.stringify(heroes),
      JSON.stringify(items),
      JSON.stringify(rooms),
      JSON.stringify(events),
      JSON.stringify(monsters),
      JSON.stringify(encounters),
      JSON.stringify(notes),
      JSON.stringify(endings),
      JSON.stringify(testSaves),
    ].join('\n');
    for (const legacy of [
      '"lev"',
      '"asya"',
      '"nina"',
      '"mira"',
      '"lighter"',
      '"camera"',
      '"lockpick"',
      '"vacuum"',
      '"bandage"',
      '"soot"',
      '"shard"',
      '"draft"',
      '"walled"',
      '"hall"',
      '"gallery"',
      '"study"',
      '"atelier"',
      '"ending_five"',
      '"ending_some"',
      '"ending_one"',
      '"ending_none"',
      '"intro_seen"',
      '"hall_door_open"',
      '"study_door_open"',
      '"hall_glass_cleared"',
      '"fresco_truth_seen"',
      '"boss_defeated"',
    ]) {
      expect(text, legacy).not.toContain(legacy);
    }
  });

  it('declares the full canonical event set and uses all events', () => {
    const ids = new Set(events.map((event) => event.id));
    for (const required of [
      'ev_intro_porch',
      'ev_enter_house',
      'ev_intro_vestibule',
      'ev_plan_wall',
      'ev_fresco_01',
      'ev_note_01',
      'ev_box_equipment',
      'ev_save_z1',
      'ev_save_z3',
      'ev_z1_corridor_door',
      'ev_cloakroom_first',
      'ev_cloakroom_mirror',
      'ev_cloakroom_wardrobe',
      'ev_z2_corridor_first',
      'ev_note_02',
      'ev_z2_beam',
      'ev_z2_hook_spare',
      'ev_z2_parlor_door',
      'ev_z2_pantry_service_door',
      'ev_z2_kitchen_first',
      'ev_kitchen_hatch',
      'ev_kitchen_wall',
      'ev_z2_pantry_first',
      'ev_pantry_key',
      'ev_pantry_exit',
      'ev_z3_parlor_first',
      'ev_note_03',
      'ev_fresco_02',
      'ev_box_restorer_spare',
      'ev_z3_dining_enter',
      'ev_kitchen_knife',
      'ev_chandelier_rope',
      'ev_chandelier_qte',
      'ev_boss_butler_intro',
      'ev_boss_butler_victory',
      'ev_galoshes_pickup',
      'ev_z3_to_easthall',
      'ev_z3_easthall_first',
      'ev_lock_east',
      'ev_service_window',
      'ev_proto_end',
    ]) {
      expect(ids.has(required), required).toBe(true);
    }
    const used = new Set<string>();
    for (const room of rooms) {
      if (room.onEnter) used.add(room.onEnter);
      for (const interactable of room.interactables) used.add(interactable.event);
    }
    for (const event of events) {
      walkEvent(event, (action) => {
        if ('runEvent' in action) used.add(action.runEvent.event);
      });
    }
    for (const id of ids) expect(used.has(id), `unused event ${id}`).toBe(true);
    for (const event of events) {
      walkEvent(event, (action) => {
        if ('runEvent' in action) expect(ids.has(action.runEvent.event), action.runEvent.event).toBe(true);
      });
    }
  });

  it('references only texts present in the prototype snapshot i18n/ru.json', () => {
    const keys = new Set<string>([manifest.titleKey]);
    for (const hero of heroes) keys.add(hero.nameKey);
    for (const hero of heroes) keys.add(hero.roleKey);
    for (const hero of heroes) keys.add(hero.blurbKey);
    for (const item of items) {
      keys.add(item.nameKey);
      keys.add(item.descKey);
    }
    for (const monster of monsters) keys.add(monster.nameKey);
    for (const room of rooms) keys.add(room.nameKey);
    for (const note of notes) {
      keys.add(note.titleKey);
      keys.add(note.bodyKey);
      if (note.revealedKey) keys.add(note.revealedKey);
    }
    for (const ending of endings) {
      keys.add(ending.titleKey);
      for (const key of ending.bodyKeys) keys.add(key);
    }
    for (const event of events) {
      walkEvent(event, (action) => {
        if ('say' in action) {
          keys.add(action.say.text);
          if (action.say.speaker.startsWith('npc:')) keys.add(`npc.${action.say.speaker.slice(4)}`);
          if (action.say.speaker.startsWith('monster:')) {
            expect(
              monsters.some((monster) => monster.id === action.say.speaker.slice(8)),
              action.say.speaker,
            ).toBe(true);
          }
        }
        if ('qte' in action) keys.add(`qte.${action.qte.id}`);
        if ('longAction' in action && action.longAction.labelKey) keys.add(action.longAction.labelKey);
      });
    }
    const missing = [...keys].filter((key) => !hasText(key));
    expect(missing).toEqual([]);
  });

  it('keeps document truth rules and flags consistent', () => {
    expect(notes.filter((note) => note.truth === 1).map((note) => note.id)).toEqual([
      'note_02',
      'fresco_01',
      'fresco_02',
    ]);
    expect(notes.filter((note) => note.truth !== 1).map((note) => note.id)).toEqual(['note_01', 'note_03']);
    const truthEvents: Record<string, string> = {
      fresco_01: 'ev_fresco_01',
      note_02: 'ev_note_02',
      fresco_02: 'ev_fresco_02',
    };
    for (const [noteId, eventId] of Object.entries(truthEvents)) {
      const event = events.find((entry) => entry.id === eventId);
      if (!event) throw new Error(eventId);
      const flags = new Set<string>();
      const counters: string[] = [];
      walkEvent(event, (action) => {
        if ('setFlag' in action) flags.add(action.setFlag);
        if ('incCounter' in action) counters.push(action.incCounter.name);
      });
      expect(flags.has(`read_${noteId}`), noteId).toBe(true);
      expect(flags.has(`record_${noteId}`), noteId).toBe(true);
      expect(counters).toContain('truth_count');
    }
    for (const noteId of ['note_01', 'note_03']) {
      const event = events.find((entry) => entry.id === (noteId === 'note_01' ? 'ev_note_01' : 'ev_note_03'));
      if (!event) throw new Error(noteId);
      const counters: string[] = [];
      const flags = new Set<string>();
      walkEvent(event, (action) => {
        if ('incCounter' in action) counters.push(action.incCounter.name);
        if ('setFlag' in action) flags.add(action.setFlag);
      });
      expect(flags.has(`read_${noteId}`)).toBe(true);
      expect(flags.has(`record_${noteId}`)).toBe(false);
      expect(counters).not.toContain('truth_count');
    }

    const setFlags = new Set<string>();
    for (const hero of heroes) setFlags.add(`hero_${hero.id}_dead`);
    for (const event of events) {
      walkEvent(event, (action) => {
        if ('setFlag' in action) setFlags.add(action.setFlag);
        if ('clearFlag' in action) setFlags.add(action.clearFlag);
        if ('incCounter' in action && action.incCounter.onceFlag) setFlags.add(action.incCounter.onceFlag);
      });
    }
    const referenced = new Set<string>();
    for (const event of events) {
      for (const condition of [
        ...(event.if ?? []),
        ...(event.elseIf ?? []).flatMap((branch) => branch.if),
      ]) {
        for (const flag of conditionsFlags(condition)) referenced.add(flag);
      }
      for (const branch of event.elseIf ?? []) {
        for (const condition of branch.if) for (const flag of conditionsFlags(condition)) referenced.add(flag);
      }
      walkEvent(event, (action) => {
        if ('if' in action) {
          for (const condition of action.if.if) for (const flag of conditionsFlags(condition)) referenced.add(flag);
        }
      });
    }
    for (const room of rooms) {
      for (const condition of room.encounter?.when ?? []) {
        for (const flag of conditionsFlags(condition)) referenced.add(flag);
      }
      for (const exit of room.exits) if (exit.requires) referenced.add(exit.requires.flag);
    }
    for (const flag of referenced) expect(setFlags.has(flag), `unknown flag ${flag}`).toBe(true);
  });

  it('keeps QTE, longAction, exits and boss contracts', () => {
    const qteMap = new Map<string, { keys: string[]; windowMs: number; failDamage?: number }>();
    const collectQte = (actions: Action[]) => {
      walkActions(actions, (action) => {
        if ('qte' in action) {
          let failDamage: number | undefined;
          walkActions(action.qte.onFail, (entry) => {
            if ('damage' in entry && entry.damage.target === 'leader') failDamage = entry.damage.amount;
          });
          qteMap.set(action.qte.id, { keys: action.qte.keys, windowMs: action.qte.windowMs, failDamage });
        }
      });
    };
    collectQte(events.find((event) => event.id === 'ev_z2_corridor_first')?.then ?? []);
    expect(qteMap.get('qte_plaster')).toEqual({ keys: ['Space', 'Enter'], windowMs: 1500, failDamage: 6 });
    collectQte(events.find((event) => event.id === 'ev_chandelier_qte')?.then ?? []);
    expect(qteMap.get('qte_chandelier')).toEqual({ keys: ['Space', 'Enter'], windowMs: 1200, failDamage: 10 });

    const ropes: number[] = [];
    walkEvent(events.find((event) => event.id === 'ev_chandelier_rope')!, (action) => {
      if ('longAction' in action) ropes.push(action.longAction.durationMs);
    });
    expect(ropes).toEqual([600, 900, 900, 4000]);

    let windowAction: { durationMs: number; fastDurationMs?: number; interruptOnEncounter?: boolean } | null = null;
    walkEvent(events.find((event) => event.id === 'ev_service_window')!, (action) => {
      if ('longAction' in action && action.longAction.id === 'climb_window') windowAction = action.longAction;
    });
    expect(windowAction).toMatchObject({ durationMs: 4000, fastDurationMs: 1200, interruptOnEncounter: false });

    const butler = encounters.find((encounter) => encounter.id === 'enc_butler');
    expect(butler).toMatchObject({ kind: 'boss', noFlee: true });
    expect(butler?.enemies).toEqual([{ monsterId: 'boss_butler', count: 1 }]);
    const tutorial = encounters.find((encounter) => encounter.id === 'enc_tutorial_shadow');
    expect(tutorial).toMatchObject({ kind: 'scripted', noFlee: false, tutorial: true });
    expect(tutorial?.enemies).toEqual([{ monsterId: 'wet_shadow', count: 1 }]);

    const dining = rooms.find((room) => room.id === 'z3_dining');
    expect(dining?.exits.find((exit) => exit.to === 'z3_east_hall')?.requires?.flag).toBe('boss_butler_dead');
    expect(dining?.encounter).toEqual({ chancePercent: 10, when: [{ flagNot: 'z3_chandelier_down' }] });
    const eastHall = rooms.find((room) => room.id === 'z3_east_hall');
    expect(eastHall?.exits.find((exit) => exit.to === 'z4_corridor')?.requires?.flag).toBe('lock_east_open');
    expect(rooms.find((room) => room.id === 'z1_vestibule')?.savePoint).toBe(true);
    expect(rooms.find((room) => room.id === 'z3_parlor')?.savePoint).toBe(true);
    const vestibule = rooms.find((room) => room.id === 'z1_vestibule');
    expect(vestibule?.interactables.find((entry) => entry.object === 'front_door')?.event).toBe('ev_front_door_sealed');
  });

  it('resolves the real test save', () => {
    const db = shippedContentForTest();
    for (const spec of testSaves) {
      const state = materializeTestSave(db, spec);
      expect(resolveEnding(db.endings, state).id).toBe(spec.endingId);
    }
  });

  it('increments truth_count exactly once for each truth document on the shipped events', async () => {
    const db = shippedContentForTest();
    for (const [eventId, noteId] of [
      ['ev_fresco_01', 'fresco_01'],
      ['ev_note_02', 'note_02'],
      ['ev_fresco_02', 'fresco_02'],
    ] as const) {
      let state = createNewGame(db, 11);
      const script = scriptIo();
      const group = activeGroup(state)!;
      const ctx = {
        groupId: group.id,
        content: db,
        rng: Rng.fromState(state.rngState),
        god: false,
        signatureOf: (id: string) => signatureOf(db, id),
      };
      state = await runEvent(state, eventById(db, eventId), ctx, script.io);
      expect(state.counters.truth_count, eventId).toBe(1);
      expect(state.flags[`read_${noteId}`], eventId).toBe(true);
      expect(state.flags[`record_${noteId}`], eventId).toBe(true);
      expect(state.notesFound, eventId).toContain(noteId);

      const before = state.counters.truth_count;
      state = await runEvent(state, eventById(db, eventId), ctx, script.io);
      expect(state.counters.truth_count, `${eventId} repeat`).toBe(before);
    }
  });

  it('gives the equipment box fallback only when nothing was granted', async () => {
    const db = shippedContentForTest();

    const runBox = async (mutate: (state: ReturnType<typeof createNewGame>) => ReturnType<typeof createNewGame>) => {
      const base = mutate(createNewGame(db, 11));
      const script = scriptIo();
      const group = activeGroup(base)!;
      const ctx = {
        groupId: group.id,
        content: db,
        rng: Rng.fromState(base.rngState),
        god: false,
        signatureOf: (id: string) => signatureOf(db, id),
      };
      const state = await runEvent(base, eventById(db, 'ev_box_equipment'), ctx, script.io);
      return { state, says: script.says };
    };

    const healthy = await runBox((state) => state);
    expect(healthy.state.flags.box_medkit_taken).toBe(true);
    expect(healthy.says).toContain('ev.box_equipment.1');
    expect(healthy.says).not.toContain('ev.box_equipment.3');
    expect(healthy.says).not.toContain('ev.box_equipment.remains');

    const noSlot = await runBox((state) => {
      const members = new Set(activeGroup(state)!.members);
      let next = state;
      for (const hero of state.heroes) {
        if (members.has(hero.id)) next = mapHero(next, hero.id, (entry) => ({ ...entry, slots: ['medkit', 'medkit'] }));
      }
      return next;
    });
    expect(noSlot.state.flags.box_medkit_taken).toBeUndefined();
    expect(noSlot.says).toContain('ev.box_equipment.remains');
    expect(noSlot.says).not.toContain('ev.box_equipment.1');
    expect(noSlot.says).not.toContain('ev.box_equipment.3');

    const glebDead = await runBox((state) => setFlag(state, 'hero_gleb_dead', true));
    expect(glebDead.state.storyBag).toContain('thermal_lamp_spare');
    expect(glebDead.state.flags.box_spare_taken).toBe(true);
    expect(glebDead.says).toContain('ev.box_equipment.2');

    const emptied = await runBox((state) => {
      const opened = setFlag(state, 'box_medkit_taken', true);
      return setFlag(opened, 'box_spare_taken', true);
    });
    expect(emptied.says).toContain('ev.box_equipment.3');
  });

  it('re-reads fresco_02 without a repeated flash or truth increment', async () => {
    const db = shippedContentForTest();
    let state = createNewGame(db, 11);
    const script = scriptIo();
    const group = activeGroup(state)!;
    const ctx = {
      groupId: group.id,
      content: db,
      rng: Rng.fromState(state.rngState),
      god: false,
      signatureOf: (id: string) => signatureOf(db, id),
    };
    state = await runEvent(state, eventById(db, 'ev_fresco_02'), ctx, script.io);
    expect(script.fx).toEqual(['flash']);
    expect(state.counters.truth_count).toBe(1);
    expect(state.flags.read_fresco_02).toBe(true);
    expect(script.says).toEqual([
      'ev.fresco_02.1',
      'ev.fresco_02.2',
      'ev.fresco_02.3',
      'ev.fresco_02.4',
    ]);

    state = await runEvent(state, eventById(db, 'ev_fresco_02'), ctx, script.io);
    expect(script.fx).toEqual(['flash']);
    expect(state.counters.truth_count).toBe(1);
    expect(script.says).toHaveLength(4);
    expect(script.opened.filter((entry) => entry === 'fresco:fresco_02:true')).toHaveLength(2);

    let noCamera = createNewGame(db, 11);
    noCamera = { ...noCamera, activeGroupId: 'group_b' };
    const noCameraScript = scriptIo();
    const noCameraCtx = {
      groupId: 'group_b',
      content: db,
      rng: Rng.fromState(noCamera.rngState),
      god: false,
      signatureOf: (id: string) => signatureOf(db, id),
    };
    noCamera = await runEvent(noCamera, eventById(db, 'ev_fresco_02'), noCameraCtx, noCameraScript.io);
    expect(noCameraScript.says).toEqual(['ev.fresco_02.no_flash']);
    expect(noCameraScript.fx).toEqual([]);
    expect(noCamera.counters.truth_count).toBe(0);
    expect(noCamera.flags.read_fresco_02).toBeUndefined();
  });
});
