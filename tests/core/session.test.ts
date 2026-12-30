import { describe, expect, it, vi } from 'vitest';
import type { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { Session, type GameLike } from '../../src/core/Session';
import type { ContentDB } from '../../src/core/ContentLoader';
import { createNewGame } from '../../src/systems/GameFactory';
import { killHero } from '../../src/systems/PartySystem';
import { activeGroup, heroById } from '../../src/core/state';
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

async function quietContent(): Promise<ContentDB> {
  const db = await content();
  const enterEvent: ContentDB['events'][number] = {
    id: 'ev_quiet_enter',
    trigger: 'enter',
    then: [{ setFlag: 'quiet_enter' }],
  };
  return {
    ...db,
    events: [...db.events, enterEvent],
    rooms: db.rooms.map((room) =>
      room.id === db.manifest.startRoom ? { ...room, onEnter: 'ev_quiet_enter' } : room,
    ),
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

function autoSceneContent(db: ContentDB, autoMs: number, skippable: boolean): ContentDB {
  return withInteractEvent(db, {
    id: 'ev_auto_scene',
    trigger: 'interact',
    autoMs,
    skippable,
    then: [{ say: { speaker: 'narrator', text: 'intro.1' } }, { setFlag: 'auto_scene_done' }],
  });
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
      expect(session.mode).toBe('pause');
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

  it('shows translated text when switching groups before the vestibule intro', async () => {
    const { session } = await makeSession();
    try {
      session.newGame(5);
      session.switchTo('group_b');
      expect(session.state.activeGroupId).toBe('group_a');
      expect(session.toastText).toBe('Вторая связка ещё не с вами.');
    } finally {
      session.destroy();
    }
  });

  it('rechecks the active room onEnter via onBecomeActive after switchTo', async () => {
    const db = await quietContent();
    const { session } = await makeSession(db);
    try {
      session.newGame(5);
      session.assume({
        ...session.state,
        flags: { ...session.state.flags, intro_vestibule_seen: true },
      });
      session.switchTo('group_b');
      expect(session.state.activeGroupId).toBe('group_b');
      await vi.waitFor(() => expect(session.state.flags.quiet_enter).toBe(true));
    } finally {
      session.destroy();
    }
  });

  it('shows the group wipe message and runs onBecomeActive when killLeader wipes the active group', async () => {
    const db = await quietContent();
    const { session } = await makeSession(db);
    try {
      let state = createNewGame(db, 5);
      state = killHero(state, 'lera');
      state = killHero(state, 'sonya');
      session.assume(state);
      session.killLeader();
      expect(session.state.activeGroupId).toBe('group_b');
      expect(session.state.flags.hero_gleb_dead).toBe(true);
      expect(session.toastText).toBe('Связка A погибла…');
      await vi.waitFor(() => expect(session.state.flags.quiet_enter).toBe(true));
    } finally {
      session.destroy();
    }
  });

  it('emits death only for newly recorded deaths (#32)', async () => {
    const db = await content();
    const { session } = await makeSession(db);
    const seen: string[] = [];
    const off = session.bus.on('death', (record) =>
      seen.push(`${record.heroId}@${record.roomId}:${record.x},${record.y}`),
    );
    try {
      // Existing death records in an assumed state are not announced.
      session.assume(killHero(createNewGame(db, 5), 'gleb'));
      session.healAll();
      expect(seen).toEqual([]);

      // A session action that kills the leader emits exactly one new death.
      session.killLeader();
      expect(seen).toHaveLength(1);
      expect(session.state.deaths).toHaveLength(2);
      const fresh = session.state.deaths.at(-1)!;
      expect(fresh.heroId).toBe('lera');
      expect(seen[0]).toBe(`${fresh.heroId}@${fresh.roomId}:${fresh.x},${fresh.y}`);

      // Re-adopting unchanged deaths must not re-emit.
      session.healAll();
      expect(seen).toHaveLength(1);
    } finally {
      off();
      session.destroy();
    }
  });

  it('runs the target room onEnter after an event teleports the active group', async () => {
    const db = await content();
    const teleportEvent: ContentDB['events'][number] = {
      id: 'ev_tp_test',
      trigger: 'interact',
      then: [{ teleport: { room: 'z1_vestibule', spawn: 'from_porch' } }],
    };
    const vestibuleEnter: ContentDB['events'][number] = {
      id: 'ev_vestibule_onenter',
      trigger: 'enter',
      then: [{ setFlag: 'vestibule_entered' }],
    };
    const extended = withInteractEvent(db, teleportEvent);
    const modified: ContentDB = {
      ...extended,
      events: [...extended.events, vestibuleEnter],
      rooms: extended.rooms.map((room) =>
        room.id === 'z1_vestibule' ? { ...room, onEnter: 'ev_vestibule_onenter' } : room,
      ),
    };
    const { session } = await makeSession(modified);
    try {
      session.newGame(5);
      await session.interact();
      expect(activeGroup(session.state)?.roomId).toBe('z1_vestibule');
      expect(session.state.flags.vestibule_entered).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('performs interaction and advances dialogue with KeyE like Enter/Z', async () => {
    const db = await content();
    const eEvent: ContentDB['events'][number] = {
      id: 'ev_keye_probe',
      trigger: 'interact',
      then: [{ say: { speaker: 'narrator', text: 'intro.1' } }, { setFlag: 'keye_probe' }],
    };
    const { session } = await makeSession(withInteractEvent(db, eEvent));
    try {
      session.newGame(5);
      session.handleKey('KeyE');
      await vi.waitFor(() => expect(session.mode).toBe('dialog'));
      expect(session.line?.text).toBe(session.text('intro.1'));
      expect(session.state.flags.keye_probe).toBeUndefined();
      session.handleKey('KeyE');
      await vi.waitFor(() => expect(session.mode).toBe('explore'));
      expect(session.state.flags.keye_probe).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('resolves monster: and npc: speaker names from i18n', async () => {
    const { session } = await makeSession();
    try {
      const internals = session as unknown as { speakerName(speaker: string): string };
      expect(internals.speakerName('monster:wet_shadow')).toBe(session.text('monster.wet_shadow.name'));
      expect(internals.speakerName('npc:unknown_person')).toBe('unknown_person');
      expect(internals.speakerName('narrator')).toBe('');
    } finally {
      session.destroy();
    }
  });

  it('wires hybrid voice clips and role kinds into dialogue lines (#139)', async () => {
    const db = await content();
    const voiceEvent: ContentDB['events'][number] = {
      id: 'ev_voice_probe',
      trigger: 'interact',
      then: [{ say: { speaker: 'narrator', text: 'ev.intro_vestibule.1' } }],
    };
    const playVoice = vi.fn(() => true);
    const audio = {
      muted: false,
      unlock: vi.fn(),
      loopPlay: vi.fn(),
      play: vi.fn(),
      playVoice,
      stop: vi.fn(),
    } as unknown as AudioBus;
    const game = fakeGame();
    const modified = withInteractEvent(db, voiceEvent);
    const session = new Session(game.game, modified, modified.i18n, audio, new InputAdapter());
    try {
      session.newGame(5);
      session.handleKey('KeyE');
      await vi.waitFor(() => expect(session.mode).toBe('dialog'));
      expect(session.line?.voiceKind).toBe('narrator');
      expect(session.line?.voiceClip).toBe('voice_narrator_ev_intro_vestibule_1');
      expect(playVoice).toHaveBeenCalledWith('voice_narrator_ev_intro_vestibule_1');
    } finally {
      session.destroy();
    }
  });

  it('maps the Z6–Z7 hero and monster speakers to their own voice clips (#127)', async () => {
    const db = await content();
    const cases: { speaker: string; kind: string; clip: string }[] = [
      { speaker: 'gleb', kind: 'hero', clip: 'voice_gleb_intro_1' },
      { speaker: 'monster:boss_keeper', kind: 'monster', clip: 'voice_monster_boss_keeper_intro_1' },
    ];
    for (const probe of cases) {
      const voiceEvent: ContentDB['events'][number] = {
        id: 'ev_voice_probe',
        trigger: 'interact',
        then: [{ say: { speaker: probe.speaker, text: 'intro.1' } }],
      };
      const playVoice = vi.fn(() => true);
      const audio = {
        muted: false,
        unlock: vi.fn(),
        loopPlay: vi.fn(),
        play: vi.fn(),
        playVoice,
        stop: vi.fn(),
      } as unknown as AudioBus;
      const game = fakeGame();
      const modified = withInteractEvent(db, voiceEvent);
      const session = new Session(game.game, modified, modified.i18n, audio, new InputAdapter());
      try {
        session.newGame(5);
        session.handleKey('KeyE');
        await vi.waitFor(() => expect(session.mode).toBe('dialog'));
        expect(session.line?.voiceKind).toBe(probe.kind);
        expect(session.line?.voiceClip).toBe(probe.clip);
        expect(playVoice).toHaveBeenCalledWith(probe.clip);
      } finally {
        session.destroy();
      }
    }
  });

  it('picks up floor items on interaction and reports locked exits', async () => {
    const db = await content();
    const lockedDb: ContentDB = {
      ...db,
      rooms: db.rooms.map((room) =>
        room.id === 'z1_porch'
          ? {
              ...room,
              exits: [
                ...room.exits,
                { object: 'party_b', to: 'z1_vestibule', spawn: 'from_porch', requires: { flag: 'locked_probe' } },
              ],
            }
          : room,
      ),
    };
    const { session } = await makeSession(lockedDb);
    try {
      session.newGame(5);
      const group = activeGroup(session.state);
      if (!group) throw new Error('group');
      session.assume({
        ...session.state,
        floorItems: { [group.roomId]: [{ itemId: 'thermal_lamp', x: group.x, y: group.y }] },
      });
      await session.interact();
      expect(session.state.storyBag).toContain('thermal_lamp');
      expect(session.state.floorItems[group.roomId]).toBeUndefined();
      expect(activeGroup(session.state)?.roomId).toBe(group.roomId);

      session.assume({
        ...session.state,
        groups: session.state.groups.map((entry) =>
          entry.id === group.id ? { ...entry, x: 1, y: 1, dir: 'e' as const } : entry,
        ),
      });
      await session.interact();
      expect(session.toastText).toBe(session.text('door.locked'));
    } finally {
      session.destroy();
    }
  });

  it('auto-closes non-skippable autoMs scenes and ignores manual advance until the timer', async () => {
    const db = autoSceneContent(await content(), 150, false);
    const { session } = await makeSession(db);
    try {
      session.newGame(5);
      const pending = session.interact();
      await vi.waitFor(() => expect(session.mode).toBe('dialog'));
      expect(session.line?.text).toBe(session.text('intro.1'));
      session.advance();
      expect(session.mode).toBe('dialog');
      await pending;
      expect(session.mode).toBe('explore');
      expect(session.line).toBeNull();
      expect(session.state.flags.auto_scene_done).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('lets skippable autoMs scenes be closed manually', async () => {
    const db = autoSceneContent(await content(), 5000, true);
    const { session } = await makeSession(db);
    try {
      session.newGame(5);
      const pending = session.interact();
      await vi.waitFor(() => expect(session.mode).toBe('dialog'));
      session.advance();
      await pending;
      expect(session.mode).toBe('explore');
      expect(session.state.flags.auto_scene_done).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('passes the current Session mode to party operations and wires transferHero', async () => {
    const { session } = await makeSession();
    try {
      session.newGame(4);
      session.assume({
        ...session.state,
        flags: { ...session.state.flags, intro_vestibule_seen: true },
      });
      session.mode = 'battle';
      session.mergeInto('group_b');
      expect(session.state.groups).toHaveLength(2);
      expect(session.toastText).toBe(session.text('party.now'));

      session.mode = 'groups';
      session.transferHero('sonya', 'group_b');
      expect(session.state.groups.find((group) => group.id === 'group_a')?.members).toEqual(['gleb', 'lera']);
      expect(session.state.groups.find((group) => group.id === 'group_b')?.members).toEqual([
        'timur',
        'mark',
        'sonya',
      ]);
      expect(session.state.activeGroupId).toBe('group_a');
    } finally {
      session.destroy();
    }
  });

  it('routes prototype screen modes and gates map/groups by flags', async () => {
    const { session, game } = await makeSession();
    try {
      session.newGame(5);
      session.mode = 'explore';
      session.handleKey('KeyM');
      expect(session.mode).toBe('explore');
      expect(session.toastText).toBe(session.text('ui.map_unavailable'));

      session.handleKey('KeyG');
      expect(session.mode).toBe('explore');
      expect(session.toastText).toBe(session.text('ui.groups_unavailable'));

      session.handleKey('KeyJ');
      expect(session.mode).toBe('journal');
      expect(game.started).toContain('Journal');
      session.closeScreen();
      expect(session.mode).toBe('explore');

      session.handleKey('KeyX');
      expect(session.mode).toBe('pause');
      expect(game.started).toContain('Pause');
      session.closeScreen();

      session.assume({
        ...session.state,
        flags: { ...session.state.flags, map_opened: true, intro_vestibule_seen: true },
      });
      session.handleKey('KeyM');
      expect(session.mode).toBe('map');
      expect(game.started).toContain('Map');
      session.closeScreen();
      expect(session.mode).toBe('explore');

      session.handleKey('KeyG');
      expect(session.mode).toBe('groups');
      expect(game.started).toContain('Group');
      session.closeScreen();
      expect(session.mode).toBe('explore');
    } finally {
      session.destroy();
    }
  });

  it('keeps the groups screen open on switchTo and defers room onEnter until it closes', async () => {
    const db = await quietContent();
    const { session } = await makeSession(db);
    try {
      session.newGame(5);
      session.assume({
        ...session.state,
        flags: { ...session.state.flags, intro_vestibule_seen: true },
      });
      session.mode = 'groups';
      session.switchTo('group_b');
      expect(session.state.activeGroupId).toBe('group_b');
      expect(session.mode).toBe('groups');
      expect(session.state.flags.quiet_enter).toBeUndefined();
      await Promise.resolve();
      expect(session.state.flags.quiet_enter).toBeUndefined();
      session.closeScreen();
      expect(session.mode).toBe('explore');
      await vi.waitFor(() => expect(session.state.flags.quiet_enter).toBe(true));
    } finally {
      session.destroy();
    }
  });

  it('applies a medkit from the inventory scene and toasts a full-health refusal', async () => {
    const { session } = await makeSession();
    try {
      session.newGame(5);
      const wounded = {
        ...session.state,
        heroes: session.state.heroes.map((hero) => {
          if (hero.id === 'gleb') return { ...hero, hp: 10, slots: ['medkit', null] as [string | null, string | null] };
          if (hero.id === 'lera') return { ...hero, hp: 20, slots: ['medkit', null] as [string | null, string | null] };
          return hero;
        }),
      };
      session.assume(wounded);
      session.mode = 'inventory';
      session.useItem('gleb', 'medkit', 'gleb');
      expect(heroById(session.state, 'gleb').hp).toBe(25);
      expect(heroById(session.state, 'gleb').slots[0]).toBeNull();

      session.useItem('lera', 'medkit', 'sonya');
      expect(heroById(session.state, 'lera').slots[0]).toBe('medkit');
      expect(session.state.heroes.find((hero) => hero.id === 'sonya')?.hp).toBe(
        session.state.heroes.find((hero) => hero.id === 'sonya')?.maxHp,
      );
      expect(session.toastText).toBe(session.text('ui.full_hp'));
    } finally {
      session.destroy();
    }
  });

  it('returns from a journal document to the journal screen', async () => {
    const db = await content();
    const withNote: ContentDB = {
      ...db,
      notes: [
        {
          id: 'note_01',
          kind: 'note',
          titleKey: 'note.note_01.title',
          bodyKey: 'note.note_01.body',
          truth: 0,
        },
      ],
    };
    const { session, game } = await makeSession(withNote);
    try {
      session.newGame(5);
      void session.openScreen('journal');
      expect(session.mode).toBe('journal');
      expect(game.started).toContain('Journal');
      session.openJournalDoc('note_01');
      expect(session.mode).toBe('doc');
      expect(game.started).toContain('Document');
      session.completeDoc();
      await vi.waitFor(() => expect(session.mode).toBe('journal'));
      expect(game.started.filter((key) => key === 'Journal').length).toBeGreaterThanOrEqual(2);
    } finally {
      session.destroy();
    }
  });

  it('pauses battle with a reduced menu and resumes the Battle scene', async () => {
    const { session, game } = await makeSession();
    try {
      session.newGame(5);
      session.mode = 'battle';
      game.active.add('Battle');
      session.openBattlePause();
      expect(session.mode).toBe('pause');
      expect(game.started).toContain('Pause');
      expect(game.paused.has('Battle')).toBe(true);
      expect(session.isBattlePause()).toBe(true);

      session.openSettings('pause');
      expect(session.mode).toBe('settings');
      expect(session.isBattlePause()).toBe(true);
      session.closeSettings();
      expect(session.mode).toBe('pause');
      expect(session.isBattlePause()).toBe(true);

      session.closeScreen();
      expect(session.mode).toBe('battle');
      expect(game.paused.has('Battle')).toBe(false);
      expect(game.stopped).not.toContain('Battle');
      expect(session.isBattlePause()).toBe(false);
    } finally {
      session.destroy();
    }
  });

  it('cancels a longAction with Esc/X and stops the rest of the event branch', async () => {
    const db = withInteractEvent(await content(), {
      id: 'ev_long_probe',
      trigger: 'interact',
      then: [
        { longAction: { id: 'knock_wall', durationMs: 5000, interruptOnEncounter: false, labelKey: 'long_action.knock_wall' } },
        { setFlag: 'long_probe_done' },
      ],
    });
    const { session } = await makeSession(db);
    try {
      session.newGame(5);
      const pending = session.interact();
      await vi.waitFor(() => expect(session.mode).toBe('longAction'));
      expect(session.longAction?.spec.id).toBe('knock_wall');
      session.handleKey('Escape');
      await pending;
      expect(session.mode).toBe('explore');
      expect(session.longAction).toBeNull();
      expect(session.state.flags.long_probe_done).toBeUndefined();
    } finally {
      session.destroy();
    }
  });
});
