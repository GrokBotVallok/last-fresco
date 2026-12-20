import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../../src/core/constants';
import {
  ActionSchema,
  ConditionSchema,
  EncounterSchema,
  GameStateSchema,
  ItemSchema,
  ManifestSchema,
  MonsterSchema,
  NoteSchema,
  RoomSchema,
  type GameState,
} from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('schemas v2 contracts', () => {
  it('builds and validates GameState v2 with storyBag, counters and room-keyed floorItems', async () => {
    const db = await content();
    const state: GameState = createNewGame(db, 7);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.floorItems).toEqual({});
    expect(state.deaths).toEqual([]);
    expect(state.storyBag).toEqual([]);
    expect(state.counters).toEqual({ truth_count: 0, encounter_cooldown: 0 });
    expect(state.timers).toEqual([]);
    expect(state.repaint).toEqual({});
    expect(state.finalChoice).toBeNull();
    expect(GameStateSchema.parse(state).seed).toBe(7);

    expect(
      GameStateSchema.safeParse({
        ...state,
        floorItems: { z1_porch: [{ itemId: 'medkit', x: 1, y: 2 }] },
      }).success,
    ).toBe(true);
    // Old v1 fields are gone from the v2 state contract.
    expect(GameStateSchema.safeParse({ ...state, charges: { medkit: 2 } }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, stepsSinceEncounter: 0 }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, floorItems: [] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, floorItems: { z1_porch: [{ itemId: 'x', roomId: 'z1_porch', x: 0, y: 0 }] } }).success).toBe(false);
  });

  it('defaults deaths to [] for older saves and validates corpse/decal records (#32)', async () => {
    const db = await content();
    const state = createNewGame(db, 7);
    const withoutDeaths = { ...state } as Record<string, unknown>;
    delete withoutDeaths.deaths;
    expect(GameStateSchema.parse(withoutDeaths).deaths).toEqual([]);

    const record = {
      heroId: 'gleb',
      roomId: 'z1_porch',
      x: 2,
      y: 3,
      dir: 'e',
      decal: 2,
    };
    expect(GameStateSchema.safeParse({ ...state, deaths: [record] }).success).toBe(true);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, decal: 0 }] }).success).toBe(true);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, decal: 3 }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, decal: -1 }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, decal: 1.5 }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, x: 1.5 }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, dir: 'up' }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, heroId: '' }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, deaths: [{ ...record, extra: true }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, deaths: 'none' }).success).toBe(false);
  });

  it('parses new Condition variants recursively', () => {
    const conditions = [
      { hasItem: { item: 'thermal_lamp', scope: 'any' } },
      { heroDead: 'gleb' },
      { groupHasFreeSlot: true },
      { anyOf: [{ flag: 'a' }, { not: { allOf: [{ flagNot: 'b' }, { heroAlive: 'lera' }] } }] },
    ];
    for (const condition of conditions) expect(ConditionSchema.safeParse(condition).success).toBe(true);
    expect(ConditionSchema.safeParse({ hasItem: { item: 'x', scope: 'floor' } }).success).toBe(false);
  });

  it('parses every new Action form', () => {
    const actions = [
      { longAction: { id: 'climb_window', durationMs: 4000, fastDurationMs: 1200, fastIfSecondGroupInRoom: true, interruptOnEncounter: false } },
      { if: { if: [{ flag: 'a' }], then: [{ setFlag: 'b' }], else: [{ clearFlag: 'b' }] } },
      { runEvent: { event: 'ev_chandelier_qte' } },
      { incCounter: { name: 'truth_count', by: 1, onceFlag: 'record_fresco_01' } },
      { removeItem: { item: 'key_parlor', from: 'bag' } },
      { pickupFloor: { x: 19, y: 10, item: 'galoshes' } },
      { openMap: true },
      { openSave: true },
      { prototypeEnd: true },
      { fx: { kind: 'flash', durationMs: 120 } },
      { qte: { id: 'qte_plaster', keys: ['Space', 'Enter'], windowMs: 1500, onPass: [{ say: { speaker: '$active', text: 'ok' } }], onFail: [{ damage: { target: 'leader', amount: 6 } }] } },
      { teleport: { room: 'z1_vestibule', spawn: 'entry', groups: 'all', otherSpawn: 'entry_b' } },
      { startBattle: { encounter: 'enc_butler' } },
      { giveItem: { item: 'galoshes', to: 'floor', room: 'z3_dining', x: 19, y: 10 } },
      { damage: { target: 'firstAlive', amount: 10 } },
    ];
    for (const action of actions) expect(ActionSchema.safeParse(action).success).toBe(true);
    expect(ActionSchema.safeParse({ startBattle: { monsters: ['wet_shadow'], boss: false } }).success).toBe(false);
  });

  it('parses updated Item, Monster, Encounter, Room, Note and Manifest contracts', () => {
    expect(
      ItemSchema.parse({
        id: 'restorer_kit',
        nameKey: 'item.restorer_kit.name',
        descKey: 'item.restorer_kit.desc',
        icon: 3,
        category: 'unique',
        battleEffect: { type: 'none' },
        passive: { kitWeakBonus: 4, opensSeams: true },
      }).passive?.kitWeakBonus,
    ).toBe(4);
    expect(
      ItemSchema.safeParse({
        id: 'medkit',
        nameKey: 'item.medkit.name',
        descKey: 'item.medkit.desc',
        icon: 1,
        category: 'normal',
        consume: true,
        battleEffect: { type: 'heal', power: 15, targets: 'ally' },
      }).success,
    ).toBe(true);
    expect(ItemSchema.safeParse({ id: 'x', nameKey: 'x', descKey: 'x', icon: 0 }).success).toBe(false);

    expect(
      MonsterSchema.parse({
        id: 'boss_butler',
        nameKey: 'monster.boss_butler.name',
        hp: 100,
        atk: 9,
        def: 4,
        spd: 4,
        boss: true,
        pattern: 'butler',
        kitWeak: true,
        prayImmune: true,
        noFlee: true,
      }).pattern,
    ).toBe('butler');

    const encounter = {
      id: 'enc_butler',
      kind: 'boss',
      rooms: ['z3_dining'],
      noFlee: true,
      enemies: [{ monsterId: 'boss_butler', count: 1 }],
    };
    expect(EncounterSchema.parse(encounter).noFlee).toBe(true);
    expect(EncounterSchema.safeParse({ ...encounter, weight: 1.5 }).success).toBe(false);
    expect(EncounterSchema.safeParse({ ...encounter, kind: 'random', weight: 2 }).success).toBe(true);

    expect(
      RoomSchema.parse({
        id: 'z1_cloakroom',
        nameKey: 'room.z1_cloakroom',
        zone: 'Z1',
        map: 'maps/z1_cloakroom.tmj',
        onEnter: 'ev_cloakroom_first',
        encounter: { chancePercent: 5, minSteps: 0, when: [{ flag: 'tutorial_shadow_done' }] },
        savePoint: false,
        exits: [{ object: 'door_e', to: 'z1_vestibule', spawn: 'from_cloakroom' }],
        interactables: [{ object: 'mirror', event: 'ev_cloakroom_mirror' }],
      }).encounter?.chancePercent,
    ).toBe(5);

    expect(NoteSchema.parse({ id: 'fresco_01', kind: 'fresco', titleKey: 't', bodyKey: 'b', truth: 1 }).truth).toBe(1);

    expect(
      ManifestSchema.parse({
        schemaVersion: SCHEMA_VERSION,
        mode: 'prototype',
        titleKey: 'game.title',
        startRoom: 'z1_porch',
        groups: [{ id: 'group_a', members: ['gleb', 'lera', 'sonya'], spawn: 'party_a' }],
        files: {
          heroes: 'content/heroes.json',
          items: 'content/items.json',
          rooms: 'content/rooms.json',
          events: 'content/events.json',
          monsters: 'content/monsters.json',
          encounters: 'content/encounters.json',
          notes: 'content/notes.json',
          endings: 'content/endings.json',
          i18n: 'i18n/ru.json',
          testSaves: 'content/test-saves.json',
        },
        plan: 'content/plan.json',
      }).mode,
    ).toBe('prototype');
  });
});
