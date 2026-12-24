import type { ContentDB } from '../core/ContentLoader';
import { SCHEMA_VERSION } from '../core/constants';
import { Rng } from '../core/Rng';
import type { GameState, GroupState, HeroState } from '../core/schemas';

/** Fixed group ids of the prototype: at most two parties share the mansion. */
export const GROUP_IDS = ['group_a', 'group_b'] as const;

/** Counters every fresh game starts with. */
export const START_COUNTERS: Readonly<Record<string, number>> = Object.freeze({
  truth_count: 0,
  encounter_cooldown: 0,
});

/**
 * Builds the v3 start state from the manifest:
 * - manifest groups are mapped by order to the canonical `group_a` / `group_b` ids;
 * - each hero starts at full hp/prayer with their unique item and `startSlots` in the two slots;
 * - `storyBag`, room-keyed `floorItems`, `counters`, typed `timers`/`repaint` and
 *   `finalChoice: null` are initialized.
 */
export function createNewGame(content: ContentDB, seed: number): GameState {
  const normalizedSeed = seed >>> 0;
  const rng = new Rng(normalizedSeed);
  const startRoom = content.manifest.startRoom;
  const specs = content.manifest.groups;
  if (specs.length < 1) throw new Error('group:start');
  if (specs.length > GROUP_IDS.length) throw new Error(`group:count:${specs.length}`);

  const groupByHero = new Map<string, string>();
  const groups: GroupState[] = specs.map((spec, index) => {
    const id = GROUP_IDS[index] ?? `group_${index}`;
    const spawn = content.spawns[startRoom]?.[spec.spawn];
    if (!spawn) throw new Error(`spawn:${startRoom}:${spec.spawn}`);
    if (spec.members.length < 1 || spec.members.length > 3) throw new Error(`group:members:${id}`);
    for (const member of spec.members) {
      if (!content.heroes.some((hero) => hero.id === member)) throw new Error(`hero:${member}`);
      if (groupByHero.has(member)) throw new Error(`hero:${member}`);
      groupByHero.set(member, id);
    }
    return {
      id,
      members: [...spec.members],
      roomId: startRoom,
      x: spawn.x,
      y: spawn.y,
      dir: 's',
    };
  });

  const heroes: HeroState[] = content.heroes.map((def) => {
    const startSlots = def.startSlots ?? [];
    return {
      id: def.id,
      hp: def.maxHp,
      maxHp: def.maxHp,
      prayer: def.prayer,
      maxPrayer: def.prayer,
      atk: def.atk,
      def: def.def,
      spd: def.spd,
      alive: true,
      groupId: groupByHero.get(def.id) ?? '',
      uniqueItem: def.uniqueItem,
      slots: [startSlots[0] ?? null, startSlots[1] ?? null],
    };
  });

  const first = groups[0];
  if (!first) throw new Error('group:start');
  return {
    schemaVersion: SCHEMA_VERSION,
    seed: normalizedSeed,
    rngState: rng.getState(),
    playTimeSec: 0,
    activeGroupId: first.id,
    heroes,
    groups,
    storyBag: [],
    floorItems: {},
    deaths: [],
    flags: {},
    counters: { ...START_COUNTERS },
    notesFound: [],
    roomsVisited: [startRoom],
    timers: [],
    repaint: {},
    finalChoice: null,
  };
}
