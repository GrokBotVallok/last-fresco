import type { ContentDB } from '../core/ContentLoader';
import { cassetteHeardFlag } from '../core/constants';
import { t } from '../core/i18n';
import type { GameState, I18nTree, NoteKind } from '../core/schemas';
import { activeGroup, heroById } from '../core/state';
import { hashRoom } from '../systems/RepaintSystem';
import { FULL_MODE, type ContentMode } from '../systems/PrototypeSpec';
import { MAP_LAYOUT } from './modalLayout';
import { GOLD_LINE_FILL, UNKNOWN_LINE_FILL } from './theme';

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
  kind: NoteKind;
  title: string;
  imageKey: string;
  truth: boolean;
  bodyKey: string;
  /** Cassette playback state; unused for notes and frescoes. */
  heard?: boolean;
}

/** Full content enables the cassette tab; the prototype snapshot keeps the stub. */
export function journalCassettesEnabled(mode: ContentMode | string | undefined): boolean {
  return mode === FULL_MODE;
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
  const bag = new Set(state.storyBag);
  const toView = (id: string): JournalDocView | null => {
    const def = content.notes.find((entry) => entry.id === id);
    if (!def) return null;
    const cassetteFound = def.kind === 'cassette' && (bag.has(def.id) || found.has(def.id));
    if (def.kind === 'cassette') {
      if (!cassetteFound) return null;
    } else if (!found.has(def.id)) {
      return null;
    }
    const imageKey =
      def.id === 'fresco_02' && state.flags.read_fresco_02 === true ? 'fresco_02_revealed' : def.id;
    const heardFlag = def.flagOnHeard ?? cassetteHeardFlag(def.id);
    return {
      id: def.id,
      kind: def.kind,
      title: t(i18n, def.titleKey),
      imageKey,
      truth: def.truth === 1,
      bodyKey: def.kind === 'fresco' && state.flags.read_fresco_02 === true && def.revealedKey ? def.revealedKey : def.bodyKey,
      heard: def.kind === 'cassette' ? state.flags[heardFlag] === true : undefined,
    };
  };
  const all = content.notes
    .map((def) => toView(def.id))
    .filter((entry): entry is JournalDocView => entry !== null);
  return {
    notes: all.filter((entry) => entry.kind === 'note'),
    frescoes: all.filter((entry) => entry.kind === 'fresco'),
    cassettes: all.filter((entry) => entry.kind === 'cassette'),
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

/** "Где: …" line of the inventory details panel, with all template vars resolved. */
export function itemWhereLabel(item: InventoryItemView, holderName: string, i18n: I18nTree): string {
  const where =
    item.source === 'unique'
      ? t(i18n, 'item.where_unique', { name: holderName })
      : item.source === 'slot'
        ? t(i18n, 'item.where_slot', { n: (item.slotIndex ?? 0) + 1 })
        : t(i18n, 'item.where_bag');
  return t(i18n, 'item.details', { where });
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

export type PauseMenuKey = 'resume' | 'inventory' | 'journal' | 'map' | 'settings' | 'controls' | 'to_title';

/** 03 §4.8: battle pause only offers resume/settings/controls/title. */
export function pauseMenuKeys(inBattle: boolean): PauseMenuKey[] {
  if (inBattle) return ['resume', 'settings', 'controls', 'to_title'];
  return ['resume', 'inventory', 'journal', 'map', 'settings', 'controls', 'to_title'];
}

export type GroupActionKind = 'make_active' | 'transfer' | 'split' | 'merge' | 'close';

export interface GroupActionState {
  enabled: boolean;
  reasonKey?: string;
}

/** Whether a hero row on a group card can be selected (inactive groups are locked in another room). */
export function groupHeroSelectable(model: GroupModel, groupId: string): boolean {
  const card = model.cards.find((entry) => entry.id === groupId);
  if (!card) return false;
  if (model.cards.length < 2) return true;
  if (model.sameRoom) return true;
  return card.active;
}

/** Enables group-screen operations and provides the 03 §3.3 refusal key for disabled ones. */
export function groupActionState(
  model: GroupModel,
  selectedIds: readonly string[],
): Record<GroupActionKind, GroupActionState> {
  const activeCard = model.cards.find((card) => card.active);
  const other = model.cards.find((card) => !card.active);
  const totalLiving = model.cards.reduce((sum, card) => sum + card.heroes.length, 0);
  const selectedCount = selectedIds.length;

  const makeActive: GroupActionState =
    model.cards.length > 1 && other
      ? { enabled: true }
      : { enabled: false, reasonKey: 'ui.no_second_group' };

  let transfer: GroupActionState;
  if (model.cards.length < 2) transfer = { enabled: false, reasonKey: 'ui.no_second_group' };
  else if (selectedCount === 0) transfer = { enabled: false, reasonKey: 'party.none' };
  else if (selectedCount > 1) transfer = { enabled: false, reasonKey: 'party.now' };
  else {
    const heroId = selectedIds[0] ?? '';
    const source = model.cards.find((card) => card.heroes.some((hero) => hero.id === heroId));
    const target = source ? model.cards.find((card) => card.id !== source.id) : undefined;
    if (!source || !target) transfer = { enabled: false, reasonKey: 'party.missing' };
    else if (source.roomId !== target.roomId) transfer = { enabled: false, reasonKey: 'ui.different_rooms' };
    else if (source.heroes.length <= 1) transfer = { enabled: false, reasonKey: 'ui.keep_one' };
    else if (target.heroes.length >= 3) transfer = { enabled: false, reasonKey: 'ui.group_full' };
    else transfer = { enabled: true };
  }

  let split: GroupActionState;
  if (model.cards.length !== 1) split = { enabled: false, reasonKey: 'party.now' };
  else if (totalLiving < 2) split = { enabled: false, reasonKey: 'ui.split_need_two' };
  else if (selectedCount === 0) split = { enabled: false, reasonKey: 'party.none' };
  else if (selectedCount >= totalLiving) split = { enabled: false, reasonKey: 'ui.keep_one' };
  else split = { enabled: true };

  let merge: GroupActionState;
  if (model.cards.length < 2) merge = { enabled: false, reasonKey: 'ui.no_second_group' };
  else if (!model.sameRoom) merge = { enabled: false, reasonKey: 'ui.different_rooms' };
  else if (totalLiving > 3) merge = { enabled: false, reasonKey: 'ui.group_max' };
  else if (!activeCard) merge = { enabled: false, reasonKey: 'party.now' };
  else merge = { enabled: true };

  return {
    make_active: makeActive,
    transfer,
    split,
    merge,
    close: { enabled: true },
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

/**
 * "Карта врёт" (T5, DESIGN.md §2.3): a room that has not been visited yet is drawn
 * in false coordinates with false links; visiting it corrects the map once.
 */
export type MapRoomVerdict = 'normal' | 'lie' | 'revealed';

/** Lie-room border/link fill; alias of the fog/unknown-room token (§1.1). */
export const LIE_LINE_FILL = UNKNOWN_LINE_FILL;
/** One-off true-link highlight drawn right after a room is first seen on the map. */
export const TRUTH_LINE_FILL = GOLD_LINE_FILL;
/** Non-colour lie glyph; the rendered text keeps coming from the existing `map.unknown` key (§3.1). */
export const LIE_MARKER = '?';
/** Dash pattern of a false link; shares `MAP_LAYOUT.lie` so the value is not duplicated (§1.3). */
export const LIE_DASH = { dash: MAP_LAYOUT.lie.dash, gap: MAP_LAYOUT.lie.gap } as const;

/** Bit split of the stable room hash used to derive lie offsets (no RNG, §2.3). */
const LIE_HASH_SHIFT = 8;
const LIE_HASH_RANGE = 0xff;

/**
 * Unit-space lie shift of a room: a deterministic value in [-1, 1] per axis, derived
 * only from `hashRoom(roomId)` so a reload reproduces the same distortion (§2.3).
 * The scene multiplies it by `MAP_LAYOUT.lie.maxShiftX/maxShiftY`.
 */
export function lieOffset(roomId: string): { nx: number; ny: number } {
  const hash = hashRoom(roomId);
  const nx = (((hash >>> LIE_HASH_SHIFT) & LIE_HASH_RANGE) / LIE_HASH_RANGE) * 2 - 1;
  const ny = ((hash & LIE_HASH_RANGE) / LIE_HASH_RANGE) * 2 - 1;
  return { nx, ny };
}

/**
 * False partner list of an unvisited room: each true link is shifted by a deterministic
 * step over `allRoomIds`, so the map claims a wrong topology (§2.3). Rooms with fewer
 * than two links keep their truth — only their position lies. Pure function of the id.
 */
export function lieLinks(
  room: { id: string; links: readonly string[] },
  allRoomIds: readonly string[],
): string[] {
  if (room.links.length < 2 || allRoomIds.length < 2) return [...room.links];
  const indexes = room.links.map((id) => allRoomIds.indexOf(id));
  // A partner missing from the plan cannot be rotated to a real room: keep the truth.
  if (indexes.some((index) => index < 0)) return [...room.links];
  const step = 1 + (hashRoom(room.id) % (allRoomIds.length - 1));
  // Distinct indexes shifted by the same step stay distinct, so partners never collapse.
  return indexes.map((index) => allRoomIds[(index + step) % allRoomIds.length] as string);
}

/** Rooms treated as visited by the map, including the active group's current room. */
export function visitedRoomIds(state: GameState): Set<string> {
  const visited = new Set(state.roomsVisited);
  const active = activeGroup(state);
  if (active) visited.add(active.roomId);
  return visited;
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

/**
 * Fallback for synthetic content without `content.plan` (e.g. unit fixtures):
 * lays rooms known to the loaded content into a generic grid. Shipped content
 * carries the authored plan loaded by `ContentLoader` (#35).
 */
function stubPlanFromContent(content: { rooms: ContentDB['rooms'] }): MapPlan {
  const cols = 3;
  const cellW = 80;
  const cellH = 40;
  const gapX = 20;
  const gapY = 20;
  const margin = 10;
  const visible = content.rooms.filter((room) => room.id !== 'z4_corridor');
  const rows = Math.max(1, Math.ceil(visible.length / cols));
  const links = new Map<string, Set<string>>();
  for (const room of visible) links.set(room.id, new Set());
  for (const room of visible) {
    for (const exit of room.exits) {
      if (!links.has(exit.to)) continue;
      links.get(room.id)?.add(exit.to);
      links.get(exit.to)?.add(room.id);
    }
  }
  const plan: MapPlan = {
    width: margin * 2 + cols * cellW + (cols - 1) * gapX,
    height: margin * 2 + rows * cellH + (rows - 1) * gapY,
    rooms: visible.map((room, index) => ({
      id: room.id,
      labelKey: room.nameKey,
      x: margin + (index % cols) * (cellW + gapX),
      y: margin + Math.floor(index / cols) * (cellH + gapY),
      w: cellW,
      h: cellH,
      links: [...(links.get(room.id) ?? [])],
    })),
    fog: [],
  };
  if (content.rooms.some((room) => room.id === 'z4_corridor')) {
    plan.fog.push({
      id: 'east_wing',
      labelKey: 'map.east_wing',
      x: margin + (cols - 1) * (cellW + gapX),
      y: plan.height - margin - cellH,
      w: cellW,
      h: cellH,
    });
  }
  return plan;
}

export interface MapRoomView extends MapPlanRoom {
  label: string;
  visited: boolean;
  current: boolean;
  verdict: MapRoomVerdict;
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
  revealed?: ReadonlySet<string>,
): MapModel {
  const plan = content.plan ?? stubPlanFromContent(content);
  const visited = visitedRoomIds(state);
  const active = activeGroup(state);
  const allRoomIds = plan.rooms.map((room) => room.id);
  const livingGroups = state.groups.filter((group) =>
    group.members.some((id) => heroById(state, id).alive),
  );
  const rooms: MapRoomView[] = plan.rooms.map((room) => {
    const roomDef = content.rooms.find((entry) => entry.id === room.id);
    const isVisited = visited.has(room.id);
    const verdict: MapRoomVerdict = !isVisited
      ? 'lie'
      : revealed?.has(room.id)
        ? 'revealed'
        : 'normal';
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
      links: verdict === 'lie' ? lieLinks(room, allRoomIds) : room.links,
      label: t(i18n, roomDef?.nameKey ?? room.labelKey),
      visited: isVisited,
      current: active?.roomId === room.id,
      verdict,
      markers,
    };
  });
  const fog = plan.fog.map((entry) => ({
    ...entry,
    label: t(i18n, entry.labelKey),
  }));
  return { width: plan.width, height: plan.height, rooms, fog };
}
