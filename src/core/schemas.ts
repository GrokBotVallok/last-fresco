import { z } from 'zod';
import { SCHEMA_VERSION } from './constants';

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

export const FloorItemSchema = z
  .object({
    itemId: z.string().min(1),
    roomId: z.string().min(1),
    x: z.number().int(),
    y: z.number().int(),
  })
  .strict();
export type FloorItem = z.infer<typeof FloorItemSchema>;

export const GameStateSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    seed: z.number().int().nonnegative(),
    rngState: z.number().int().nonnegative(),
    playTimeSec: z.number().int().nonnegative(),
    activeGroupId: z.string(),
    heroes: z.array(HeroStateSchema).min(1),
    groups: z.array(GroupStateSchema),
    flags: z.record(z.string(), z.boolean()),
    notesFound: z.array(z.string()),
    roomsVisited: z.array(z.string()),
    floorItems: z.array(FloorItemSchema),
    stepsSinceEncounter: z.number().int().nonnegative(),
    charges: z.record(z.string(), z.number().int().nonnegative()),
  })
  .strict();
export type GameState = z.infer<typeof GameStateSchema>;

export type Action =
  | { say: { speaker: string; text: string } }
  | { qte: { id: string; keys: string[]; windowMs: number; onFail?: Action[] } }
  | { setFlag: string }
  | { clearFlag: string }
  | { damage: { target: string; amount: number } }
  | { heal: { target: string; amount: number } }
  | { giveItem: { item: string } }
  | { addNote: string }
  | { openNote: string }
  | { openFresco: { id: string; revealed: boolean } }
  | { teleport: { room: string; spawn: string } }
  | { startBattle: { monsters: string[]; boss?: boolean } }
  | { autosave: true }
  | { ending: true };

export const ActionSchema: z.ZodType<Action> = z.lazy(() =>
  z.union([
    z.object({ say: z.object({ speaker: z.string(), text: z.string() }).strict() }).strict(),
    z
      .object({
        qte: z
          .object({
            id: z.string().min(1),
            keys: z.array(z.string().min(1)).min(1),
            windowMs: z.number().positive(),
            onFail: z.array(ActionSchema).optional(),
          })
          .strict(),
      })
      .strict(),
    z.object({ setFlag: z.string().min(1) }).strict(),
    z.object({ clearFlag: z.string().min(1) }).strict(),
    z.object({ damage: z.object({ target: z.string().min(1), amount: z.number().int() }).strict() }).strict(),
    z.object({ heal: z.object({ target: z.string().min(1), amount: z.number().int().positive() }).strict() }).strict(),
    z.object({ giveItem: z.object({ item: z.string().min(1) }).strict() }).strict(),
    z.object({ addNote: z.string().min(1) }).strict(),
    z.object({ openNote: z.string().min(1) }).strict(),
    z.object({ openFresco: z.object({ id: z.string().min(1), revealed: z.boolean() }).strict() }).strict(),
    z.object({ teleport: z.object({ room: z.string().min(1), spawn: z.string().min(1) }).strict() }).strict(),
    z
      .object({
        startBattle: z.object({ monsters: z.array(z.string().min(1)).min(1), boss: z.boolean().optional() }).strict(),
      })
      .strict(),
    z.object({ autosave: z.literal(true) }).strict(),
    z.object({ ending: z.literal(true) }).strict(),
  ]),
);

export const ConditionSchema = z.union([
  z.object({ groupHasItem: z.string().min(1) }).strict(),
  z.object({ flag: z.string().min(1) }).strict(),
  z.object({ flagNot: z.string().min(1) }).strict(),
  z.object({ heroAlive: z.string().min(1) }).strict(),
]);
export type Condition = z.infer<typeof ConditionSchema>;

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

export const RoomSchema = z
  .object({
    id: z.string().min(1),
    nameKey: z.string().min(1),
    map: z.string().min(1),
    onEnter: z.string().min(1).optional(),
    encounter: z
      .object({
        table: z.string().min(1),
        rate: z.number().min(0).max(1),
        minSteps: z.number().int().nonnegative(),
      })
      .strict()
      .optional(),
    exits: z.array(ExitSchema),
    interactables: z.array(z.object({ object: z.string().min(1), event: z.string().min(1) }).strict()),
  })
  .strict();
export type RoomDef = z.infer<typeof RoomSchema>;

export const ItemBattleSchema = z.enum(['none', 'heal', 'burn', 'flash', 'jab', 'suck']);
export type ItemBattle = z.infer<typeof ItemBattleSchema>;

export const ItemSchema = z
  .object({
    id: z.string().min(1),
    nameKey: z.string().min(1),
    descKey: z.string().min(1),
    battle: ItemBattleSchema,
    power: z.number().int().nonnegative(),
    initialCharges: z.number().int().nonnegative().optional(),
    consume: z.boolean(),
    icon: z.number().int().nonnegative(),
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
    spriteRow: z.number().int().nonnegative(),
  })
  .strict();
export type HeroDef = z.infer<typeof HeroDefSchema>;

export const MonsterSchema = z
  .object({
    id: z.string().min(1),
    nameKey: z.string().min(1),
    hp: z.number().int().positive(),
    atk: z.number().int().positive(),
    def: z.number().int().nonnegative(),
    spd: z.number().int().positive(),
    boss: z.boolean().optional(),
    ai: z.enum(['basic', 'boss']),
  })
  .strict();
export type MonsterDef = z.infer<typeof MonsterSchema>;

export const EncounterSchema = z
  .object({
    id: z.string().min(1),
    groups: z
      .array(
        z
          .object({
            monsters: z.array(z.string().min(1)).min(1),
            weight: z.number().int().positive(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type EncounterTable = z.infer<typeof EncounterSchema>;

export const NoteSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(['note', 'fresco']),
    titleKey: z.string().min(1),
    bodyKey: z.string().min(1),
    revealedKey: z.string().min(1).optional(),
    image: z.string().min(1).optional(),
    revealedImage: z.string().min(1).optional(),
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
  })
  .strict();
export type TestSaveDef = z.infer<typeof TestSaveSchema>;

export const I18nSchema: z.ZodType<I18nTree> = z.lazy(() =>
  z.record(z.string(), z.union([z.string(), I18nSchema])),
);
export type I18nTree = { [key: string]: string | I18nTree };

export const ManifestSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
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
      })
      .strict(),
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
