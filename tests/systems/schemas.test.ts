import { describe, expect, it } from 'vitest';
import { CONTENT_SCHEMA_VERSION, SCHEMA_VERSION } from '../../src/core/constants';
import { FINAL_CHOICE_VALUES, TRUTH_COUNT_THRESHOLD } from '../../src/core/finalConfig';
import {
  ActionSchema,
  ConditionSchema,
  EncounterSchema,
  EndingSchema,
  GameStateSchema,
  ItemSchema,
  ManifestSchema,
  MonsterSchema,
  NoteSchema,
  RoomSchema,
  TestSaveSchema,
  type GameState,
} from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('schemas v3 contracts', () => {
  it('builds and validates GameState v3 with storyBag, counters and room-keyed floorItems', async () => {
    const db = await content();
    const state: GameState = createNewGame(db, 7);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.schemaVersion).toBe(3);
    expect(SCHEMA_VERSION).toBe(3);
    expect(CONTENT_SCHEMA_VERSION).toBe(2);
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

  it('fills missing typed v3 fields with defaults in GameStateSchema (v2 -> v3 migration is covered in SaveSystem/#88)', async () => {
    const db = await content();
    const state = createNewGame(db, 7);
    const raw = { ...state } as Record<string, unknown>;
    delete raw.timers;
    delete raw.repaint;
    delete raw.finalChoice;
    const parsed = GameStateSchema.parse(raw);
    expect(parsed.timers).toEqual([]);
    expect(parsed.repaint).toEqual({});
    expect(parsed.finalChoice).toBeNull();
  });

  it('validates typed timers, repaint states and finalChoice (F0 §4.1, §5.1, §5.4)', async () => {
    const db = await content();
    const state = createNewGame(db, 7);
    const timer = { id: 'timer_repaint_tower', kind: 'repaintReveal', roomId: 'z6_top', remainingMs: 30000 };
    const repaint = { permutation: ['door_a', 'door_b'], revealedUntil: 120 };
    const next = { ...state, timers: [timer], repaint: { z6_top: repaint }, finalChoice: 'finish' };
    expect(GameStateSchema.parse(next)).toMatchObject({
      timers: [timer],
      repaint: { z6_top: repaint },
      finalChoice: 'finish',
    });

    for (const choice of [...FINAL_CHOICE_VALUES, null]) {
      expect(GameStateSchema.safeParse({ ...state, finalChoice: choice }).success).toBe(true);
    }
    expect(GameStateSchema.safeParse({ ...state, finalChoice: '' }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, finalChoice: 1 }).success).toBe(false);

    expect(GameStateSchema.safeParse({ ...state, timers: [timer] }).success).toBe(true);
    expect(GameStateSchema.safeParse({ ...state, timers: [{ ...timer, kind: 'unknown' }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, timers: [{ ...timer, remainingMs: -1 }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, timers: [{ ...timer, extra: true }] }).success).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, repaint: { z6_top: repaint } }).success).toBe(true);
    expect(
      GameStateSchema.safeParse({ ...state, repaint: { z6_top: { ...repaint, revealedUntil: null } } }).success,
    ).toBe(true);
    expect(
      GameStateSchema.safeParse({ ...state, repaint: { z6_top: { ...repaint, permutation: [1] } } }).success,
    ).toBe(false);
    expect(GameStateSchema.safeParse({ ...state, repaint: { z6_top: { ...repaint, extra: true } } }).success).toBe(
      false,
    );
  });

  it('parses new Condition variants recursively', () => {
    const conditions = [
      { hasItem: { item: 'thermal_lamp', scope: 'any' } },
      { heroDead: 'gleb' },
      { groupHasFreeSlot: true },
      { truthAtLeast: TRUTH_COUNT_THRESHOLD },
      { finalChoice: 'finish' },
      { cassetteHeard: 'cassette_01' },
      {
        anyOf: [
          { flag: 'a' },
          {
            not: {
              allOf: [
                { flagNot: 'b' },
                { heroAlive: 'lera' },
                { anyOf: [{ truthAtLeast: 5 }, { finalChoice: 'leave' }] },
              ],
            },
          },
        ],
      },
    ];
    for (const condition of conditions) expect(ConditionSchema.safeParse(condition).success).toBe(true);
    expect(ConditionSchema.safeParse({ hasItem: { item: 'x', scope: 'floor' } }).success).toBe(false);
    expect(ConditionSchema.safeParse({ truthAtLeast: -1 }).success).toBe(false);
    expect(ConditionSchema.safeParse({ truthAtLeast: 1.5 }).success).toBe(false);
    expect(ConditionSchema.safeParse({ finalChoice: 'stay' }).success).toBe(false);
    expect(ConditionSchema.safeParse({ cassetteHeard: '' }).success).toBe(false);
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
      { setFinalChoice: { choice: 'finish' } },
      { playCassette: 'cassette_01' },
      { repaint: { layer: 'repaint_tower', state: 'layer_shift' } },
    ];
    for (const action of actions) expect(ActionSchema.safeParse(action).success).toBe(true);
    expect(ActionSchema.safeParse({ startBattle: { monsters: ['wet_shadow'], boss: false } }).success).toBe(false);
    expect(ActionSchema.safeParse({ setFinalChoice: { choice: 'stay' } }).success).toBe(false);
    expect(ActionSchema.safeParse({ playCassette: '' }).success).toBe(false);
    expect(ActionSchema.safeParse({ repaint: { layer: 'repaint_tower' } }).success).toBe(false);
    expect(ActionSchema.safeParse({ repaint: { layer: '', state: 'x' } }).success).toBe(false);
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
      NoteSchema.parse({
        id: 'cassette_01',
        kind: 'cassette',
        titleKey: 'note.cassette_01.title',
        bodyKey: 'note.cassette_01.transcript',
        audioKey: 'audio/sfx_cassette_play',
        flagOnHeard: 'cassette_01_heard',
        truth: 1,
      }).flagOnHeard,
    ).toBe('cassette_01_heard');
    expect(NoteSchema.safeParse({ id: 'x', kind: 'video', titleKey: 't', bodyKey: 'b' }).success).toBe(false);

    expect(
      EndingSchema.parse({
        id: 'ending_5',
        titleKey: 'ending.five.title',
        bodyKeys: ['ending.five.p1'],
        when: { survivors: 5, truthMin: 5, finalChoice: 'finish' },
      }).when.truthMin,
    ).toBe(5);
    expect(
      EndingSchema.safeParse({
        id: 'ending_4',
        titleKey: 't',
        bodyKeys: ['b'],
        when: { survivors: 4, truthMin: 5, truthMax: 11, finalChoice: 'finish' },
      }).success,
    ).toBe(true);
    // F0 resolved `when` without `variantOf`/`cassetteHeard`/`flags`.
    expect(
      EndingSchema.safeParse({
        id: 'ending_3',
        titleKey: 't',
        bodyKeys: ['b'],
        when: { min: 3, max: 5, variantOf: 'ending_3' },
      }).success,
    ).toBe(false);
    expect(
      EndingSchema.safeParse({ id: 'e', titleKey: 't', bodyKeys: ['b'], when: { finalChoice: 'stay' } }).success,
    ).toBe(false);

    expect(
      TestSaveSchema.parse({
        id: 'ending_5',
        endingId: 'ending_5',
        alive: ['gleb', 'lera', 'timur', 'sonya', 'mark'],
        flags: [],
        truthCount: 5,
        finalChoice: 'finish',
      }).finalChoice,
    ).toBe('finish');
    expect(
      TestSaveSchema.safeParse({
        id: 'ending_5',
        endingId: 'ending_5',
        alive: [],
        flags: [],
        truthCount: -1,
      }).success,
    ).toBe(false);
    expect(
      TestSaveSchema.safeParse({
        id: 'ending_5',
        endingId: 'ending_5',
        alive: [],
        flags: [],
        finalChoice: 'stay',
      }).success,
    ).toBe(false);

    expect(
      ManifestSchema.parse({
        schemaVersion: CONTENT_SCHEMA_VERSION,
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

    const manifest = {
      schemaVersion: CONTENT_SCHEMA_VERSION,
      mode: 'prototype',
      titleKey: 'game.title',
      startRoom: 'z1_porch',
      groups: [{ id: 'group_a', members: ['gleb'], spawn: 'party_a' }],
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
    };
    expect(ManifestSchema.safeParse({ ...manifest, schemaVersion: SCHEMA_VERSION }).success).toBe(false);
    expect(ManifestSchema.safeParse({ ...manifest, mode: 'full' }).success).toBe(true);
  });

  it('parses full-version MonsterDef fields and ItemDef.battleEffect extensions (#87)', () => {
    const baseMonster = {
      id: 'boss_seversky',
      nameKey: 'monster.boss_seversky.name',
      hp: 200,
      atk: 14,
      def: 4,
      spd: 5,
      boss: true,
      noFlee: true,
    };
    const seversky = MonsterSchema.parse({
      ...baseMonster,
      pattern: 'seversky',
      fog: true,
      summon: { monsterId: 'wet_shadow', count: 'aliveMinusOne' },
      vulnerableAfter: [
        { flag: 'read_fresco_07' },
        { cassetteHeard: 'cassette_01' },
        { anyOf: [{ flag: 'read_fresco_07' }, { cassetteHeard: 'cassette_01' }] },
      ],
    });
    expect(seversky.pattern).toBe('seversky');
    expect(seversky.fog).toBe(true);
    expect(seversky.summon).toEqual({ monsterId: 'wet_shadow', count: 'aliveMinusOne' });
    expect(seversky.vulnerableAfter).toHaveLength(3);

    expect(MonsterSchema.parse({ ...baseMonster, id: 'boss_damp', pattern: 'damp', fog: true }).fog).toBe(true);
    expect(MonsterSchema.parse({ ...baseMonster, id: 'boss_keeper', pattern: 'keeper' }).pattern).toBe('keeper');

    // Negative schema cases.
    expect(MonsterSchema.safeParse({ ...baseMonster, pattern: 'unknown' }).success).toBe(false);
    expect(MonsterSchema.safeParse({ ...baseMonster, pattern: 'damp', fog: 'yes' }).success).toBe(false);
    expect(
      MonsterSchema.safeParse({ ...baseMonster, pattern: 'seversky', summon: { monsterId: 'wet_shadow', count: 'all' } })
        .success,
    ).toBe(false);
    expect(
      MonsterSchema.safeParse({ ...baseMonster, pattern: 'seversky', summon: { monsterId: '', count: 'aliveMinusOne' } })
        .success,
    ).toBe(false);
    expect(
      MonsterSchema.safeParse({ ...baseMonster, pattern: 'seversky', summon: { monsterId: 'wet_shadow' } }).success,
    ).toBe(false);
    expect(
      MonsterSchema.safeParse({ ...baseMonster, pattern: 'seversky', summon: { monsterId: 'wet_shadow', count: 'aliveMinusOne', extra: 1 } })
        .success,
    ).toBe(false);
    expect(MonsterSchema.safeParse({ ...baseMonster, pattern: 'seversky', vulnerableAfter: [] }).success).toBe(false);
    expect(
      MonsterSchema.safeParse({ ...baseMonster, pattern: 'seversky', vulnerableAfter: [{ flag: '' }] }).success,
    ).toBe(false);
    expect(
      MonsterSchema.safeParse({ ...baseMonster, pattern: 'seversky', vulnerableAfter: [{ truthAtLeast: -1 }] }).success,
    ).toBe(false);

    const baseItem = {
      id: 'flash_camera_spare',
      nameKey: 'item.flash_camera_spare.name',
      descKey: 'item.flash_camera_spare.desc',
      icon: 0,
      category: 'spare',
      battleEffect: { type: 'flash', chancePercent: 50, targets: 'enemy' },
    };
    expect(ItemSchema.parse(baseItem).battleEffect?.chancePercent).toBe(50);
    expect(
      ItemSchema.parse({
        ...baseItem,
        id: 'dictaphone_spare',
        battleEffect: { type: 'dictaphone', prayerBonus: 1, studioOnly: 'z4_studio', targets: 'self' },
      }).battleEffect,
    ).toEqual({ type: 'dictaphone', prayerBonus: 1, studioOnly: 'z4_studio', targets: 'self' });
    expect(ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', chancePercent: 0 } }).success).toBe(true);
    expect(ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', chancePercent: 100 } }).success).toBe(true);
    expect(ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', chancePercent: -1 } }).success).toBe(false);
    expect(ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', chancePercent: 101 } }).success).toBe(false);
    expect(ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', chancePercent: '50' } }).success).toBe(false);
    expect(ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', chancePercent: 50, studioOnly: '' } }).success).toBe(
      false,
    );
    expect(ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', studioOnly: 4 } }).success).toBe(false);
    expect(
      ItemSchema.safeParse({ ...baseItem, battleEffect: { type: 'flash', chancePercent: 50, extra: true } }).success,
    ).toBe(false);
  });
});
