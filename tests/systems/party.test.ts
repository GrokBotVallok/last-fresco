import { describe, expect, it, vi } from 'vitest';
import { BLOOD_DECAL_COUNT } from '../../src/core/deathConfig';
import { t } from '../../src/core/i18n';
import type { GameState } from '../../src/core/schemas';
import { activeGroup, heroById } from '../../src/core/state';
import { deathSlotIndex } from '../../src/systems/DeathSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import {
  assertPartyInvariants,
  groupWipe,
  killHero,
  mergeGroups,
  onBecomeActive,
  regroupAt,
  splitGroup,
  switchGroup,
  transferHero,
  validatePartyInvariants,
} from '../../src/systems/PartySystem';
import { content } from '../helpers';

async function newGame(seed = 3): Promise<GameState> {
  const db = await content();
  return createNewGame(db, seed);
}

function withFlag(state: GameState, flag: string): GameState {
  return { ...state, flags: { ...state.flags, [flag]: true } };
}

function withoutGroup(state: GameState, groupId: string): GameState {
  let next = state;
  const group = state.groups.find((entry) => entry.id === groupId);
  for (const id of group?.members ?? []) next = killHero(next, id);
  return next;
}

describe('PartySystem', () => {
  it('starts with canonical group_a/group_b ids and satisfies invariants', async () => {
    const state = await newGame();
    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.activeGroupId).toBe('group_a');
    expect(state.groups.every((group) => group.id === 'group_a' || group.id === 'group_b')).toBe(true);
    expect(state.groups.some((group) => /^g\d+$/.test(group.id))).toBe(false);
    expect(validatePartyInvariants(state)).toEqual([]);
    expect(() => assertPartyInvariants(state)).not.toThrow();
  });

  it('switches groups only after intro_vestibule_seen and with two living groups', async () => {
    const state = await newGame();
    const gated = switchGroup(state, 'group_b');
    expect(gated.ok).toBe(false);
    if (!gated.ok) expect(gated.error).toBe('party.no_second');

    const missing = switchGroup(state, 'group_c');
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toBe('party.missing');

    const opened = withFlag(state, 'intro_vestibule_seen');
    const switched = switchGroup(opened, 'group_b');
    expect(switched.ok).toBe(true);
    if (!switched.ok) return;
    expect(switched.state.activeGroupId).toBe('group_b');

    let alone = await newGame();
    alone = killHero(alone, 'gleb');
    alone = killHero(alone, 'lera');
    alone = killHero(alone, 'sonya');
    alone = withFlag(alone, 'intro_vestibule_seen');
    const refused = switchGroup(alone, 'group_b');
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toBe('party.no_second');
  });

  it('transfers a hero inside the same room without moving groups or changing the active group', async () => {
    const state = withFlag(await newGame(), 'intro_vestibule_seen');
    const from = state.groups.find((group) => group.id === 'group_a');
    const to = state.groups.find((group) => group.id === 'group_b');
    if (!from || !to) throw new Error('groups');

    const moved = transferHero(state, 'sonya', 'group_a', 'group_b');
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.state.groups.find((group) => group.id === 'group_a')?.members).toEqual(['gleb', 'lera']);
    expect(moved.state.groups.find((group) => group.id === 'group_b')?.members).toEqual([
      'timur',
      'mark',
      'sonya',
    ]);
    expect(heroById(moved.state, 'sonya').groupId).toBe('group_b');
    expect(moved.state.activeGroupId).toBe('group_a');
    expect(moved.state.groups.find((group) => group.id === 'group_a')).toMatchObject({
      roomId: from.roomId,
      x: from.x,
      y: from.y,
      dir: from.dir,
    });
    expect(moved.state.groups.find((group) => group.id === 'group_b')).toMatchObject({
      roomId: to.roomId,
      x: to.x,
      y: to.y,
      dir: to.dir,
    });
    expect(validatePartyInvariants(moved.state)).toEqual([]);
  });

  it('refuses invalid transfers: full target, last member, different room, wrong group', async () => {
    const state = withFlag(await newGame(), 'intro_vestibule_seen');

    const full = transferHero(state, 'sonya', 'group_a', 'group_b');
    if (!full.ok) throw new Error('unexpected');
    const max = transferHero(full.state, 'lera', 'group_a', 'group_b');
    expect(max.ok).toBe(false);
    if (!max.ok) expect(max.error).toBe('party.max');

    const one = killHero(state, 'mark');
    const last = transferHero(one, 'timur', 'group_b', 'group_a');
    expect(last.ok).toBe(false);
    if (!last.ok) expect(last.error).toBe('party.keep_one');

    const remote = {
      ...state,
      groups: state.groups.map((group) =>
        group.id === 'group_b' ? { ...group, roomId: 'z1_vestibule' } : group,
      ),
    };
    const different = transferHero(remote, 'sonya', 'group_a', 'group_b');
    expect(different.ok).toBe(false);
    if (!different.ok) expect(different.error).toBe('party.different_room');

    expect(transferHero(state, 'sonya', 'group_a', 'group_a').ok).toBe(false);
    expect(transferHero(state, 'timur', 'group_a', 'group_b').ok).toBe(false);
    expect(transferHero(state, 'nope', 'group_a', 'group_b').ok).toBe(false);
  });

  it('splits only a single living group, assigning the free canonical id and leaving the active group unchanged', async () => {
    const two = withFlag(await newGame(), 'intro_vestibule_seen');
    const refused = splitGroup(two, 'group_a', ['sonya']);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toBe('party.now');

    const alone = withoutGroup(two, 'group_b');
    const split = splitGroup(alone, 'group_a', ['sonya']);
    expect(split.ok).toBe(true);
    if (!split.ok) return;
    const created = split.state.groups.find((group) => group.id === 'group_b');
    expect(created?.members).toEqual(['sonya']);
    expect(created).toMatchObject({
      roomId: alone.groups[0]?.roomId,
      x: alone.groups[0]?.x,
      y: alone.groups[0]?.y,
      dir: alone.groups[0]?.dir,
    });
    expect(split.state.groups.find((group) => group.id === 'group_a')?.members).toEqual(['gleb', 'lera']);
    expect(heroById(split.state, 'sonya').groupId).toBe('group_b');
    expect(split.state.activeGroupId).toBe('group_a');
    expect(validatePartyInvariants(split.state)).toEqual([]);

    const aloneB = withoutGroup(two, 'group_a');
    const splitB = splitGroup(aloneB, 'group_b', ['mark']);
    expect(splitB.ok).toBe(true);
    if (!splitB.ok) return;
    expect(splitB.state.groups.map((group) => group.id).sort()).toEqual(['group_a', 'group_b']);
    expect(splitB.state.groups.find((group) => group.id === 'group_a')?.members).toEqual(['mark']);
    expect(splitB.state.activeGroupId).toBe('group_b');
    expect(validatePartyInvariants(splitB.state)).toEqual([]);

    expect(splitGroup(alone, 'group_a', []).ok).toBe(false);
    const all = splitGroup(alone, 'group_a', ['gleb', 'lera', 'sonya']);
    expect(all.ok).toBe(false);
    if (!all.ok) expect(all.error).toBe('party.keep_one');
    expect(splitGroup(alone, 'group_a', ['gleb', 'gleb']).ok).toBe(false);
    expect(splitGroup(alone, 'group_a', ['timur']).ok).toBe(false);
  });

  it('merges only after intro, in the same room, within three heroes, always into the active group', async () => {
    const base = await newGame();
    const beforeIntro = mergeGroups(base, 'group_a', 'group_b');
    expect(beforeIntro.ok).toBe(false);
    if (!beforeIntro.ok) expect(beforeIntro.error).toBe('party.now');

    const state = withFlag(base, 'intro_vestibule_seen');
    const inBattle = mergeGroups(state, 'group_a', 'group_b', 'battle');
    expect(inBattle.ok).toBe(false);
    if (!inBattle.ok) expect(inBattle.error).toBe('party.now');

    const tooBig = mergeGroups(state, 'group_a', 'group_b');
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.error).toBe('party.max');

    // Move sonya to group_b, kill timur/mark, make group_b active: then merge
    // with swapped keep/absorb ids — the result must stay in active group_b.
    const moved = transferHero(state, 'sonya', 'group_a', 'group_b');
    if (!moved.ok) throw new Error('transfer');
    let prepared = killHero(moved.state, 'timur');
    prepared = killHero(prepared, 'mark');
    const switched = switchGroup(prepared, 'group_b');
    if (!switched.ok) throw new Error('switch');
    const beforeB = switched.state.groups.find((group) => group.id === 'group_b');
    const merged = mergeGroups(switched.state, 'group_a', 'group_b');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.state.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(merged.state.groups[0]?.members).toEqual(['sonya', 'gleb', 'lera']);
    expect(merged.state.groups[0]).toMatchObject({
      roomId: beforeB?.roomId,
      x: beforeB?.x,
      y: beforeB?.y,
      dir: beforeB?.dir,
    });
    expect(merged.state.activeGroupId).toBe('group_b');
    expect(heroById(merged.state, 'gleb').groupId).toBe('group_b');
    expect(heroById(merged.state, 'lera').groupId).toBe('group_b');
    expect(validatePartyInvariants(merged.state)).toEqual([]);
  });

  it('refuses merges from different rooms and when both groups in same room with keep active', async () => {
    const state = withFlag(await newGame(), 'intro_vestibule_seen');
    const remote: GameState = {
      ...state,
      groups: state.groups.map((group) =>
        group.id === 'group_b' ? { ...group, roomId: 'z1_vestibule' } : group,
      ),
    };
    const different = mergeGroups(remote, 'group_a', 'group_b');
    expect(different.ok).toBe(false);
    if (!different.ok) expect(different.error).toBe('party.different_room');

    let small = killHero(state, 'lera');
    small = killHero(small, 'sonya');
    const beforeA = small.groups.find((group) => group.id === 'group_a');
    const merged = mergeGroups(small, 'group_a', 'group_b');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.state.groups).toHaveLength(1);
    expect(merged.state.groups[0]).toMatchObject({
      id: 'group_a',
      roomId: beforeA?.roomId,
      x: beforeA?.x,
      y: beforeA?.y,
      dir: beforeA?.dir,
    });
    expect(merged.state.groups[0]?.members).toEqual(['gleb', 'timur', 'mark']);
    expect(merged.state.activeGroupId).toBe('group_a');
    for (const id of ['gleb', 'timur', 'mark']) expect(heroById(merged.state, id).groupId).toBe('group_a');
    expect(validatePartyInvariants(merged.state)).toEqual([]);
  });

  it('killHero sets hero_<id>_dead, drops tools (not *_spare) on the group tile, and keeps the story bag', async () => {
    let state = await newGame();
    state = {
      ...state,
      storyBag: ['key_parlor'],
      heroes: state.heroes.map((hero) =>
        hero.id === 'gleb'
          ? { ...hero, slots: ['thermal_lamp_spare', 'medkit'] }
          : hero,
      ),
    };
    const group = activeGroup(state);
    if (!group) throw new Error('group');
    state = killHero(state, 'gleb');
    const fallen = heroById(state, 'gleb');
    expect(fallen.alive).toBe(false);
    expect(fallen.hp).toBe(0);
    expect(fallen.uniqueItem).toBeNull();
    expect(fallen.slots).toEqual([null, null]);
    expect(fallen.groupId).toBe('');
    expect(state.flags.hero_gleb_dead).toBe(true);
    expect(state.storyBag).toEqual(['key_parlor']);
    expect(state.floorItems[group.roomId]).toEqual(
      expect.arrayContaining([
        { itemId: 'thermal_lamp', x: group.x, y: group.y },
        { itemId: 'medkit', x: group.x, y: group.y },
      ]),
    );
    expect(state.floorItems[group.roomId]?.some((item) => item.itemId === 'thermal_lamp_spare')).toBe(false);
    expect(state.groups.find((entry) => entry.id === 'group_a')?.members).toEqual(['lera', 'sonya']);
    expect(state.activeGroupId).toBe('group_a');
    expect(validatePartyInvariants(state)).toEqual([]);
  });

  it('removes an emptied group, switches active and fires onBecomeActive, and leaves no groups when everyone is dead', async () => {
    let state = await newGame();
    const onBecomeActiveHook = vi.fn();
    const onGroupWipeHook = vi.fn();
    state = killHero(state, 'gleb', { hooks: { onBecomeActive: onBecomeActiveHook, onGroupWipe: onGroupWipeHook } });
    state = killHero(state, 'lera');
    expect(onBecomeActiveHook).not.toHaveBeenCalled();
    state = killHero(state, 'sonya', { hooks: { onBecomeActive: onBecomeActiveHook, onGroupWipe: onGroupWipeHook } });
    expect(state.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(state.activeGroupId).toBe('group_b');
    expect(onGroupWipeHook).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_a', activatedGroupId: 'group_b' }),
    );
    expect(onBecomeActiveHook).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'group_b', previousGroupId: 'group_a' }),
    );
    expect(state.counters.encounter_cooldown).toBe(20);
    expect(validatePartyInvariants(state)).toEqual([]);

    state = killHero(state, 'timur');
    state = killHero(state, 'mark');
    expect(state.groups).toEqual([]);
    expect(state.activeGroupId).toBe('');
    expect(state.heroes.every((hero) => !hero.alive)).toBe(true);
    for (const id of ['gleb', 'lera', 'sonya', 'timur', 'mark']) {
      expect(state.flags[`hero_${id}_dead`]).toBe(true);
    }
    expect(validatePartyInvariants(state)).toEqual([]);
  });

  it('groupWipe kills the whole group, switches active, resets cooldown and handles the last group', async () => {
    let state = await newGame();
    const room = state.groups.find((group) => group.id === 'group_a')?.roomId;
    state = groupWipe(state, 'group_a');
    expect(state.groups.map((group) => group.id)).toEqual(['group_b']);
    expect(state.activeGroupId).toBe('group_b');
    expect(state.counters.encounter_cooldown).toBe(20);
    for (const id of ['gleb', 'lera', 'sonya']) {
      expect(heroById(state, id).alive).toBe(false);
      expect(state.flags[`hero_${id}_dead`]).toBe(true);
    }
    expect(state.floorItems[room ?? '']?.map((item) => item.itemId).sort()).toEqual(
      ['thermal_lamp', 'flash_camera', 'lockpicks'].sort(),
    );
    expect(validatePartyInvariants(state)).toEqual([]);

    const last = groupWipe(state, 'group_b');
    expect(last.groups).toEqual([]);
    expect(last.activeGroupId).toBe('');
    expect(last.heroes.every((hero) => !hero.alive)).toBe(true);
    expect(validatePartyInvariants(last)).toEqual([]);
  });

  it('onBecomeActive reports the active group room and normalizes a stale active id', async () => {
    const state = withFlag(await newGame(), 'intro_vestibule_seen');
    const switched = switchGroup(state, 'group_b');
    if (!switched.ok) throw new Error('switch');
    const info = onBecomeActive(switched.state, 'group_a');
    expect(info.groupId).toBe('group_b');
    expect(info.roomId).toBe(activeGroup(switched.state)?.roomId);
    expect(info.becameActive).toBe(true);

    const stale = { ...switched.state, activeGroupId: 'group_missing' };
    const normalized = onBecomeActive(stale);
    expect(normalized.groupId).toBe('group_a');
    expect(normalized.state.activeGroupId).toBe('group_a');
  });

  it('regroupAt uses canonical ids and clears dead heroes', async () => {
    let state = await newGame();
    state = killHero(state, 'gleb');
    state = regroupAt(state, 'z1_vestibule', { x: 2, y: 3 });
    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.activeGroupId).toBe('group_a');
    expect(state.groups.every((group) => group.roomId === 'z1_vestibule' && group.x === 2 && group.y === 3)).toBe(true);
    expect(heroById(state, 'gleb').groupId).toBe('');
    expect(validatePartyInvariants(state)).toEqual([]);
  });

  it('validatePartyInvariants detects legacy/empty/dead-group states', async () => {
    const state = await newGame();
    const broken: GameState = {
      ...state,
      groups: [
        { ...state.groups[0]!, id: 'g1' },
        { ...state.groups[1]!, members: [] as unknown as string[] },
      ],
      activeGroupId: 'g1',
    };
    const errors = validatePartyInvariants(broken);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((error) => error.includes('non-canonical group id'))).toBe(true);
  });

  it('drops dead hero tools in an explicit death room (battle/QTE/event) instead of the group room', async () => {
    const state = await newGame();
    const group = activeGroup(state);
    if (!group) throw new Error('group');
    const died = killHero(state, 'gleb', { roomId: 'z1_vestibule' });
    expect(died.floorItems[group.roomId]).toBeUndefined();
    expect(died.floorItems.z1_vestibule).toEqual([{ itemId: 'thermal_lamp', x: group.x, y: group.y }]);

    const viaString = killHero(state, 'gleb', 'z3_dining');
    expect(viaString.floorItems.z3_dining).toEqual([{ itemId: 'thermal_lamp', x: group.x, y: group.y }]);
    expect(viaString.floorItems[group.roomId]).toBeUndefined();
  });

  it('refuses transfer, split and merge outside exploration/party/groups modes', async () => {
    const base = withFlag(await newGame(), 'intro_vestibule_seen');
    const alone = withoutGroup(base, 'group_b');
    const sized = {
      ...base,
      groups: base.groups.map((group) =>
        group.id === 'group_a' ? { ...group, members: ['gleb'] } : group,
      ),
      heroes: base.heroes.map((hero) =>
        hero.id === 'lera' || hero.id === 'sonya'
          ? { ...hero, alive: false, hp: 0, groupId: '', uniqueItem: null, slots: [null, null] as [null, null] }
          : hero,
      ),
    };
    for (const mode of ['battle', 'qte', 'dialog', 'doc', 'longAction']) {
      const moved = transferHero(base, 'sonya', 'group_a', 'group_b', { mode });
      expect(moved.ok).toBe(false);
      if (!moved.ok) expect(moved.error).toBe('party.now');

      const split = splitGroup(alone, 'group_a', ['sonya'], mode);
      expect(split.ok).toBe(false);
      if (!split.ok) expect(split.error).toBe('party.now');

      const merged = mergeGroups(sized, 'group_a', 'group_b', { mode });
      expect(merged.ok).toBe(false);
      if (!merged.ok) expect(merged.error).toBe('party.now');
    }

    expect(transferHero(base, 'sonya', 'group_a', 'group_b', 'party').ok).toBe(true);
    expect(splitGroup(alone, 'group_a', ['sonya'], 'party').ok).toBe(true);
    expect(mergeGroups(sized, 'group_a', 'group_b', 'party').ok).toBe(true);
  });

  it('killHero records a corpse and a 0..2 blood decal on the death tile, once per hero (#32)', async () => {
    const initial = await newGame();
    const group = activeGroup(initial);
    if (!group) throw new Error('group');
    const killed = killHero(initial, 'gleb');
    expect(killed.deaths).toHaveLength(1);
    const record = killed.deaths[0]!;
    expect(record).toMatchObject({
      heroId: 'gleb',
      roomId: group.roomId,
      x: group.x,
      y: group.y,
      dir: group.dir,
    });
    expect(record.decal).toBeGreaterThanOrEqual(0);
    expect(record.decal).toBeLessThan(BLOOD_DECAL_COUNT);

    // Killing an already fallen hero (or assuming a party state) never duplicates the record.
    const again = killHero(killed, 'gleb');
    expect(again.deaths).toEqual(killed.deaths);

    // Battle/QTE/event room override moves the corpse with the dropped items.
    const remote = killHero(killed, 'lera', { roomId: 'z3_dining' });
    expect(remote.deaths).toHaveLength(2);
    expect(remote.deaths.find((entry) => entry.heroId === 'lera')).toMatchObject({
      roomId: 'z3_dining',
      x: group.x,
      y: group.y,
      dir: group.dir,
    });
    expect(remote.deaths.find((entry) => entry.heroId === 'gleb')).toEqual(record);
    expect(validatePartyInvariants(remote)).toEqual([]);
  });

  it('groupWipe records one corpse per hero on the shared tile with distinct slots (#32)', async () => {
    const initial = await newGame();
    const group = activeGroup(initial);
    if (!group) throw new Error('group');
    const wiped = groupWipe(initial, 'group_a');
    expect(wiped.deaths).toHaveLength(3);
    const roomDeaths = wiped.deaths.filter((entry) => entry.roomId === group.roomId);
    expect(roomDeaths.map((entry) => entry.heroId)).toEqual(['gleb', 'lera', 'sonya']);
    for (const entry of roomDeaths) {
      expect(entry).toMatchObject({
        roomId: group.roomId,
        x: group.x,
        y: group.y,
        dir: group.dir,
      });
      expect(entry.decal).toBeGreaterThanOrEqual(0);
      expect(entry.decal).toBeLessThan(BLOOD_DECAL_COUNT);
    }
    expect(roomDeaths.map((entry) => deathSlotIndex(roomDeaths, entry))).toEqual([0, 1, 2]);

    // Wiping an already empty/removed group adds no records.
    const again = groupWipe(wiped, 'group_a');
    expect(again.deaths).toEqual(wiped.deaths);
  });

  it('ships UI text for party.no_second and party.wiped', async () => {
    const db = await content();
    expect(t(db.i18n, 'party.no_second')).toBe('Вторая связка ещё не с вами.');
    expect(t(db.i18n, 'party.no_second')).not.toBe('party.no_second');
    expect(t(db.i18n, 'party.wiped', { id: 'A' })).toBe('Связка A погибла…');
  });
});
