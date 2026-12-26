import { z } from 'zod';
import { CONTENT_SCHEMA_VERSION, SCHEMA_VERSION } from './constants';
import { BLOOD_DECAL_COUNT } from './deathConfig';
import { FINAL_CHOICE_VALUES, type FinalChoice } from './finalConfig';

export const DirSchema = z.enum(['n', 's', 'e', 'w']);
export type Dir = z.infer<typeof DirSchema>;

export const HeroStateSchema = z
  .object({
    id: z.string().min(1),
    hp: z.number().int().nonnegative(),
    maxHp: z.number().int().positive(),
    prayer: z.number().int().nonnegative(),
    maxPrayer: z.number().int().nonnegative(),
    atk: z.number().int(),
    def: z.number().int(),
    spd: z.number().int(),
    alive: z.boolean(),
    groupId: z.string(),
    uniqueItem: z.string().nullable(),
    slots: z.tuple([z.string().nullable(), z.string().nullable()]),
  })
  .strict();
export type HeroState = z.infer<typeof HeroStateSchema>;

export const GroupStateSchema = z
  .object({
    id: z.string().min(1),
    members: z.array(z.string().min(1)).min(1).max(3),
    roomId: z.string().min(1),
    x: z.number().int(),
    y: z.number().int(),
    dir: DirSchema,
  })
  .strict();
export type GroupState = z.infer<typeof GroupStateSchema>;

/** A loose item on a room tile. The room id is the key of `GameState.floorItems`. */
export const FloorItemSchema = z
  .object({
    itemId: z.string().min(1),
    x: z.number().int(),
    y: z.number().int(),
  })
  .strict();
export type FloorItem = z.infer<typeof FloorItemSchema>;

/**
 * @deprecated Used only by SaveSystem v1 -> v2 migration.
 * v1 kept `roomId` on every flat floor item; v2 groups items under `floorItems[roomId]`.
 */
export const LegacyFloorItemSchema = z
  .object({
    itemId: z.string().min(1),
    roomId: z.string().min(1),
    x: z.number().int(),
    y: z.number().int(),
  })
  .strict();
export type LegacyFloorItem = z.infer<typeof LegacyFloorItemSchema>;

/**
 * A fallen hero's corpse and blood decal on a room tile (#32, PLAN §2.2).
 * Persisted in saves so corpses/decals survive room changes and reloads.
 */
export const DeathRecordSchema = z
  .object({
    heroId: z.string().min(1),
    roomId: z.string().min(1),
    x: z.number().int(),
    y: z.number().int(),
    dir: DirSchema,
    decal: z.number().int().min(0).max(BLOOD_DECAL_COUNT - 1),
  })
  .strict();
export type DeathRecord = z.infer<typeof DeathRecordSchema>;

/**
 * Timer kinds required by the full version (docs/FULL-DESIGN.md §5.4):
 * - `repaintReveal` — 30 s "true layer" reveal of the Z6 repaint;
 * - `collapse` — timed ceiling collapses in Z8;
 * - `longAction` — long-action timing tracked by TimerSystem.
 */
export const TIMER_KINDS = ['repaintReveal', 'collapse', 'longAction'] as const;
export const TimerKindSchema = z.enum(TIMER_KINDS);
export type TimerKind = z.infer<typeof TimerKindSchema>;

/** Serialized timer state in `GameState.timers` (F0 §5.4; shape chosen in F1). */
export const TimerStateSchema = z
  .object({
    id: z.string().min(1),
    kind: TimerKindSchema,
    /** Room or area the timer belongs to, when it is location-bound. */
    roomId: z.string().min(1).optional(),
    remainingMs: z.number().int().nonnegative(),
  })
  .strict();
export type TimerState = z.infer<typeof TimerStateSchema>;

/**
 * Repaint state per room (`GameState.repaint[roomId]`, doc2 «Модель состояния»;
 * docs/FULL-DESIGN.md §5.1): `permutation` is the exit-object order after the
 * repaint, `revealedUntil` is the moment the "true layer" reveal ends
 * (`null` when the true layer is not currently revealed).
 */
export const RepaintStateSchema = z
  .object({
    permutation: z.array(z.string().min(1)),
    revealedUntil: z.number().int().nonnegative().nullable(),
  })
  .strict();
export type RepaintState = z.infer<typeof RepaintStateSchema>;

export const GameStateSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    seed: z.number().int().nonnegative(),
    rngState: z.number().int().nonnegative(),
    playTimeSec: z.number().int().nonnegative(),
    activeGroupId: z.string().min(1),
    heroes: z.array(HeroStateSchema).min(1),
    groups: z.array(GroupStateSchema),
    storyBag: z.array(z.string().min(1)),
    floorItems: z.record(z.string(), z.array(FloorItemSchema)),
    /** Corpses/decals; defaults to [] for saves written before #32. */
    deaths: z.array(DeathRecordSchema).default([]),
    flags: z.record(z.string(), z.boolean()),
    counters: z.record(z.string(), z.number().int().nonnegative()),
    notesFound: z.array(z.string()),
    roomsVisited: z.array(z.string()),
    /** v3: typed timers (docs/FULL-DESIGN.md §5.4); defaults to []. */
    timers: z.array(TimerStateSchema).default([]),
    /** v3: typed repaint states per room (docs/FULL-DESIGN.md §5.1); defaults to {}. */
    repaint: z.record(z.string(), RepaintStateSchema).default({}),
    /** v3: `finish | leave | null`; valid values live in `finalConfig.ts`. */
    finalChoice: z.union([z.string().min(1), z.null()]).default(null),
  })
  .strict();
export type GameState = z.infer<typeof GameStateSchema>;

export type ItemScope = 'bag' | 'group' | 'any';

export const FinalChoiceSchema = z.enum(FINAL_CHOICE_VALUES);
export type FinalChoiceValue = z.infer<typeof FinalChoiceSchema>;

export type Condition =
  | { flag: string }
  | { flagNot: string }
  | { hasItem: { item: string; scope: ItemScope } }
  | { groupHasItem: string }
  | { heroAlive: string }
  | { heroDead: string }
  | { groupHasFreeSlot: true }
  | { truthAtLeast: number }
  | { finalChoice: FinalChoice }
  | { cassetteHeard: string }
  | { anyOf: Condition[] }
  | { allOf: Condition[] }
  | { not: Condition };

export const ItemScopeSchema = z.enum(['bag', 'group', 'any']);

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ flag: z.string().min(1) }).strict(),
    z.object({ flagNot: z.string().min(1) }).strict(),
    z
      .object({
        hasItem: z.object({ item: z.string().min(1), scope: ItemScopeSchema }).strict(),
      })
      .strict(),
    z.object({ groupHasItem: z.string().min(1) }).strict(),
    z.object({ heroAlive: z.string().min(1) }).strict(),
    z.object({ heroDead: z.string().min(1) }).strict(),
    z.object({ groupHasFreeSlot: z.literal(true) }).strict(),
    z.object({ truthAtLeast: z.number().int().nonnegative() }).strict(),
    z.object({ finalChoice: FinalChoiceSchema }).strict(),
    z.object({ cassetteHeard: z.string().min(1) }).strict(),
    z.object({ anyOf: z.array(ConditionSchema).min(1) }).strict(),
    z.object({ allOf: z.array(ConditionSchema).min(1) }).strict(),
    z.object({ not: ConditionSchema }).strict(),
  ]),
);

export type GiveItemTarget = 'slot' | 'bag' | 'floor';
export type RemoveItemSource = 'bag' | 'group' | 'floor';
export type FxKind = 'flash' | 'fade';

export type Action =
  | { say: { speaker: string; text: string } }
  | { qte: { id: string; keys: string[]; windowMs: number; onPass?: Action[]; onFail?: Action[] } }
  | {
      longAction: {
        id: string;
        durationMs: number;
        fastDurationMs?: number;
        fastIfSecondGroupInRoom?: boolean;
        interruptOnEncounter?: boolean;
        labelKey?: string;
      };
    }
  | { if: { if: Condition[]; then: Action[]; else?: Action[] } }
  | { runEvent: { event: string } }
  | { setFlag: string }
  | { clearFlag: string }
  | { incCounter: { name: string; by: number; onceFlag?: string } }
  | { damage: { target: string; amount: number } }
  | { heal: { target: string; amount: number } }
  | { giveItem: { item: string; to: GiveItemTarget; x?: number; y?: number; room?: string } }
  | { removeItem: { item: string; from: RemoveItemSource } }
  | { pickupFloor: { x?: number; y?: number; item?: string } }
  | { addNote: string }
  | { openNote: string }
  | { openFresco: { id: string; revealed: boolean } }
  | { teleport: { room: string; spawn: string; groups?: 'active' | 'all'; otherSpawn?: string } }
  | { startBattle: { encounter: string } }
  | { autosave: true }
  | { ending: true }
  | { prototypeEnd: true }
  | { openMap: true }
  | { openSave: true }
  | { fx: { kind: FxKind; durationMs?: number } }
  | { setFinalChoice: { choice: FinalChoice } }
  | { playCassette: string }
  | { repaint: { layer: string; state: string } };

export const GiveItemTargetSchema = z.enum(['slot', 'bag', 'floor']);
export const RemoveItemSourceSchema = z.enum(['bag', 'group', 'floor']);

export const ActionSchema: z.ZodType<Action> = z.lazy(() =>
  z.union([
    z.object({ say: z.object({ speaker: z.string().min(1), text: z.string().min(1) }).strict() }).strict(),
    z
      .object({
        qte: z
          .object({
            id: z.string().min(1),
            keys: z.array(z.string().min(1)).min(1),
            windowMs: z.number().positive(),
            onPass: z.array(ActionSchema).optional(),
            onFail: z.array(ActionSchema).optional(),
          })
          .strict(),
      })
      .strict(),
    z
      .object({
        longAction: z
          .object({
            id: z.string().min(1),
            durationMs: z.number().positive(),
            fastDurationMs: z.number().positive().optional(),
            fastIfSecondGroupInRoom: z.boolean().optional(),
            interruptOnEncounter: z.boolean().optional(),
            labelKey: z.string().min(1).optional(),
          })
          .strict(),
      })
      .strict(),
    z
      .object({
        if: z
          .object({
            if: z.array(ConditionSchema).min(1),
            then: z.array(ActionSchema).min(1),
            else: z.array(ActionSchema).optional(),
          })
          .strict(),
      })
      .strict(),
    z.object({ runEvent: z.object({ event: z.string().min(1) }).strict() }).strict(),
    z.object({ setFlag: z.string().min(1) }).strict(),
    z.object({ clearFlag: z.string().min(1) }).strict(),
    z
      .object({
        incCounter: z
          .object({
            name: z.string().min(1),
            by: z.number().int().positive(),
            onceFlag: z.string().min(1).optional(),
          })
          .strict(),
      })
      .strict(),
    z.object({ damage: z.object({ target: z.string().min(1), amount: z.number().int() }).strict() }).strict(),
    z
      .object({ heal: z.object({ target: z.string().min(1), amount: z.number().int().positive() }).strict() })
      .strict(),
    z
      .object({
        giveItem: z
          .object({
            item: z.string().min(1),
            to: GiveItemTargetSchema,
            x: z.number().int().optional(),
            y: z.number().int().optional(),
            room: z.string().min(1).optional(),
          })
          .strict(),
      })
      .strict(),
    z
      .object({
        removeItem: z.object({ item: z.string().min(1), from: RemoveItemSourceSchema }).strict(),
      })
      .strict(),
    z
      .object({
        pickupFloor: z
          .object({
            x: z.number().int().optional(),
            y: z.number().int().optional(),
            item: z.string().min(1).optional(),
          })
          .strict(),
      })
      .strict(),
    z.object({ addNote: z.string().min(1) }).strict(),
    z.object({ openNote: z.string().min(1) }).strict(),
    z.object({ openFresco: z.object({ id: z.string().min(1), revealed: z.boolean() }).strict() }).strict(),
    z
      .object({
        teleport: z
          .object({
            room: z.string().min(1),
            spawn: z.string().min(1),
            groups: z.enum(['active', 'all']).optional(),
            otherSpawn: z.string().min(1).optional(),
          })
          .strict(),
      })
      .strict(),
    z.object({ startBattle: z.object({ encounter: z.string().min(1) }).strict() }).strict(),
    z.object({ autosave: z.literal(true) }).strict(),
    z.object({ ending: z.literal(true) }).strict(),
    z.object({ prototypeEnd: z.literal(true) }).strict(),
    z.object({ openMap: z.literal(true) }).strict(),
    z.object({ openSave: z.literal(true) }).strict(),
    z
      .object({
        fx: z.object({ kind: z.enum(['flash', 'fade']), durationMs: z.number().positive().optional() }).strict(),
      })
      .strict(),
    z.object({ setFinalChoice: z.object({ choice: FinalChoiceSchema }).strict() }).strict(),
    z.object({ playCassette: z.string().min(1) }).strict(),
    z
      .object({
        repaint: z.object({ layer: z.string().min(1), state: z.string().min(1) }).strict(),
      })
      .strict(),
  ]),
);

export const EventBranchSchema = z
  .object({
    if: z.array(ConditionSchema).min(1),
    then: z.array(ActionSchema).min(1),
  })
  .strict();

export const EventSchema = z
  .object({
    id: z.string().min(1),
    trigger: z.enum(['interact', 'step', 'enter']),
    if: z.array(ConditionSchema).optional(),
    then: z.array(ActionSchema).min(1),
    elseIf: z.array(EventBranchSchema).optional(),
    else: z.array(ActionSchema).optional(),
    autoMs: z.number().int().positive().optional(),
    skippable: z.boolean().optional(),
  })
  .strict();
export type EventDef = z.infer<typeof EventSchema>;

export const ExitSchema = z
  .object({
    object: z.string().min(1),
    to: z.string().min(1),
    spawn: z.string().min(1),
    requires: z.object({ flag: z.string().min(1) }).strict().optional(),
  })
  .strict();
export type ExitDef = z.infer<typeof ExitSchema>;

export const RoomEncounterSchema = z
  .object({
    chancePercent: z.number().min(0).max(100),
    minSteps: z.number().int().nonnegative().optional(),
    when: z.array(ConditionSchema).optional(),
  })
  .strict();
export type RoomEncounterDef = z.infer<typeof RoomEncounterSchema>;

export const RoomSchema = z
  .object({
    id: z.string().min(1),
    nameKey: z.string().min(1),
    zone: z.enum(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7', 'Z8']).optional(),
    map: z.string().min(1),
    onEnter: z.string().min(1).optional(),
    encounter: RoomEncounterSchema.optional(),
    savePoint: z.boolean().optional(),
    exits: z.array(ExitSchema),
    interactables: z.array(z.object({ object: z.string().min(1), event: z.string().min(1) }).strict()),
  })
  .strict();
export type RoomDef = z.infer<typeof RoomSchema>;

export const ItemCategorySchema = z.enum(['unique', 'spare', 'story', 'normal']);
export type ItemCategory = z.infer<typeof ItemCategorySchema>;

/**
 * Percent bounds for `ItemDef.battleEffect.chancePercent` (PLAN-NEXT §3.1;
 * docs/FULL-DESIGN.md §7.2: `flash_camera_spare` succeeds with 50%).
 */
export const BATTLE_EFFECT_CHANCE_PERCENT_MIN = 0;
export const BATTLE_EFFECT_CHANCE_PERCENT_MAX = 100;

export const ItemBattleEffectSchema = z
  .object({
    type: z.enum(['heal', 'flash', 'lockDown', 'dictaphone', 'none']),
    power: z.number().int().nonnegative().optional(),
    lockAmount: z.number().int().nonnegative().optional(),
    prayerBonus: z.number().int().nonnegative().optional(),
    /**
     * Success chance in percent (0..100). `flash_camera_spare` uses 50;
     * absent means the effect always succeeds (docs/FULL-DESIGN.md §7.2).
     */
    chancePercent: z
      .number()
      .min(BATTLE_EFFECT_CHANCE_PERCENT_MIN)
      .max(BATTLE_EFFECT_CHANCE_PERCENT_MAX)
      .optional(),
    /**
     * Battle effect applies only while the active group is in this room id
     * (`dictaphone_spare`: `z4_studio`; docs/FULL-DESIGN.md §7.2).
     */
    studioOnly: z.string().min(1).optional(),
    targets: z.enum(['ally', 'enemy', 'self', 'none']).optional(),
  })
  .strict();
export type ItemBattleEffect = z.infer<typeof ItemBattleEffectSchema>;

/**
 * @deprecated v1 vertical-slice battle kind, kept only for migration of old
 * content into the current BattleEngine. New items describe combat through
 * `battleEffect` instead.
 */
export const ItemBattleSchema = z.enum(['none', 'heal', 'burn', 'flash', 'jab', 'suck']);
export type ItemBattle = z.infer<typeof ItemBattleSchema>;

export const ItemPassiveSchema = z
  .object({
    kitWeakBonus: z.number().int().nonnegative().optional(),
    revealsWeakness: z.boolean().optional(),
    opensSeams: z.boolean().optional(),
  })
  .strict();
export type ItemPassive = z.infer<typeof ItemPassiveSchema>;

export const ItemSchema = z
  .object({
    id: z.string().min(1),
    nameKey: z.string().min(1),
    descKey: z.string().min(1),
    icon: z.number().int().nonnegative(),
    category: ItemCategorySchema,
    consume: z.boolean().optional(),
    consumeOnUse: z.boolean().optional(),
    battleEffect: ItemBattleEffectSchema.optional(),
    passive: ItemPassiveSchema.optional(),
    /** @deprecated Migration-only legacy battle kind. Prefer `battleEffect`. */
    battle: ItemBattleSchema.optional(),
    /** @deprecated Migration-only legacy battle power paired with `battle`. */
    power: z.number().int().nonnegative().optional(),
  })
  .strict();
export type ItemDef = z.infer<typeof ItemSchema>;

export const HeroDefSchema = z
  .object({
    id: z.string().min(1),
    nameKey: z.string().min(1),
    roleKey: z.string().min(1),
    blurbKey: z.string().min(1),
    maxHp: z.number().int().positive(),
    atk: z.number().int().positive(),
    def: z.number().int().nonnegative(),
    spd: z.number().int().positive(),
    prayer: z.number().int().nonnegative(),
    uniqueItem: z.string().min(1),
    startSlots: z.array(z.string().min(1)).max(2).optional(),
    spriteRow: z.number().int().nonnegative(),
  })
  .strict();
export type HeroDef = z.infer<typeof HeroDefSchema>;

/**
 * Monster battle patterns. `basic`/`butler` are the prototype patterns;
 * `damp`/`keeper`/`seversky` are the full-version bosses (PLAN-NEXT §3.1 §3.2;
 * docs/FULL-DESIGN.md §6.2). Pattern behaviour itself is implemented in F3.
 */
export const MONSTER_PATTERNS = ['basic', 'butler', 'damp', 'keeper', 'seversky'] as const;
export const MonsterPatternSchema = z.enum(MONSTER_PATTERNS);
export type MonsterPattern = z.infer<typeof MonsterPatternSchema>;

/**
 * Summon count rules (PLAN-NEXT §3.1; docs/FULL-DESIGN.md §6.2):
 * `aliveMinusOne` = `max(0, aliveHeroCount - 1)` (`boss_seversky` phase 2
 * summons that many `wet_shadow`s).
 */
export const SUMMON_COUNT_MODES = ['aliveMinusOne'] as const;
export const SummonCountModeSchema = z.enum(SUMMON_COUNT_MODES);
export type SummonCountMode = z.infer<typeof SummonCountModeSchema>;

export const MonsterSummonSchema = z
  .object({
    /** Monster id to summon (must exist in `monsters.json`; checked in `validateGeneric`). */
    monsterId: z.string().min(1),
    count: SummonCountModeSchema,
  })
  .strict();
export type MonsterSummon = z.infer<typeof MonsterSummonSchema>;

export const MonsterSchema = z
  .object({
    id: z.string().min(1),
    nameKey: z.string().min(1),
    hp: z.number().int().positive(),
    atk: z.number().int().positive(),
    def: z.number().int().nonnegative(),
    spd: z.number().int().positive(),
    boss: z.boolean().optional(),
    pattern: MonsterPatternSchema,
    ghost: z.boolean().optional(),
    kitWeak: z.boolean().optional(),
    prayImmune: z.boolean().optional(),
    noFlee: z.boolean().optional(),
    /** Starts the battle under fog (`boss_damp`, `boss_seversky` phase 1; docs/FULL-DESIGN.md §6.2). */
    fog: z.boolean().optional(),
    /** Summons other monsters when a phase begins (`boss_seversky` phase 2; docs/FULL-DESIGN.md §6.2). */
    summon: MonsterSummonSchema.optional(),
    /**
     * Conditions under which the monster becomes vulnerable, combined as OR
     * (`boss_seversky`: `fresco_07` read OR `cassette_01_heard`; docs/FULL-DESIGN.md §6.2).
     * Conditions are validated recursively in `validateGeneric`.
     */
    vulnerableAfter: z.array(ConditionSchema).min(1).optional(),
  })
  .strict();
export type MonsterDef = z.infer<typeof MonsterSchema>;

export const EncounterKindSchema = z.enum(['scripted', 'boss', 'random']);
export type EncounterKind = z.infer<typeof EncounterKindSchema>;

export const EncounterEnemySchema = z
  .object({
    monsterId: z.string().min(1),
    count: z.number().int().positive(),
  })
  .strict();
export type EncounterEnemy = z.infer<typeof EncounterEnemySchema>;

export const EncounterSchema = z
  .object({
    id: z.string().min(1),
    kind: EncounterKindSchema,
    rooms: z.array(z.string().min(1)),
    noFlee: z.boolean(),
    tutorial: z.boolean().optional(),
    weight: z.number().int().positive().optional(),
    enemies: z.array(EncounterEnemySchema).min(1),
  })
  .strict();
export type EncounterDef = z.infer<typeof EncounterSchema>;

/** Document kinds: notes, frescos and full-version cassettes (docs/FULL-DESIGN.md §3.1, §3.3). */
export const NOTE_KINDS = ['note', 'fresco', 'cassette'] as const;
export const NoteKindSchema = z.enum(NOTE_KINDS);
export type NoteKind = z.infer<typeof NoteKindSchema>;

export const NoteSchema = z
  .object({
    id: z.string().min(1),
    kind: NoteKindSchema,
    titleKey: z.string().min(1),
    /** Body/transcript text key (for cassettes this is the transcript). */
    bodyKey: z.string().min(1),
    revealedKey: z.string().min(1).optional(),
    image: z.string().min(1).optional(),
    revealedImage: z.string().min(1).optional(),
    truth: z.union([z.literal(0), z.literal(1)]).optional(),
    /** Cassette audio asset key (kind: 'cassette'). */
    audioKey: z.string().min(1).optional(),
    /** Flag set when a cassette is heard, e.g. `cassette_01_heard` (kind: 'cassette'). */
    flagOnHeard: z.string().min(1).optional(),
  })
  .strict();
export type NoteDef = z.infer<typeof NoteSchema>;

export const EndingSchema = z
  .object({
    id: z.string().min(1),
    titleKey: z.string().min(1),
    bodyKeys: z.array(z.string().min(1)).min(1),
    when: z
      .object({
        survivors: z.number().int().nonnegative().optional(),
        min: z.number().int().nonnegative().optional(),
        max: z.number().int().nonnegative().optional(),
        /** truth_count >= truthMin (docs/FULL-DESIGN.md §4.3). */
        truthMin: z.number().int().nonnegative().optional(),
        /** truth_count <= truthMax (docs/FULL-DESIGN.md §4.3). */
        truthMax: z.number().int().nonnegative().optional(),
        finalChoice: FinalChoiceSchema.optional(),
      })
      .strict(),
  })
  .strict();
export type EndingDef = z.infer<typeof EndingSchema>;

export const TestSaveSchema = z
  .object({
    id: z.string().min(1),
    endingId: z.string().min(1),
    alive: z.array(z.string()),
    flags: z.array(z.string()),
    /** Optional full-version fields (docs/FULL-DESIGN.md §4.5; F1 schema extension). */
    truthCount: z.number().int().nonnegative().optional(),
    finalChoice: FinalChoiceSchema.optional(),
  })
  .strict();
export type TestSaveDef = z.infer<typeof TestSaveSchema>;

/** Mansion plan room rectangle (`public/content/plan.json`, PLAN §3.1, §4.1). */
export const PlanRoomSchema = z
  .object({
    id: z.string().min(1),
    labelKey: z.string().min(1),
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    w: z.number().int().positive(),
    h: z.number().int().positive(),
    links: z.array(z.string().min(1)),
  })
  .strict();
export type PlanRoomDef = z.infer<typeof PlanRoomSchema>;

/** Fog zone on the mansion plan (Z4+ rooms are hidden behind it). */
export const PlanFogSchema = z
  .object({
    id: z.string().min(1),
    labelKey: z.string().min(1),
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    w: z.number().int().positive(),
    h: z.number().int().positive(),
  })
  .strict();
export type PlanFogDef = z.infer<typeof PlanFogSchema>;

/** Mansion plan for MapScene: room rectangles, labels, links and fog zones. */
export const PlanSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    rooms: z.array(PlanRoomSchema).min(1),
    fog: z.array(PlanFogSchema),
  })
  .strict();
export type PlanDef = z.infer<typeof PlanSchema>;

export const I18nSchema: z.ZodType<I18nTree> = z.lazy(() =>
  z.record(z.string(), z.union([z.string(), I18nSchema])),
);
export type I18nTree = { [key: string]: string | I18nTree };

export const ManifestModeSchema = z.enum(['prototype', 'full']);
export type ManifestMode = z.infer<typeof ManifestModeSchema>;

export const ManifestSchema = z
  .object({
    schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
    mode: ManifestModeSchema.default('prototype'),
    titleKey: z.string().min(1),
    startRoom: z.string().min(1),
    groups: z
      .array(
        z
          .object({
            id: z.string().min(1),
            members: z.array(z.string().min(1)).min(1).max(3),
            spawn: z.string().min(1),
          })
          .strict(),
      )
      .min(1),
    files: z
      .object({
        heroes: z.string(),
        items: z.string(),
        rooms: z.string(),
        events: z.string(),
        monsters: z.string(),
        encounters: z.string(),
        notes: z.string(),
        endings: z.string(),
        i18n: z.string(),
        testSaves: z.string(),
        plan: z.string().optional(),
      })
      .strict(),
    plan: z.string().min(1).optional(),
  })
  .strict();
export type Manifest = z.infer<typeof ManifestSchema>;

export const TmjSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  tilewidth: z.number().int().positive(),
  tileheight: z.number().int().positive(),
  layers: z.array(
    z.object({
      type: z.string(),
      name: z.string(),
      width: z.number().optional(),
      height: z.number().optional(),
      data: z.array(z.number()).optional(),
      objects: z
        .array(
          z.object({
            name: z.string().optional(),
            type: z.string().optional(),
            x: z.number(),
            y: z.number(),
            width: z.number().optional(),
            height: z.number().optional(),
            properties: z
              .array(
                z.object({
                  name: z.string(),
                  type: z.string().optional(),
                  value: z.union([z.string(), z.number(), z.boolean()]),
                }),
              )
              .optional(),
          }),
        )
        .optional(),
    }),
  ),
  tilesets: z.array(
    z.object({
      firstgid: z.number().int(),
      name: z.string().optional(),
      tilewidth: z.number().int().positive().optional(),
      tileheight: z.number().int().positive().optional(),
      tilecount: z.number().int().positive().optional(),
      columns: z.number().int().positive().optional(),
      imagewidth: z.number().int().positive().optional(),
      imageheight: z.number().int().positive().optional(),
      margin: z.number().int().nonnegative().optional(),
      spacing: z.number().int().nonnegative().optional(),
      tiles: z
        .array(
          z.object({
            id: z.number().int(),
            properties: z
              .array(
                z.object({
                  name: z.string(),
                  type: z.string().optional(),
                  value: z.union([z.string(), z.number(), z.boolean()]),
                }),
              )
              .optional(),
          }),
        )
        .optional(),
    }),
  ),
});
export type TmjMap = z.infer<typeof TmjSchema>;
