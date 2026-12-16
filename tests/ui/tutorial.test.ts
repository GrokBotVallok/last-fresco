import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import type { GameState } from '../../src/core/schemas';
import { HINT_IDS } from '../../src/systems/PrototypeSpec';
import { createNewGame } from '../../src/systems/GameFactory';
import {
  HINT_CATALOG,
  HINT_FLAG_PREFIX,
  bossPrepTextKey,
  catalogIds,
  isHintSeen,
  markHintSeen,
  pickHint,
  resetHints,
  seenHintIds,
  syncObsoleteHints,
  windowHintId,
  type HintContext,
} from '../../src/ui/tutorial';
import type { StorageLike } from '../../src/ui/settings';
import { content } from '../helpers';

const ru = JSON.parse(readFileSync(path.resolve('public/i18n/ru.json'), 'utf8')) as Record<string, Record<string, string>>;

function memoryStorage(
  seed: Record<string, string> = {},
): StorageLike & { data: Map<string, string>; length: number; key(index: number): string | null } {
  const data = new Map<string, string>(Object.entries(seed));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function baseState(db: ContentDB): GameState {
  const state = createNewGame(db, 1);
  return {
    ...state,
    flags: { ...state.flags },
    counters: { ...state.counters },
    storyBag: [...state.storyBag],
    notesFound: [...state.notesFound],
    floorItems: { ...state.floorItems },
  };
}

function ctxFor(
  db: ContentDB,
  state: GameState,
  overrides: Partial<HintContext> = {},
): HintContext {
  return {
    state,
    content: db,
    settings: { showHints: true },
    mode: 'explore',
    storage: memoryStorage(),
    ...overrides,
  };
}

describe('tutorial hint catalog (03 §5)', () => {
  it('lists all 38 canonical ids from 03 §5 with existing ru.json text keys', async () => {
    const db = await content();
    const state = baseState(db);
    expect(HINT_IDS).toHaveLength(38);
    expect(new Set(HINT_IDS).size).toBe(38);
    expect(catalogIds().sort()).toEqual([...HINT_IDS].sort());
    expect(HINT_CATALOG).toHaveLength(38);
    for (const def of HINT_CATALOG) {
      const ctx = ctxFor(db, state);
      const key = typeof def.textKey === 'function' ? def.textKey(ctx) : def.textKey;
      expect(key.startsWith('hint.'), def.id).toBe(true);
      expect(ru.hint?.[key.slice('hint.'.length)], key).toBeTypeOf('string');
    }
    for (const key of [
      'ui_tut_boss_prep_kit',
      'ui_tut_boss_prep_spare',
      'ui_tut_boss_prep_other',
    ]) {
      expect(ru.hint?.[key], key).toBeTypeOf('string');
    }
  });

  it('supports seeing and resetting ui_tut_* flags without touching other storage', () => {
    const storage = memoryStorage({ 'game.save.v2.slot1': 'save', 'freska.settings.v1': 'settings' });
    expect(seenHintIds(storage)).toEqual([]);
    markHintSeen('ui_tut_move', storage);
    markHintSeen('ui_tut_qte', storage);
    storage.setItem('ui_tut_custom_extra', '1');
    expect(isHintSeen('ui_tut_move', storage)).toBe(true);
    expect(seenHintIds(storage)).toEqual(['ui_tut_move', 'ui_tut_qte']);

    resetHints(storage);
    expect(isHintSeen('ui_tut_move', storage)).toBe(false);
    expect(isHintSeen('ui_tut_qte', storage)).toBe(false);
    expect(storage.getItem('ui_tut_custom_extra')).toBeNull();
    expect(storage.getItem('game.save.v2.slot1')).toBe('save');
    expect(storage.getItem('freska.settings.v1')).toBe('settings');
    expect([...storage.data.keys()].filter((key) => key.startsWith(HINT_FLAG_PREFIX))).toEqual([]);
  });

  it('is suppressed when hints are off except critical and QTE key hints', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.intro_porch_seen = true;
    const off = ctxFor(db, state, { settings: { showHints: false }, mode: 'explore' });
    expect(pickHint(off)).toBeNull();

    const qte = ctxFor(db, state, { settings: { showHints: false }, mode: 'qte' });
    expect(pickHint(qte)?.id).toBe('ui_tut_qte');

    state.flags.front_door_sealed = true;
    const sealed = ctxFor(db, state, { settings: { showHints: false }, mode: 'explore', event: 'house_entered' });
    expect(pickHint(sealed)?.id).toBe('ui_tut_sealed');
  });

  it('shows hints only in allowed modes (no QTE/dialog/battle/modal leaks)', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.intro_porch_seen = true;
    expect(pickHint(ctxFor(db, state, { mode: 'battle' }))).toBeNull();
    expect(pickHint(ctxFor(db, state, { mode: 'qte' }))?.id).toBe('ui_tut_qte');
    expect(pickHint(ctxFor(db, state, { mode: 'dialog' }))).toBeNull();
    expect(pickHint(ctxFor(db, state, { mode: 'groups' }))).toBeNull();
    expect(pickHint(ctxFor(db, state, { mode: 'doc' }))?.id).toBe('ui_tut_doc_read');
    expect(pickHint(ctxFor(db, state, { mode: 'prototypeEnd' }))?.id).toBe('ui_tut_ending_save');
    expect(pickHint(ctxFor(db, state, { mode: 'ending' }))?.id).toBe('ui_tut_ending_save');

    const battle = ctxFor(db, state, { mode: 'battle', event: 'battle_command' });
    expect(pickHint(battle)?.id).toBe('ui_tut_battle_basic');

    state.flags.intro_vestibule_seen = true;
    const groups = ctxFor(db, state, { mode: 'groups', event: 'exchange' });
    expect(pickHint(groups)?.id).toBe('ui_tut_exchange');
  });

  it('adapts group_switch to a living second group and hides it otherwise', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.intro_vestibule_seen = true;
    expect(pickHint(ctxFor(db, state))?.id).toBe('ui_tut_group_switch');

    const deadB = {
      ...state,
      heroes: state.heroes.map((hero) =>
        hero.groupId === 'group_b' ? { ...hero, alive: false, hp: 0 } : hero,
      ),
      groups: state.groups.filter((group) => group.id !== 'group_b'),
    };
    const ctx = ctxFor(db, deadB);
    syncObsoleteHints(ctx);
    expect(isHintSeen('ui_tut_group_switch', ctx.storage)).toBe(true);
    expect(pickHint(ctx)?.id).not.toBe('ui_tut_group_switch');
  });

  it('adapts kitchen hints to thermal_lamp availability', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.z2_kitchen_seen = true;
    for (const group of state.groups) group.roomId = 'z2_kitchen';
    // Gleb starts with thermal_lamp as a unique item.
    const lamp = pickHint(ctxFor(db, state, { state: { ...state, activeGroupId: 'group_a' } }));
    expect(lamp?.id).toBe('ui_tut_kitchen_lamp');
    expect(lamp?.textKey).toBe('hint.ui_tut_kitchen_lamp');

    const noLampState: GameState = {
      ...state,
      activeGroupId: 'group_b',
      storyBag: [],
      floorItems: {},
      heroes: state.heroes.map((hero) => ({ ...hero, uniqueItem: hero.uniqueItem === 'thermal_lamp' ? null : hero.uniqueItem })),
    };
    const knock = pickHint(ctxFor(db, noLampState));
    expect(knock?.id).toBe('ui_tut_kitchen_knock');
    expect(knock?.textKey).toBe('hint.ui_tut_kitchen_knock');
  });

  it('picks the boss_prep text variant from kit, dead Timur and group composition', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.z3_parlor_seen = true;
    for (const group of state.groups) group.roomId = 'z3_parlor';

    // Group A has no restorer_kit, Timur is alive in group B -> other-group variant.
    expect(bossPrepTextKey(ctxFor(db, state))).toBe('hint.ui_tut_boss_prep_other');

    // Kit in storyBag -> kit variant.
    const withKit: GameState = { ...state, storyBag: ['restorer_kit'] };
    expect(bossPrepTextKey(ctxFor(db, withKit))).toBe('hint.ui_tut_boss_prep_kit');

    // Timur dead, spare not taken -> spare variant.
    const timurDead: GameState = {
      ...state,
      storyBag: [],
      heroes: state.heroes.map((hero) => (hero.id === 'timur' ? { ...hero, alive: false, hp: 0, uniqueItem: null } : hero)),
    };
    expect(bossPrepTextKey(ctxFor(db, timurDead))).toBe('hint.ui_tut_boss_prep_spare');
    const prepStorage = memoryStorage();
    markHintSeen('ui_tut_parlor_save', prepStorage);
    const prep = pickHint(ctxFor(db, timurDead, { storage: prepStorage }));
    expect(prep?.id).toBe('ui_tut_boss_prep');
    expect(prep?.textKey).toBe('hint.ui_tut_boss_prep_spare');

    // Timur alive in the same group and kit in group -> kit variant.
    const sameGroup: GameState = {
      ...state,
      activeGroupId: 'group_b',
      heroes: state.heroes.map((hero) =>
        hero.id === 'timur' ? { ...hero, groupId: 'group_b' } : hero.id === 'lera' ? { ...hero, groupId: 'group_b' } : hero,
      ),
    };
    // Move restorer_kit into the active group through Timur's unique item.
    expect(bossPrepTextKey(ctxFor(db, sameGroup))).toBe('hint.ui_tut_boss_prep_kit');
  });

  it('adapts fresco flash hints to having flash_camera', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.z3_parlor_seen = true;
    for (const group of state.groups) group.roomId = 'z3_parlor';

    const storage = memoryStorage();
    markHintSeen('ui_tut_parlor_save', storage);
    const withCamera = pickHint(ctxFor(db, state, { event: 'fresco_02_interact', storage }));
    expect(withCamera?.id).toBe('ui_tut_fresco_flash_ok');

    const noCamera: GameState = {
      ...state,
      heroes: state.heroes.map((hero) => (hero.uniqueItem === 'flash_camera' ? { ...hero, uniqueItem: null } : hero)),
      storyBag: [],
    };
    const storage2 = memoryStorage();
    markHintSeen('ui_tut_parlor_save', storage2);
    const missing = pickHint(ctxFor(db, noCamera, { event: 'fresco_02_interact', storage: storage2 }));
    expect(missing?.id).toBe('ui_tut_fresco_flash');
  });

  it('adapts service window hints to the second group location and hides them without one', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.z3_easthall_seen = true;
    for (const group of state.groups) group.roomId = 'z3_east_hall';
    expect(windowHintId(ctxFor(db, state))).toBe('ui_tut_window_help');
    const storage = memoryStorage();
    markHintSeen('ui_tut_east_hall', storage);
    expect(pickHint(ctxFor(db, state, { storage }))?.id).toBe('ui_tut_window_help');

    const split: GameState = {
      ...state,
      groups: state.groups.map((group) => (group.id === 'group_b' ? { ...group, roomId: 'z1_vestibule' } : group)),
    };
    expect(windowHintId(ctxFor(db, split))).toBe('ui_tut_window_no_help');
    expect(pickHint(ctxFor(db, split, { storage }))?.id).toBe('ui_tut_window_no_help');

    const alone: GameState = {
      ...state,
      groups: state.groups.filter((group) => group.id === 'group_a'),
      heroes: state.heroes.map((hero) => (hero.groupId === 'group_b' ? { ...hero, alive: false, hp: 0 } : hero)),
    };
    expect(windowHintId(ctxFor(db, alone))).toBeNull();
  });

  it('marks one-shot hints and lets repeatable hints reappear after 20 seconds', async () => {
    const db = await content();
    const state = baseState(db);
    state.flags.intro_vestibule_seen = true;
    const storage = memoryStorage();
    const first = pickHint(ctxFor(db, state, { storage, mode: 'groups' }));
    expect(first?.id).toBe('ui_tut_exchange');
    expect(first?.oneShot).toBe(false);

    const exchangeState: GameState = { ...state, activeGroupId: 'group_b' };
    // Two groups together -> repeatable exchange hint with a 20 s throttle.
    const now = 100_000;
    const throttled = pickHint(
      ctxFor(db, exchangeState, {
        storage,
        mode: 'groups',
        now: now + 5_000,
        lastShownAt: { ui_tut_exchange: now },
      }),
    );
    expect(throttled).toBeNull();
    const afterWindow = pickHint(
      ctxFor(db, exchangeState, {
        storage,
        mode: 'groups',
        now: now + 21_000,
        lastShownAt: { ui_tut_exchange: now },
      }),
    );
    expect(afterWindow?.id).toBe('ui_tut_exchange');

    const moveState: GameState = { ...baseState(db), flags: { intro_porch_seen: true } };
    const move = pickHint(ctxFor(db, moveState, { storage }));
    expect(move?.id).toBe('ui_tut_move');
    expect(move?.oneShot).toBe(true);
    markHintSeen('ui_tut_move', storage);
    expect(pickHint(ctxFor(db, moveState, { storage }))).toBeNull();
  });
});
