import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAP_H, MAP_W, TILE } from '../../src/core/constants';
import type { ContentDB } from '../../src/core/ContentLoader';
import type { RoomRuntime, MapObject } from '../../src/core/roomRuntime';
import {
  DEFAULT_TILESET_MARGIN,
  DEFAULT_TILESET_SPACING,
  TILESET_COLUMNS,
  TILESET_IMAGE_HEIGHT,
  TILESET_IMAGE_WIDTH,
  TILESET_TILE_COUNT,
} from '../../src/core/tilemapConfig';
import type { EventDef, GameState, RoomDef } from '../../src/core/schemas';
import { Session, type GameLike } from '../../src/core/Session';
import { createNewGame } from '../../src/systems/GameFactory';
import type { BattleResult } from '../../src/battle/types';
import type { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import type { StorageLike } from '../../src/ui/settings';
import { isHintSeen, resetHints } from '../../src/ui/tutorial';
import { content } from '../helpers';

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

function runtimeFor(id: string, objects: MapObject[]): RoomRuntime {
  const blocked = Array.from({ length: MAP_H }, (_, y) =>
    Array.from({ length: MAP_W }, (_, x) => x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1),
  );
  return {
    id,
    width: MAP_W,
    height: MAP_H,
    tileWidth: TILE,
    tileHeight: TILE,
    layers: ['ground', 'walls', 'objects'],
    tileset: 'mansion',
    tilesetTileWidth: TILE,
    tilesetTileHeight: TILE,
    tilesetMargin: DEFAULT_TILESET_MARGIN,
    tilesetSpacing: DEFAULT_TILESET_SPACING,
    tilesetImageWidth: TILESET_IMAGE_WIDTH,
    tilesetImageHeight: TILESET_IMAGE_HEIGHT,
    tilesetColumns: TILESET_COLUMNS,
    tilesetTileCount: TILESET_TILE_COUNT,
    blocked,
    objects,
  };
}

function addRoom(
  db: ContentDB,
  roomId: string,
  objectName: string | null,
  eventId: string | null,
  event?: EventDef,
): ContentDB {
  const interactable = objectName && eventId ? [{ object: objectName, event: eventId }] : [];
  const object: MapObject[] = objectName
    ? [{ name: objectName, type: 'door', x: 2, y: 1, trigger: 'interact', repeat: false }]
    : [];
  const roomExists = db.rooms.some((room) => room.id === roomId);
  const rooms: RoomDef[] = roomExists
    ? db.rooms.map((room) =>
        room.id === roomId ? { ...room, interactables: [...room.interactables, ...interactable] } : room,
      )
    : [
        ...db.rooms,
        { id: roomId, nameKey: `room.${roomId}`, map: `maps/${roomId}.tmj`, exits: [], interactables: interactable },
      ];
  const runtimeExists = db.runtime.some((entry) => entry.id === roomId);
  const runtime = runtimeExists
    ? db.runtime.map((entry) =>
        entry.id === roomId ? { ...entry, objects: [...entry.objects, ...object] } : entry,
      )
    : [...db.runtime, runtimeFor(roomId, object)];
  const events = event ? [...db.events.filter((entry) => entry.id !== event.id), event] : db.events;
  return { ...db, rooms, runtime, events };
}

function emptyEvent(id: string): EventDef {
  return { id, trigger: 'interact', then: [] };
}

function stateIn(
  db: ContentDB,
  roomId: string,
  options: {
    groupId?: string;
    x?: number;
    y?: number;
    dir?: 'n' | 's' | 'e' | 'w';
    flags?: Record<string, boolean>;
    storyBag?: string[];
    noCamera?: boolean;
  } = {},
): GameState {
  const base = createNewGame(db, 1);
  const groupId = options.groupId ?? 'group_a';
  return {
    ...base,
    activeGroupId: groupId,
    storyBag: options.storyBag ? [...options.storyBag] : [...base.storyBag],
    flags: { ...base.flags, ...(options.flags ?? {}) },
    heroes: base.heroes.map((hero) =>
      options.noCamera && hero.uniqueItem === 'flash_camera' ? { ...hero, uniqueItem: null } : hero,
    ),
    groups: base.groups.map((group) =>
      group.id === groupId
        ? {
            ...group,
            roomId,
            x: options.x ?? 1,
            y: options.y ?? 1,
            dir: options.dir ?? 'e',
          }
        : group,
    ),
  };
}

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
    applySettings: vi.fn(),
  } as unknown as AudioBus;
}

async function setup(
  contentCallback?: (db: ContentDB) => ContentDB,
): Promise<{ session: Session; db: ContentDB; storage: ReturnType<typeof memoryStorage> }> {
  const base = await content();
  const db = contentCallback ? contentCallback(base) : base;
  const storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
  const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), new InputAdapter());
  return { session, db, storage };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Session tutorial hint integration', () => {
  it('signals interact_far on an empty interaction in the porch and persists only after ack', async () => {
    const { session, db, storage } = await setup();
    try {
      session.assume(stateIn(db, 'z1_porch'));
      expect(session.peekHint()).toBeNull();
      await session.interact();
      expect(session.peekHint()?.id).toBe('ui_tut_interact_far');
      expect(isHintSeen('ui_tut_interact_far', storage)).toBe(false);
      session.ackHint('ui_tut_interact_far');
      expect(isHintSeen('ui_tut_interact_far', storage)).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('signals door_need_note when interacting with the corridor door without note_01', async () => {
    const { session, db, storage } = await setup((base) =>
      addRoom(base, 'z1_vestibule', 'door_corridor', 'ev_z1_corridor_door', emptyEvent('ev_z1_corridor_door')),
    );
    try {
      session.assume(stateIn(db, 'z1_vestibule', { flags: { intro_vestibule_seen: true } }));
      expect(session.peekHint()?.id).toBe('ui_tut_group_switch');
      session.ackHint('ui_tut_group_switch');
      await session.interact();
      expect(session.peekHint()?.id).toBe('ui_tut_door_tutorial');
      expect(session.peekHint()?.textKey).toBe('hint.ui_tut_door_tutorial');
      expect(isHintSeen('ui_tut_door_tutorial', storage)).toBe(false);
      session.ackHint('ui_tut_door_tutorial');
      expect(isHintSeen('ui_tut_door_tutorial', storage)).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('signals parlor_door_locked from a real interaction without key or lockpicks', async () => {
    const { session, db } = await setup((base) =>
      addRoom(base, 'z2_corridor', 'door_parlor', 'ev_z2_parlor_door', emptyEvent('ev_z2_parlor_door')),
    );
    try {
      // Group B has no lockpicks, so the parlor door is locked.
      session.assume(stateIn(db, 'z2_corridor', { groupId: 'group_b' }));
      await session.interact();
      expect(session.peekHint()?.id).toBe('ui_tut_parlor_door');
    } finally {
      session.destroy();
    }
  });

  it('signals beam_interact from the beam interaction', async () => {
    const { session, db } = await setup((base) =>
      addRoom(base, 'z2_corridor', 'beam', 'ev_z2_beam', emptyEvent('ev_z2_beam')),
    );
    try {
      session.assume(stateIn(db, 'z2_corridor', { groupId: 'group_b' }));
      await session.interact();
      expect(session.peekHint()?.id).toBe('ui_tut_beam');
    } finally {
      session.destroy();
    }
  });

  it('signals fresco_02_interact and adapts flash hints to camera availability', async () => {
    const { session, db } = await setup((base) =>
      addRoom(base, 'z3_parlor', 'fresco_02', 'ev_fresco_02', emptyEvent('ev_fresco_02')),
    );
    try {
      session.assume(stateIn(db, 'z3_parlor', { flags: { z3_parlor_seen: true } }));
      expect(session.peekHint()?.id).toBe('ui_tut_parlor_save');
      session.ackHint('ui_tut_parlor_save');
      await session.interact();
      expect(session.peekHint()?.id).toBe('ui_tut_fresco_flash_ok');
      session.ackHint('ui_tut_fresco_flash_ok');

      session.assume(stateIn(db, 'z3_parlor', { flags: { z3_parlor_seen: true }, noCamera: true }));
      const initial = session.peekHint();
      if (initial) session.ackHint(initial.id);
      await session.interact();
      expect(session.peekHint()?.id).toBe('ui_tut_fresco_flash');
    } finally {
      session.destroy();
    }
  });

  it('signals cooldown_step on the first step in the cloakroom after the tutorial battle', async () => {
    const { session, db } = await setup((base) => addRoom(base, 'z1_cloakroom', null, null));
    try {
      session.assume(
        stateIn(db, 'z1_cloakroom', {
          x: 2,
          y: 2,
          flags: { tutorial_shadow_done: true },
        }),
      );
      expect(session.peekHint()).toBeNull();
      await session.tryMove('e');
      expect(session.peekHint()?.id).toBe('ui_tut_cooldown');
    } finally {
      session.destroy();
    }
  });

  it('shows qte/doc/journal/longAction/ending hints before marking them seen', async () => {
    const { session, storage } = await setup();
    try {
      const privateQte = (
        session as unknown as {
          qte: (spec: { id: string; keys: string[]; windowMs: number }) => Promise<boolean>;
        }
      ).qte;
      const qtePromise = privateQte.call(session, { id: 'qte_plaster', keys: ['Space', 'Enter'], windowMs: 1500 });
      expect(session.peekHint()?.id).toBe('ui_tut_qte');
      expect(isHintSeen('ui_tut_qte', storage)).toBe(false);
      session.ackHint('ui_tut_qte');
      expect(isHintSeen('ui_tut_qte', storage)).toBe(true);
      session.completeQte(true);
      await expect(qtePromise).resolves.toBe(true);

      const docPromise = session.openNote('note_01');
      expect(session.peekHint()?.id).toBe('ui_tut_doc_read');
      expect(isHintSeen('ui_tut_doc_read', storage)).toBe(false);
      session.ackHint('ui_tut_doc_read');
      expect(isHintSeen('ui_tut_doc_read', storage)).toBe(true);
      session.completeDoc();
      await docPromise;

      const journalPromise = session.openScreen('journal');
      expect(session.peekHint()?.id).toBe('ui_tut_journal_empty');
      expect(isHintSeen('ui_tut_journal_empty', storage)).toBe(false);
      session.ackHint('ui_tut_journal_empty');
      session.closeScreen();
      await journalPromise;
      expect(isHintSeen('ui_tut_journal_empty', storage)).toBe(true);

      const privateLong = (
        session as unknown as {
          runLongAction: (spec: { id: string; durationMs: number; interruptOnEncounter?: boolean }) => Promise<string>;
        }
      ).runLongAction;
      const longPromise = privateLong.call(session, { id: 'test_action', durationMs: 5 });
      expect(session.peekHint()?.id).toBe('ui_tut_longaction');
      expect(isHintSeen('ui_tut_longaction', storage)).toBe(false);
      session.ackHint('ui_tut_longaction');
      await expect(longPromise).resolves.toBe('done');
      expect(isHintSeen('ui_tut_longaction', storage)).toBe(true);

      session.loadTest('ending_0');
      expect(session.mode).toBe('ending');
      expect(session.peekHint()?.id).toBe('ui_tut_ending_save');
      expect(isHintSeen('ui_tut_ending_save', storage)).toBe(false);
      session.ackHint('ui_tut_ending_save');
      expect(isHintSeen('ui_tut_ending_save', storage)).toBe(true);
    } finally {
      session.destroy();
    }
  });

  it('throttles repeatable hints to once per 20 seconds', async () => {
    const { session, db } = await setup();
    try {
      session.assume(stateIn(db, 'z1_porch', { flags: { intro_vestibule_seen: true } }));
      const first = session.peekHint();
      expect(first?.id).toBe('ui_tut_group_switch');
      session.ackHint(first!.id);

      const groupsPromise = session.openScreen('groups');
      expect(session.peekHint()?.id).toBe('ui_tut_exchange');
      session.ackHint('ui_tut_exchange');
      expect(isHintSeen('ui_tut_exchange')).toBe(false);

      let now = Date.now();
      const spy = vi.spyOn(Date, 'now').mockImplementation(() => now);
      now += 5_000;
      session.signalHint('noop');
      expect(session.peekHint()).toBeNull();
      now += 16_000;
      session.signalHint('noop');
      expect(session.peekHint()?.id).toBe('ui_tut_exchange');

      session.closeScreen();
      await groupsPromise;
      spy.mockRestore();
    } finally {
      session.destroy();
    }
  });

  it('does not mark battle hints seen after an unrelated battle without ackHint', async () => {
    const { session, storage } = await setup();
    try {
      const privatePlay = (
        session as unknown as {
          playBattle: (state: GameState, encounterId: string) => Promise<{ outcome: string; state: GameState }>;
        }
      ).playBattle.bind(session);
      const promise = privatePlay(session.state, 'enc_porch_shadow');
      expect(session.mode).toBe('battle');
      expect(session.peekHint()?.id).toBe('ui_tut_battle_basic');
      const result: BattleResult = {
        outcome: 'victory',
        encounterId: 'enc_porch_shadow',
        noFlee: false,
        heroes: [],
        log: [],
        rngState: session.state.rngState,
        consumedFromBag: [],
      };
      session.resolveBattle(result);
      await promise;
      expect(session.mode).toBe('explore');
      for (const id of [
        'ui_tut_battle_basic',
        'ui_tut_battle_after_first',
        'ui_tut_flee',
        'ui_tut_boss_intro',
        'ui_tut_boss_no_kit',
        'ui_tut_boss_seams',
      ]) {
        expect(isHintSeen(id, storage), id).toBe(false);
      }
    } finally {
      session.destroy();
    }
  });

  it('resetHints clears ui_tut_* but keeps settings and saves', async () => {
    const { session, db, storage } = await setup();
    try {
      storage.setItem('game.save.v2.slot1', 'save');
      storage.setItem('freska.settings.v1', 'settings');
      session.assume(stateIn(db, 'z1_porch'));
      await session.interact();
      session.ackHint('ui_tut_interact_far');
      expect(isHintSeen('ui_tut_interact_far', storage)).toBe(true);
      session.resetHints();
      expect(isHintSeen('ui_tut_interact_far', storage)).toBe(false);
      expect(storage.getItem('game.save.v2.slot1')).toBe('save');
      expect(storage.getItem('freska.settings.v1')).toBe('settings');
      resetHints(storage);
    } finally {
      session.destroy();
    }
  });
});
