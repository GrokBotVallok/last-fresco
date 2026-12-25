import { describe, expect, it } from 'vitest';
import {
  CASSETTE_01_ID,
  CASSETTE_02_ID,
  DICTAPHONE_ITEM_ID,
  DICTAPHONE_PRAYER_BONUS,
  DICTAPHONE_SPARE_ITEM_ID,
  DICTAPHONE_SPARE_PRAYER_BONUS,
  STUDIO_ROOM_ID,
} from '../../src/core/cassetteConfig';
import { cassetteHeardFlag } from '../../src/core/constants';
import { TRUTH_COUNT_COUNTER } from '../../src/core/finalConfig';
import type { GameState, NoteDef } from '../../src/core/schemas';
import { conditionOk } from '../../src/systems/Conditions';
import {
  canListenCassette,
  dictaphonePrayerBonus,
  listenCassette,
} from '../../src/systems/CassetteSystem';
import { createNewGame } from '../../src/systems/GameFactory';
import { bagAdd } from '../../src/systems/InventorySystem';
import { killHero } from '../../src/systems/PartySystem';
import { content } from '../helpers';

const cassette01: NoteDef = {
  id: CASSETTE_01_ID,
  kind: 'cassette',
  titleKey: 'note.cassette_01.title',
  bodyKey: 'note.cassette_01.body',
  truth: 1,
  flagOnHeard: cassetteHeardFlag(CASSETTE_01_ID),
};

const cassette02: NoteDef = {
  id: CASSETTE_02_ID,
  kind: 'cassette',
  titleKey: 'note.cassette_02.title',
  bodyKey: 'note.cassette_02.body',
  truth: 0,
};

async function withCassette(id: string): Promise<GameState> {
  const db = await content();
  return bagAdd(createNewGame(db, 31), id);
}

function inRoom(state: GameState, roomId: string): GameState {
  return {
    ...state,
    groups: state.groups.map((group) =>
      group.id === state.activeGroupId ? { ...group, roomId } : group,
    ),
  };
}

describe('CassetteSystem', () => {
  it('listens with Mark dictaphone, sets heard flag and notesFound', async () => {
    const state = await withCassette(CASSETTE_01_ID);
    expect(canListenCassette(state, cassette01)).toBe(true);
    const next = listenCassette(state, cassette01);
    expect(next.flags[cassetteHeardFlag(CASSETTE_01_ID)]).toBe(true);
    expect(next.notesFound).toContain(CASSETTE_01_ID);
    expect(next.counters[TRUTH_COUNT_COUNTER]).toBe(1);
    expect(conditionOk(next, { cassetteHeard: CASSETTE_01_ID })).toBe(true);
  });

  it('does not add truth twice on replay and leaves cassette_02 without truth', async () => {
    const first = listenCassette(await withCassette(CASSETTE_01_ID), cassette01);
    const replay = listenCassette(first, cassette01);
    expect(replay.counters[TRUTH_COUNT_COUNTER]).toBe(1);
    expect(replay.notesFound.filter((id) => id === CASSETTE_01_ID)).toHaveLength(1);

    const heard02 = listenCassette(await withCassette(CASSETTE_02_ID), cassette02);
    expect(heard02.flags[cassetteHeardFlag(CASSETTE_02_ID)]).toBe(true);
    expect(heard02.notesFound).toContain(CASSETTE_02_ID);
    expect(heard02.counters[TRUTH_COUNT_COUNTER] ?? 0).toBe(0);
  });

  it('refuses listening without the cassette in the story bag', async () => {
    const db = await content();
    const state = createNewGame(db, 32);
    expect(canListenCassette(state, cassette01)).toBe(false);
    expect(listenCassette(state, cassette01)).toEqual(state);
  });

  it('allows the stationary dictaphone_spare only in z4_studio after Mark dies', async () => {
    const db = await content();
    let state = bagAdd(createNewGame(db, 33), CASSETTE_01_ID);
    state = killHero(state, 'mark');
    expect(canListenCassette(state, cassette01)).toBe(false);
    const studio = inRoom(state, STUDIO_ROOM_ID);
    expect(canListenCassette(studio, cassette01)).toBe(true);
    expect(listenCassette(studio, cassette01).flags[cassetteHeardFlag(CASSETTE_01_ID)]).toBe(true);
  });

  it('gives dictaphone +2 anywhere and dictaphone_spare +1 only in z4_studio without stacking', async () => {
    const db = await content();
    const start = createNewGame(db, 34);
    expect(dictaphonePrayerBonus(start, DICTAPHONE_ITEM_ID)).toBe(DICTAPHONE_PRAYER_BONUS);
    expect(dictaphonePrayerBonus(start, DICTAPHONE_SPARE_ITEM_ID)).toBe(0);
    const studio = inRoom(start, STUDIO_ROOM_ID);
    expect(dictaphonePrayerBonus(studio, DICTAPHONE_SPARE_ITEM_ID)).toBe(DICTAPHONE_SPARE_PRAYER_BONUS);
    expect(
      Math.max(
        dictaphonePrayerBonus(studio, DICTAPHONE_ITEM_ID),
        dictaphonePrayerBonus(studio, DICTAPHONE_SPARE_ITEM_ID),
      ),
    ).toBe(DICTAPHONE_PRAYER_BONUS);
  });
});
