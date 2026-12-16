import { describe, expect, it, vi } from 'vitest';
import { InputAdapter } from '../../src/ui/InputAdapter';
import type { AudioBus } from '../../src/ui/audio';
import { SCHEMA_VERSION } from '../../src/core/constants';
import { Session, type GameLike } from '../../src/core/Session';
import { GameStateSchema } from '../../src/core/schemas';
import { activeGroup } from '../../src/core/state';
import { validateContent } from '../../src/systems/ContentValidate';
import { createNewGame } from '../../src/systems/GameFactory';
import { shippedContent } from '../helpers';

function fakeGame(): GameLike {
  return {
    scene: {
      isActive: () => false,
      isPaused: () => false,
      start: () => undefined,
      stop: () => undefined,
      pause: () => undefined,
      resume: () => undefined,
      bringToTop: () => undefined,
    },
    registry: { set: () => undefined },
  };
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

describe('shipped content smoke', () => {
  it('loads and validates the shipped content tree', async () => {
    const db = await shippedContent();
    const errors = validateContent(db, { fileExists: () => true });
    expect(errors).toEqual([]);
  });

  it('starts a new game from shipped content and boots the first room event', async () => {
    const db = await shippedContent();
    const state = createNewGame(db, 11);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(GameStateSchema.safeParse(state).success).toBe(true);
    expect(state.heroes.map((hero) => hero.id)).toEqual(['gleb', 'lera', 'timur', 'sonya', 'mark']);
    expect(activeGroup(state)?.roomId).toBe(db.manifest.startRoom);
    expect(state.groups.map((group) => group.id)).toEqual(['group_a', 'group_b']);
    expect(state.storyBag).toEqual([]);
    expect(state.counters.truth_count).toBe(0);

    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), new InputAdapter());
    try {
      session.newGame(11);
      session.autoplay = true;
      await session.bootRoom();
      expect(session.state.flags.intro_porch_seen).toBe(true);
    } finally {
      session.destroy();
    }
  });
});
