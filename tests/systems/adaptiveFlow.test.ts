import { afterEach, describe, expect, it, vi } from 'vitest';
import { Session, type GameLike } from '../../src/core/Session';
import type { ContentDB } from '../../src/core/ContentLoader';
import { createNewGame } from '../../src/systems/GameFactory';
import { killHero } from '../../src/systems/PartySystem';
import { InputAdapter } from '../../src/ui/InputAdapter';
import type { AudioBus } from '../../src/ui/audio';
import { LEGACY_SAVE_KEY, SAVE_AUTO_KEY, SAVE_SLOT_KEYS } from '../../src/systems/SaveSystem';
import { content } from '../helpers';

interface FakeGame {
  game: GameLike;
  active: Set<string>;
  paused: Set<string>;
  started: string[];
  stopped: string[];
  registry: Map<string, unknown>;
}

function fakeGame(): FakeGame {
  const active = new Set<string>();
  const paused = new Set<string>();
  const started: string[] = [];
  const stopped: string[] = [];
  const registry = new Map<string, unknown>();
  const scene = {
    isActive: (key: string) => active.has(key),
    isPaused: (key: string) => paused.has(key),
    start: (key: string) => {
      started.push(key);
      active.add(key);
    },
    stop: (key: string) => {
      stopped.push(key);
      active.delete(key);
      paused.delete(key);
    },
    pause: (key: string) => {
      paused.add(key);
    },
    resume: (key: string) => {
      paused.delete(key);
    },
    bringToTop: () => undefined,
  };
  const game = {
    scene,
    registry: {
      set: (key: string, value: unknown) => registry.set(key, value),
      get: (key: string) => registry.get(key),
    },
  } as unknown as GameLike;
  return { game, active, paused, started, stopped, registry };
}

function fakeAudio(): AudioBus {
  return {
    muted: false,
    unlock: vi.fn(),
    loopPlay: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
  } as unknown as AudioBus;
}

async function makeSession(dbArg?: ContentDB): Promise<{ session: Session; db: ContentDB; game: FakeGame }> {
  const db = dbArg ?? (await content());
  const game = fakeGame();
  const session = new Session(game.game, db, db.i18n, fakeAudio(), new InputAdapter());
  return { session, db, game };
}

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => data.delete(key),
    setItem: (key, value) => data.set(key, value),
  };
}

function withInteractEvent(db: ContentDB, event: ContentDB['events'][number]): ContentDB {
  const probe = { name: 'probe', type: 'interact', x: 1, y: 1, trigger: 'interact' as const, repeat: false };
  return {
    ...db,
    events: [...db.events.filter((entry) => entry.id !== event.id), event],
    rooms: db.rooms.map((room) =>
      room.id === 'z1_porch'
        ? { ...room, interactables: [...room.interactables, { object: probe.name, event: event.id }] }
        : room,
    ),
    runtime: db.runtime.map((entry) =>
      entry.id === 'z1_porch' ? { ...entry, objects: [...entry.objects, probe] } : entry,
    ),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('adaptive Session flow', () => {
  it('switches to ending_0 when the last living hero dies', async () => {
    const { session, db, game } = await makeSession();
    try {
      let state = createNewGame(db, 5);
      for (const id of ['lera', 'sonya', 'timur', 'mark']) state = killHero(state, id);
      expect(state.groups.map((group) => group.id)).toEqual(['group_a']);
      expect(state.groups[0]?.members).toEqual(['gleb']);

      session.assume(state);
      session.killLeader();

      expect(session.state.groups).toEqual([]);
      expect(session.state.activeGroupId).toBe('');
      expect(session.state.heroes.every((hero) => !hero.alive)).toBe(true);
      expect(session.state.flags.hero_gleb_dead).toBe(true);
      expect(session.mode).toBe('ending');
      expect(session.endingId).toBe('ending_0');
      expect(game.started).toContain('Ending');
    } finally {
      session.destroy();
    }
  });

  it('refuses hero exchange, transfer and merge under adaptive conditions', async () => {
    const { session, db } = await makeSession();
    try {
      session.newGame(4);
      session.assume({
        ...session.state,
        flags: { ...session.state.flags, intro_vestibule_seen: true },
      });

      session.mode = 'longAction';
      session.transferHero('sonya', 'group_b');
      expect(session.state.groups.find((group) => group.id === 'group_a')?.members).toEqual([
        'gleb',
        'lera',
        'sonya',
      ]);
      expect(session.toastText).toBe(session.text('party.now'));
      session.mergeInto('group_b');
      expect(session.state.groups).toHaveLength(2);
      expect(session.toastText).toBe(session.text('party.now'));

      session.mode = 'explore';
      session.assume({
        ...session.state,
        groups: session.state.groups.map((group) =>
          group.id === 'group_b' ? { ...group, roomId: 'z1_vestibule' } : group,
        ),
      });
      session.transferHero('sonya', 'group_b');
      expect(session.toastText).toBe(session.text('party.different_room'));
      session.mergeInto('group_b');
      expect(session.toastText).toBe(session.text('party.different_room'));

      session.assume({
        ...session.state,
        groups: session.state.groups.map((group) =>
          group.id === 'group_b' ? { ...group, roomId: 'z1_porch' } : group,
        ),
      });
      session.transferHero('sonya', 'group_b');
      expect(session.state.groups.find((group) => group.id === 'group_b')?.members).toEqual([
        'timur',
        'mark',
        'sonya',
      ]);
      session.transferHero('lera', 'group_b');
      expect(session.toastText).toBe(session.text('party.max'));

      let oneGroup = killHero(createNewGame(db, 4), 'timur');
      oneGroup = killHero(oneGroup, 'mark');
      session.assume(oneGroup);
      expect(session.state.groups.map((group) => group.id)).toEqual(['group_a']);
      session.cycleGroup();
      expect(session.toastText).toBe(session.text('ui.no_second_group'));
      session.transferHero('sonya', 'group_b');
      expect(session.state.groups).toHaveLength(1);
      expect(session.toastText).toBe(session.text('party.missing'));
      session.mergeInto('group_b');
      expect(session.state.groups).toHaveLength(1);

      session.split(['sonya']);
      expect(session.state.groups.map((group) => group.id).sort()).toEqual(['group_a', 'group_b']);
      expect(session.state.groups.find((group) => group.id === 'group_b')?.members).toEqual(['sonya']);
    } finally {
      session.destroy();
    }
  });

  it('saves manual slots and auto after death and loads them back through Session', async () => {
    const db = await content();
    const storage = memory();
    vi.stubGlobal('localStorage', storage);
    const { session } = await makeSession(db);
    try {
      session.newGame(9);
      session.assume({
        ...session.state,
        flags: { ...session.state.flags, intro_vestibule_seen: true, map_opened: true, read_note_01: true },
        storyBag: ['key_parlor'],
        counters: { ...session.state.counters, truth_count: 2 },
      });
      expect(session.saveTo(0)).toBe(true);
      expect(storage.getItem(SAVE_SLOT_KEYS[0])).not.toBeNull();
      expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();

      session.newGame(10);
      expect(session.state.seed).toBe(10);
      expect(session.loadInto(0)).toBe(true);
      expect(session.state.seed).toBe(9);
      expect(session.state.flags.intro_vestibule_seen).toBe(true);
      expect(session.state.storyBag).toEqual(['key_parlor']);
      expect(session.state.counters.truth_count).toBe(2);

      session.killLeader();
      expect(storage.getItem(SAVE_AUTO_KEY)).not.toBeNull();
      session.newGame(11);
      expect(session.loadInto('auto')).toBe(true);
      expect(session.state.seed).toBe(9);
      expect(session.state.flags.hero_gleb_dead).toBe(true);
      expect(session.state.floorItems.z1_porch?.some((item) => item.itemId === 'thermal_lamp')).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('cancels longAction with X and interrupts it with an encounter in Session', async () => {
    const base = await content();
    const withEvent = withInteractEvent(base, {
      id: 'ev_long_probe',
      trigger: 'interact',
      then: [
        { longAction: { id: 'knock_wall', durationMs: 5000, interruptOnEncounter: true } },
        { setFlag: 'long_probe_done' },
      ],
    });
    const modified: ContentDB = {
      ...withEvent,
      rooms: withEvent.rooms.map((room) =>
        room.id === 'z1_porch' ? { ...room, encounter: { chancePercent: 100 } } : room,
      ),
    };

    vi.useFakeTimers();
    const { session } = await makeSession(modified);
    try {
      session.newGame(5);
      const cancelled = session.interact();
      await vi.advanceTimersByTimeAsync(0);
      expect(session.mode).toBe('longAction');
      session.handleKey('KeyX');
      await cancelled;
      expect(session.mode).toBe('explore');
      expect(session.longAction).toBeNull();
      expect(session.state.flags.long_probe_done).toBeUndefined();

      session.newGame(5);
      const interrupted = session.interact();
      await vi.advanceTimersByTimeAsync(900);
      await interrupted;
      await vi.advanceTimersByTimeAsync(0);
      expect(session.state.flags.long_probe_done).toBeUndefined();
      expect(session.mode).toBe('battle');
      const config = session.battleConfig;
      if (!config) throw new Error('battle config');
      expect(config.encounterId).toMatch(/^enc_porch_/);

      session.resolveBattle({
        outcome: 'fled',
        encounterId: config.encounterId ?? 'enc_porch_shadow',
        noFlee: config.noFlee === true,
        heroes: config.heroes.map((hero) => ({
          id: hero.id,
          hp: hero.hp,
          prayer: hero.prayer,
          alive: true,
          items: hero.items.map((item) => ({ id: item.id, source: item.source })),
        })),
        log: [],
        rngState: session.state.rngState,
        consumedFromBag: [],
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(session.mode).toBe('explore');
    } finally {
      session.destroy();
    }
  });
});
