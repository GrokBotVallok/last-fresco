import type { ContentDB } from '../core/ContentLoader';
import { t } from '../core/i18n';
import type { GameState, I18nTree } from '../core/schemas';
import { activeGroup, heroById } from '../core/state';

/** Formats play time as mm:ss, or h:mm:ss once the hour is reached. */
export function formatPlayTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function groupLetter(id: string): string {
  const named = /^group_([a-z])$/.exec(id);
  if (named?.[1]) return named[1].toUpperCase();
  const numbered = /^g(\d+)$/.exec(id);
  if (numbered?.[1]) return numbered[1];
  return id;
}

export type JournalTab = 'note' | 'fresco' | 'cassette';

export interface JournalDocView {
  id: string;
  kind: 'note' | 'fresco';
  title: string;
  imageKey: string;
  truth: boolean;
  bodyKey: string;
}

export interface JournalModel {
  notes: JournalDocView[];
  frescoes: JournalDocView[];
  cassettes: JournalDocView[];
  truth: number;
  totalFound: number;
}

export function journalModel(
  state: GameState,
  content: Pick<ContentDB, 'notes'>,
  i18n: I18nTree,
): JournalModel {
  const found = new Set(state.notesFound);
  const toView = (id: string): JournalDocView | null => {
    const def = content.notes.find((entry) => entry.id === id);
    if (!def || !found.has(def.id)) return null;
    const imageKey =
      def.id === 'fresco_02' && state.flags.read_fresco_02 === true ? 'fresco_02_revealed' : def.id;
    return {
      id: def.id,
      kind: def.kind,
      title: t(i18n, def.titleKey),
      imageKey,
      truth: def.truth === 1,
      bodyKey: def.kind === 'fresco' && state.flags.read_fresco_02 === true && def.revealedKey ? def.revealedKey : def.bodyKey,
    };
  };
  const all = content.notes
    .map((def) => toView(def.id))
    .filter((entry): entry is JournalDocView => entry !== null);
  return {
    notes: all.filter((entry) => entry.kind === 'note'),
    frescoes: all.filter((entry) => entry.kind === 'fresco'),
    cassettes: [],
    truth: state.counters.truth_count ?? 0,
    totalFound: all.length,
  };
}

export interface InventoryItemView {
  itemId: string;
  name: string;
  desc: string;
  icon: number;
  category: string;
  source: 'unique' | 'slot' | 'bag';
  slotIndex?: number;
  passive: boolean;
}

export interface InventoryHeroView {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  portraitRow: number;
  unique: InventoryItemView | null;
  slots: [InventoryItemView | null, InventoryItemView | null];
  items: InventoryItemView[];
}

export interface InventoryModel {
  heroes: InventoryHeroView[];
  bag: InventoryItemView[];
  targets: { id: string; name: string; hp: number; maxHp: number }[];
}

export function inventoryModel(
  state: GameState,
  content: Pick<ContentDB, 'heroes' | 'items'>,
  i18n: I18nTree,
): InventoryModel {
  const itemView = (itemId: string, source: InventoryItemView['source'], slotIndex?: number): InventoryItemView | null => {
    const def = content.items.find((entry) => entry.id === itemId);
    if (!def) return null;
    const passive =
      def.battleEffect?.type === 'none' ||
      def.battleEffect === undefined ||
      def.passive !== undefined;
    return {
      itemId,
      name: t(i18n, def.nameKey),
      desc: t(i18n, def.descKey),
      icon: def.icon,
      category: def.category,
      source,
      slotIndex,
      passive,
    };
  };
  const group = activeGroup(state);
  const heroes: InventoryHeroView[] = [];
  if (group) {
    for (const heroId of group.members) {
      const hero = heroById(state, heroId);
      if (!hero.alive) continue;
      const def = content.heroes.find((entry) => entry.id === heroId);
      const unique = hero.uniqueItem ? itemView(hero.uniqueItem, 'unique') : null;
      const slot0 = hero.slots[0] ? itemView(hero.slots[0], 'slot', 0) : null;
      const slot1 = hero.slots[1] ? itemView(hero.slots[1], 'slot', 1) : null;
      const items = [unique, slot0, slot1].filter((entry): entry is InventoryItemView => entry !== null);
      heroes.push({
        id: heroId,
        name: t(i18n, def?.nameKey ?? `hero.${heroId}.name`),
        hp: hero.hp,
        maxHp: hero.maxHp,
        portraitRow: def?.spriteRow ?? 0,
        unique,
        slots: [slot0, slot1],
        items,
      });
    }
  }
  const bag = state.storyBag
    .map((itemId) => itemView(itemId, 'bag'))
    .filter((entry): entry is InventoryItemView => entry !== null);
  const targets = group
    ? group.members
        .map((id) => heroById(state, id))
        .filter((hero) => hero.alive)
        .map((hero) => ({
          id: hero.id,
          name: t(i18n, content.heroes.find((entry) => entry.id === hero.id)?.nameKey ?? `hero.${hero.id}.name`),
          hp: hero.hp,
          maxHp: hero.maxHp,
        }))
    : [];
  return { heroes, bag, targets };
}

export interface GroupHeroView {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  portraitRow: number;
  uniqueItem: string | null;
  uniqueName: string;
}

export interface GroupCardView {
  id: string;
  label: string;
  active: boolean;
  roomId: string;
  roomName: string;
  x: number;
  y: number;
  heroes: GroupHeroView[];
}

export interface GroupLossView {
  id: string;
  name: string;
  portraitRow: number;
}

export interface GroupModel {
  cards: GroupCardView[];
  losses: GroupLossView[];
  canSplit: boolean;
  canMerge: boolean;
  sameRoom: boolean;
}

export function groupModel(state: GameState, content: ContentDB, i18n: I18nTree): GroupModel {
  const cards: GroupCardView[] = [];
  for (const group of state.groups) {
    const heroes: GroupHeroView[] = [];
    for (const heroId of group.members) {
      const hero = heroById(state, heroId);
      if (!hero.alive) continue;
      const def = content.heroes.find((entry) => entry.id === heroId);
      const uniqueDef = hero.uniqueItem ? content.items.find((entry) => entry.id === hero.uniqueItem) : undefined;
      heroes.push({
        id: heroId,
        name: t(i18n, def?.nameKey ?? `hero.${heroId}.name`),
        hp: hero.hp,
        maxHp: hero.maxHp,
        portraitRow: def?.spriteRow ?? 0,
        uniqueItem: hero.uniqueItem,
        uniqueName: uniqueDef ? t(i18n, uniqueDef.nameKey) : '',
      });
    }
    if (heroes.length === 0) continue;
    const room = content.rooms.find((entry) => entry.id === group.roomId);
    cards.push({
      id: group.id,
      label: t(i18n, 'ui.group_title', { id: groupLetter(group.id) }),
      active: state.activeGroupId === group.id,
      roomId: group.roomId,
      roomName: room ? t(i18n, room.nameKey) : group.roomId,
      x: group.x,
      y: group.y,
      heroes,
    });
  }
  const losses: GroupLossView[] = [];
  for (const hero of state.heroes) {
    if (hero.alive) continue;
    const def = content.heroes.find((entry) => entry.id === hero.id);
    losses.push({
      id: hero.id,
      name: t(i18n, def?.nameKey ?? `hero.${hero.id}.name`),
      portraitRow: def?.spriteRow ?? 0,
    });
  }
  const sameRoom = cards.length === 2 && cards[0]?.roomId === cards[1]?.roomId;
  const total = cards.reduce((sum, card) => sum + card.heroes.length, 0);
  return {
    cards,
    losses,
    sameRoom,
    canSplit: cards.length === 1 && (cards[0]?.heroes.length ?? 0) >= 2,
    canMerge: sameRoom && total <= 3,
  };
}

export interface PrototypeEndModel {
  timeText: string;
  truth: number;
  truthText: string;
  truthFullText: string;
  foundNotes: number;
  totalNotes: number;
  foundTitles: string[];
  survived: string[];
  died: string[];
  bossDefeated: boolean;
}

export function prototypeEndModel(
  state: GameState,
  content: Pick<ContentDB, 'heroes' | 'notes'>,
  i18n: I18nTree,
): PrototypeEndModel {
  const truth = state.counters.truth_count ?? 0;
  const found = new Set(state.notesFound);
  const foundDefs = content.notes.filter((note) => found.has(note.id));
  const survived: string[] = [];
  const died: string[] = [];
  for (const def of content.heroes) {
    const hero = state.heroes.find((entry) => entry.id === def.id);
    const name = t(i18n, def.nameKey);
    if (hero?.alive) survived.push(name);
    else died.push(name);
  }
  return {
    timeText: formatPlayTime(state.playTimeSec),
    truth,
    truthText: t(i18n, 'prototype_end.stats.truth', { n: truth }),
    truthFullText: t(i18n, 'prototype_end.stats.truth_full', { n: truth }),
    foundNotes: foundDefs.length,
    totalNotes: content.notes.length,
    foundTitles: foundDefs.map((note) => t(i18n, note.titleKey)),
    survived,
    died,
    bossDefeated: state.flags.boss_butler_dead === true,
  };
}

export interface MapPlanRoom {
  id: string;
  labelKey: string;
  x: number;
  y: number;
  w: number;
  h: number;
  links: string[];
}

export interface MapPlanFog {
  id: string;
  labelKey: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapPlan {
  width: number;
  height: number;
  rooms: MapPlanRoom[];
  fog: MapPlanFog[];
}

/** Fallback layout mirroring `public/content/plan.json` until #35 wires it into ContentDB. */
export const FALLBACK_MAP_PLAN: MapPlan = {
  width: 300,
  height: 200,
  rooms: [
    { id: 'z1_porch', labelKey: 'room.z1_porch', x: 120, y: 150, w: 60, h: 30, links: ['z1_vestibule'] },
    { id: 'z1_vestibule', labelKey: 'room.z1_vestibule', x: 120, y: 110, w: 60, h: 30, links: ['z1_porch', 'z1_cloakroom', 'z2_corridor'] },
    { id: 'z1_cloakroom', labelKey: 'room.z1_cloakroom', x: 70, y: 110, w: 40, h: 25, links: ['z1_vestibule'] },
    { id: 'z2_corridor', labelKey: 'room.z2_corridor', x: 190, y: 110, w: 70, h: 25, links: ['z1_vestibule', 'z2_kitchen', 'z2_pantry', 'z3_parlor'] },
    { id: 'z2_kitchen', labelKey: 'room.z2_kitchen', x: 190, y: 75, w: 45, h: 25, links: ['z2_corridor', 'z2_pantry'] },
    { id: 'z2_pantry', labelKey: 'room.z2_pantry', x: 250, y: 75, w: 45, h: 25, links: ['z2_corridor', 'z2_kitchen'] },
    { id: 'z3_parlor', labelKey: 'room.z3_parlor', x: 190, y: 40, w: 50, h: 25, links: ['z2_corridor', 'z3_dining'] },
    { id: 'z3_dining', labelKey: 'room.z3_dining', x: 250, y: 40, w: 50, h: 25, links: ['z3_parlor', 'z3_east_hall'] },
    { id: 'z3_east_hall', labelKey: 'room.z3_east_hall', x: 250, y: 105, w: 45, h: 25, links: ['z3_dining'] },
  ],
  fog: [
    { id: 'east_wing', labelKey: 'map.east_wing', x: 250, y: 140, w: 45, h: 40 },
  ],
};

export interface MapRoomView extends MapPlanRoom {
  label: string;
  visited: boolean;
  current: boolean;
  markers: { groupId: string; label: string; active: boolean }[];
}

export interface MapModel {
  width: number;
  height: number;
  rooms: MapRoomView[];
  fog: { id: string; label: string; x: number; y: number; w: number; h: number }[];
}

export function mapModel(
  state: GameState,
  content: Pick<ContentDB, 'rooms' | 'heroes'> & { plan?: MapPlan },
  i18n: I18nTree,
): MapModel {
  const plan = content.plan ?? FALLBACK_MAP_PLAN;
  const visited = new Set(state.roomsVisited);
  const active = activeGroup(state);
  if (active) visited.add(active.roomId);
  const livingGroups = state.groups.filter((group) =>
    group.members.some((id) => heroById(state, id).alive),
  );
  const rooms: MapRoomView[] = plan.rooms.map((room) => {
    const roomDef = content.rooms.find((entry) => entry.id === room.id);
    const isVisited = visited.has(room.id);
    const markers = isVisited
      ? livingGroups
          .filter((group) => group.roomId === room.id)
          .map((group) => ({
            groupId: group.id,
            label: groupLetter(group.id),
            active: group.id === state.activeGroupId,
          }))
      : [];
    return {
      ...room,
      label: t(i18n, roomDef?.nameKey ?? room.labelKey),
      visited: isVisited,
      current: active?.roomId === room.id,
      markers,
    };
  });
  const fog = plan.fog.map((entry) => ({
    ...entry,
    label: t(i18n, entry.labelKey),
  }));
  return { width: plan.width, height: plan.height, rooms, fog };
}
