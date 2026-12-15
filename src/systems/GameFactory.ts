import type { ContentDB } from '../core/ContentLoader';
import { SCHEMA_VERSION } from '../core/constants';
import { Rng } from '../core/Rng';
import type { GameState, GroupState, HeroState } from '../core/schemas';

export function createNewGame(content: ContentDB, seed: number): GameState {
  const rng = new Rng(seed >>> 0);
  const heroes: HeroState[] = content.heroes.map((def) => ({
    id: def.id,
    hp: def.maxHp,
    maxHp: def.maxHp,
    prayer: def.prayer,
    maxPrayer: def.prayer,
    atk: def.atk,
    def: def.def,
    spd: def.spd,
    alive: true,
    groupId: '',
    uniqueItem: def.uniqueItem,
    slots: [null, null],
  }));
  const start = content.manifest.startRoom;
  const groups: GroupState[] = content.manifest.groups.map((spec) => {
    const spawn = content.spawns[start]?.[spec.spawn];
    if (!spawn) throw new Error(`spawn:${start}:${spec.spawn}`);
    return {
      id: spec.id,
      members: [...spec.members],
      roomId: start,
      x: spawn.x,
      y: spawn.y,
      dir: 's',
    };
  });
  for (const group of groups) {
    for (const id of group.members) {
      const hero = heroes.find((entry) => entry.id === id);
      if (!hero) throw new Error(`hero:${id}`);
      hero.groupId = group.id;
    }
  }
  const charges: Record<string, number> = {};
  for (const item of content.items) {
    if (item.initialCharges != null) charges[item.id] = item.initialCharges;
  }
  const first = groups[0];
  if (!first) throw new Error('group:start');
  return {
    schemaVersion: SCHEMA_VERSION,
    seed: seed >>> 0,
    rngState: rng.getState(),
    playTimeSec: 0,
    activeGroupId: first.id,
    heroes,
    groups,
    flags: {},
    notesFound: [],
    roomsVisited: [start],
    floorItems: [],
    stepsSinceEncounter: 0,
    charges,
  };
}
