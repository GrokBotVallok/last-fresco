import { describe, expect, it, vi } from 'vitest';
import type { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { Session, type GameLike } from '../../src/core/Session';
import type { ContentDB } from '../../src/core/ContentLoader';
import { createNewGame } from '../../src/systems/GameFactory';
import { activeGroup } from '../../src/core/state';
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

async function makeSession(): Promise<{ session: Session; db: ContentDB; game: FakeGame }> {
  const db = await content();
  const game = fakeGame();
  const session = new Session(game.game, db, db.i18n, fakeAudio(), new InputAdapter());
  return { session, db, game };
}

describe('Session owns GameState', () => {
  it('creates, replaces and adopts state only through Session', async () => {
    const { session, db } = await makeSession();
    try {
      const initial = session.state;
      session.newGame(7);
      const expected = createNewGame(db, 7);
      expect(session.state).not.toBe(initial);
      expect(session.state.rngState).toBe(expected.rngState);
      expect(activeGroup(session.state)?.roomId).toBe(db.manifest.startRoom);
      expect(session.mode).toBe('explore');

      const loaded = createNewGame(db, 11);
      session.assume(loaded);
      expect(session.state).toBe(loaded);

      const before = session.state;
      session.face('w');
      expect(session.state).not.toBe(before);
      expect(activeGroup(session.state)?.dir).toBe('w');
    } finally {
      session.destroy();
    }
  });

  it('forwards keys to menus and switches modes in explore', async () => {
    const { session, db, game } = await makeSession();
    try {
      session.newGame(5);
      expect(session.state.heroes).toHaveLength(db.heroes.length);
      session.handleKey('KeyI');
      expect(session.mode).toBe('inventory');
      const menuKey = vi.fn();
      session.menuKey = menuKey;
      session.handleKey('ArrowDown');
      expect(menuKey).toHaveBeenCalledWith('ArrowDown');

      session.mode = 'explore';
      session.handleKey('Escape');
      expect(session.mode).toBe('menu');
      expect(game.registry.get('session')).toBeUndefined();
    } finally {
      session.destroy();
    }
  });

  it('cycles groups and healAll replaces state immutably', async () => {
    const { session } = await makeSession();
    try {
      session.newGame(5);
      session.assume({
        ...session.state,
        flags: { ...session.state.flags, intro_vestibule_seen: true },
      });
      if (session.state.groups.length > 1) {
        const first = session.state.activeGroupId;
        session.cycleGroup();
        expect(session.state.activeGroupId).not.toBe(first);
      }
      const damaged = {
        ...session.state,
        heroes: session.state.heroes.map((hero, index) =>
          index === 0 ? { ...hero, hp: Math.max(1, hero.hp - 1), alive: true } : hero,
        ),
      };
      session.assume(damaged);
      session.healAll();
      expect(session.state).not.toBe(damaged);
      expect(session.state.heroes[0]?.hp).toBe(session.state.heroes[0]?.maxHp);
    } finally {
      session.destroy();
    }
  });

  it('labels canonical group_a/group_b as A/B and legacy g1/g2 as 1/2', async () => {
    const { session } = await makeSession();
    try {
      expect(session.groupLabel('group_a')).toBe('A');
      expect(session.groupLabel('group_b')).toBe('B');
      expect(session.groupLabel('g1')).toBe('1');
      expect(session.groupLabel('g2')).toBe('2');
      expect(session.groupLabel('solo')).toBe('solo');
    } finally {
      session.destroy();
    }
  });

  it('leaves the session registry entry and returns to Title', async () => {
    const { session, game } = await makeSession();
    game.registry.set('session', session);
    session.newGame(5);
    session.toTitle();
    expect(game.registry.get('session')).toBeNull();
    expect(game.started).toContain('Title');
  });
});
