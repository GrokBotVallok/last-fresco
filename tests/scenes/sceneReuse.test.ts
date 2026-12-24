import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineConfig, EngineEnemy, EngineHero } from '../../src/battle/types';
import { Session, type GameLike } from '../../src/core/Session';
import { BattleScene } from '../../src/scenes/BattleScene';
import { BootScene } from '../../src/scenes/BootScene';
import { DocumentScene } from '../../src/scenes/DocumentScene';
import { EndingScene } from '../../src/scenes/EndingScene';
import { ExploreScene } from '../../src/scenes/ExploreScene';
import { GroupScene } from '../../src/scenes/GroupScene';
import { InventoryScene } from '../../src/scenes/InventoryScene';
import { JournalScene } from '../../src/scenes/JournalScene';
import { MapScene } from '../../src/scenes/MapScene';
import { PauseScene } from '../../src/scenes/PauseScene';
import { PrototypeEndScene } from '../../src/scenes/PrototypeEndScene';
import { QTEScene } from '../../src/scenes/QTEScene';
import { SaveScene } from '../../src/scenes/SaveScene';
import { SettingsScene } from '../../src/scenes/SettingsScene';
import { TitleScene } from '../../src/scenes/TitleScene';
import { UIScene } from '../../src/scenes/UIScene';
import { WarningScene } from '../../src/scenes/WarningScene';
import type Phaser from 'phaser';
import { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { GOLD } from '../../src/ui/theme';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

interface RecordedText {
  x: number;
  y: number;
  text: string;
  color: string;
  destroyed: boolean;
  height: number;
  width: number;
  setOrigin: () => RecordedText;
  setDepth: () => RecordedText;
  setAlpha: () => RecordedText;
  setY: (y: number) => RecordedText;
  setText: (value: string) => RecordedText;
  destroy: () => void;
}

interface Chainable {
  setOrigin: () => Chainable;
  setInteractive: () => Chainable;
  setAlpha: () => Chainable;
  setDepth: () => Chainable;
  setDisplaySize: () => Chainable;
  on: () => Chainable;
  destroy: () => void;
  fillStyle: () => void;
  fillRect: () => void;
  lineStyle: () => void;
  strokeRect: () => void;
  lineBetween: () => void;
  fillCircle: () => void;
  strokeCircle: () => void;
  clear: () => void;
}

function chain(): Chainable {
  const node: Chainable = {
    setOrigin: () => node,
    setInteractive: () => node,
    setAlpha: () => node,
    setDepth: () => node,
    setDisplaySize: () => node,
    on: () => node,
    destroy: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
    lineStyle: () => undefined,
    strokeRect: () => undefined,
    lineBetween: () => undefined,
    fillCircle: () => undefined,
    strokeCircle: () => undefined,
    clear: () => undefined,
  };
  return node;
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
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

interface SceneHost {
  texts: RecordedText[];
  delayed: Array<() => void>;
  builtMaps: string[];
  loadErrors: Array<(file: { key?: string; url?: string }) => void>;
  game: GameLike;
  resumeCount: () => number;
  start: () => void;
  stop: () => void;
  active: () => boolean;
}

function attach(
  scene: Phaser.Scene & { create: () => void },
  session: Session | null,
  db: Awaited<ReturnType<typeof content>>,
  input: InputAdapter,
  audio: AudioBus,
): SceneHost {
  const texts: RecordedText[] = [];
  const delayed: Array<() => void> = [];
  const builtMaps: string[] = [];
  const loadErrors: Array<(file: { key?: string; url?: string }) => void> = [];
  const listeners = new Map<string, Set<() => void>>();
  const shutdowns: Array<() => void> = [];
  let active = false;
  const registry = new Map<string, unknown>([
    ['session', session],
    ['content', db],
    ['i18n', db.i18n],
    ['input', input],
    ['audio', audio],
  ]);
  const listen = (event: string, fn: () => void) => {
    const set = listeners.get(event) ?? new Set();
    set.add(fn);
    listeners.set(event, set);
  };
  const host = scene as unknown as {
    cameras: { main: {
      setBackgroundColor: (color: string) => void;
      fadeIn: () => void;
      shake?: () => void;
      transparent: boolean;
      setBounds: (x: number, y: number, width: number, height: number) => void;
      setDeadzone: (width?: number, height?: number) => void;
      startFollow: (target: object, roundPixels?: boolean, lerpX?: number, lerpY?: number) => void;
      centerOn: (x: number, y: number) => void;
      setZoom: (zoom: number) => void;
      setFollowOffset: (x: number, y: number) => void;
    } };
    registry: { get: (key: string) => unknown; set: (key: string, value: unknown) => void };
    events: {
      on: (event: string, fn: () => void) => void;
      off: (event: string, fn: () => void) => void;
      once: (event: string, fn: () => void) => void;
    };
    textures: { exists: (key: string) => boolean; getTextureKeys: () => string[]; get: (key: string) => { setFilter: () => void } };
    time: { delayedCall: (delay: number, cb: () => void) => void };
    cache: { tilemap: { exists: (key: string) => boolean } };
    make: {
      tilemap: (opts: { key: string }) => {
        setBaseTileSize: () => void;
        addTilesetImage: () => unknown;
        createLayer: () => { setAlpha: () => void };
        destroy: () => void;
      };
    };
    load: {
      setBaseURL: () => void;
      image: () => void;
      tilemapTiledJSON: () => void;
      spritesheet: () => void;
      on: (event: string, fn: (file: { key?: string; url?: string }) => void) => void;
      off: (event: string, fn: (file: { key?: string; url?: string }) => void) => void;
    };
    add: {
      text: (x: number, y: number, value: string, style?: { color?: string }) => RecordedText;
      graphics: () => Chainable;
      image: () => Chainable;
      zone: () => Chainable;
      rectangle: () => Chainable;
    };
    scene: { isActive: () => boolean; stop: () => void; start: () => void; launch: () => void; bringToTop: () => void };
    game: GameLike;
  };
  host.cameras = {
    main: {
      setBackgroundColor: () => undefined,
      fadeIn: () => undefined,
      shake: () => undefined,
      transparent: false,
      setBounds: () => undefined,
      setDeadzone: () => undefined,
      startFollow: () => undefined,
      centerOn: () => undefined,
      setZoom: () => undefined,
      setFollowOffset: () => undefined,
    },
  };
  host.registry = {
    get: (key) => registry.get(key),
    set: (key, value) => {
      registry.set(key, value);
    },
  };
  host.events = {
    on: (event, fn) => listen(event, fn),
    off: (event, fn) => listeners.get(event)?.delete(fn),
    once: (event, fn) => {
      const wrapped = () => {
        listeners.get(event)?.delete(wrapped);
        fn();
      };
      listen(event, wrapped);
      if (event === 'shutdown') shutdowns.push(wrapped);
    },
  };
  host.textures = {
    exists: () => false,
    getTextureKeys: () => [],
    get: () => ({ setFilter: () => undefined }),
  };
  host.time = {
    delayedCall: (_delay, cb) => {
      delayed.push(cb);
    },
  };
  host.cache = { tilemap: { exists: () => false } };
  host.make = {
    tilemap: ({ key }) => {
      builtMaps.push(key);
      return {
        setBaseTileSize: () => undefined,
        addTilesetImage: () => ({}),
        createLayer: () => ({ setAlpha: () => undefined }),
        destroy: () => undefined,
      };
    },
  };
  host.load = {
    setBaseURL: () => undefined,
    image: () => undefined,
    tilemapTiledJSON: () => undefined,
    spritesheet: () => undefined,
    on: (event, fn) => {
      if (event === 'loaderror') loadErrors.push(fn);
    },
    off: (event, fn) => {
      if (event !== 'loaderror') return;
      const index = loadErrors.indexOf(fn);
      if (index >= 0) loadErrors.splice(index, 1);
    },
  };
  host.add = {
    text: (x, y, value, style) => {
      const node: RecordedText = {
        x,
        y,
        text: value,
        color: style?.color ?? '',
        destroyed: false,
        height: 12,
        width: Math.max(8, value.length * 4),
        setOrigin() {
          return node;
        },
        setDepth() {
          return node;
        },
        setAlpha() {
          return node;
        },
        setY(next) {
          node.y = next;
          return node;
        },
        setText(next) {
          node.text = next;
          return node;
        },
        destroy() {
          node.destroyed = true;
        },
      };
      texts.push(node);
      return node;
    },
    graphics: () => chain(),
    image: () => chain(),
    zone: () => chain(),
    rectangle: () => chain(),
  };
  host.scene = {
    isActive: () => active,
    stop: () => {
      active = false;
    },
    start: () => undefined,
    launch: () => undefined,
    bringToTop: () => undefined,
  };
  host.game = fakeGame();
  return {
    texts,
    delayed,
    builtMaps,
    loadErrors,
    game: host.game,
    resumeCount: () => listeners.get('resume')?.size ?? 0,
    start() {
      active = true;
      scene.create();
    },
    stop() {
      active = false;
      for (const fn of shutdowns.splice(0)) fn();
    },
    active: () => active,
  };
}

function goldLines(texts: RecordedText[]): string[] {
  return texts.filter((entry) => !entry.destroyed && entry.color === GOLD).map((entry) => `${entry.y}:${entry.text}`);
}

function hasGold(texts: RecordedText[], value: string): boolean {
  return texts.some((entry) => !entry.destroyed && entry.color === GOLD && entry.text === value);
}

function liveLines(texts: RecordedText[]): string[] {
  return texts.filter((entry) => !entry.destroyed).map((entry) => entry.text);
}

function hero(): EngineHero {
  return {
    id: 'gleb',
    nameKey: 'hero.gleb.name',
    hp: 20,
    maxHp: 20,
    atk: 6,
    def: 2,
    spd: 5,
    prayer: 1,
    items: [],
  };
}

function enemy(id: string, boss = false, hp = 18): EngineEnemy {
  return {
    id,
    defId: id,
    nameKey: `monster.${id}.name`,
    hp,
    maxHp: hp,
    atk: 4,
    def: 1,
    spd: 3,
    boss,
  };
}

function battleConfig(enemies: EngineEnemy[]): EngineConfig {
  return { rngState: 1, flags: {}, heroes: [hero()], enemies };
}

describe('scene re-entry', () => {
  const storage = memoryStorage();

  beforeEach(() => {
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', memoryStorage());
    storage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('moves the BattleScene command cursor on the second battle and drops the previous target', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new BattleScene();
    const host = attach(scene, session, db, input, new AudioBus());
    session.mode = 'battle';
    const view = scene as unknown as { phase: string; cmd: number; targetMode: string; targetItemId: string };
    try {
      session.battleConfig = battleConfig([enemy('a'), enemy('b')]);
      host.start();
      expect(hasGold(host.texts, session.text('ui.attack'))).toBe(true);
      session.handleKey('ArrowDown');
      session.handleKey('ArrowDown');
      session.handleKey('Enter');
      expect(view.phase).toBe('target');
      expect(view.targetMode).toBe('pray');
      host.stop();

      session.battleConfig = battleConfig([enemy('a')]);
      host.start();
      expect(view.phase).toBe('command');
      expect(view.cmd).toBe(0);
      expect(view.targetMode).toBe('attack');
      expect(view.targetItemId).toBe('');
      expect(hasGold(host.texts, session.text('ui.attack'))).toBe(true);
      session.handleKey('ArrowDown');
      expect(hasGold(host.texts, session.text('ui.item'))).toBe(true);
      expect(hasGold(host.texts, session.text('ui.attack'))).toBe(false);
      expect(() => session.handleKey('Escape')).not.toThrow();
      expect(hasGold(host.texts, session.text('ui.item'))).toBe(true);
      expect(hasGold(host.texts, session.text('ui.attack'))).toBe(false);
    } finally {
      session.destroy();
    }
  });

  it('finishes a zero-HP battle with Enter and KeyE on consecutive entries', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new BattleScene();
    const host = attach(scene, session, db, input, new AudioBus());
    session.mode = 'battle';
    let finished = 0;
    const resolveBattle = session.resolveBattle.bind(session);
    session.resolveBattle = (result) => {
      finished += 1;
      expect(result.outcome).toBe('victory');
      resolveBattle(result);
    };
    try {
      const deadBoss = { ...enemy('a', true), hp: 0 };
      session.battleConfig = battleConfig([deadBoss]);
      host.start();
      expect(hasGold(host.texts, session.text('ui.attack'))).toBe(false);
      session.handleKey('Enter');
      expect(finished).toBe(1);
      host.stop();

      session.battleConfig = battleConfig([deadBoss]);
      host.start();
      session.handleKey('KeyE');
      expect(finished).toBe(2);
      host.stop();
    } finally {
      session.destroy();
    }
  });

  it('does not let an autoplay timer from the first battle act on the second', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new BattleScene();
    const host = attach(scene, session, db, input, new AudioBus());
    const callbacks: Array<() => void> = [];
    const previousWindow = globalThis.window;
    vi.stubGlobal('window', {
      setTimeout: (fn: () => void) => {
        callbacks.push(fn);
        return 0;
      },
      clearTimeout: () => undefined,
    });
    session.mode = 'battle';
    session.autoplay = true;
    session.battleConfig = battleConfig([enemy('a', false, 30)]);
    try {
      host.start();
      const auto = callbacks.shift();
      expect(auto).toBeTypeOf('function');
      auto?.();
      const ack = callbacks.shift();
      expect(ack).toBeTypeOf('function');
      host.stop();
      session.autoplay = false;
      session.battleConfig = battleConfig([enemy('a')]);
      callbacks.splice(0);
      host.start();
      expect(() => ack?.()).not.toThrow();
      expect(hasGold(host.texts, session.text('ui.attack'))).toBe(true);
    } finally {
      session.destroy();
      vi.stubGlobal('window', previousWindow);
    }
  });

  it('rebuilds ExploreScene for the same room and does not stack resume listeners', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new ExploreScene();
    const host = attach(scene, session, db, input, new AudioBus());
    (scene as unknown as { cache: { tilemap: { exists: () => boolean } } }).cache.tilemap.exists = () => true;
    try {
      host.start();
      expect(host.builtMaps).toEqual(['z1_porch']);
      expect(host.resumeCount()).toBe(1);
      host.stop();
      expect(host.resumeCount()).toBe(0);
      host.start();
      expect(host.builtMaps).toEqual(['z1_porch', 'z1_porch']);
      expect(host.resumeCount()).toBe(1);
      host.stop();
      expect(host.resumeCount()).toBe(0);
    } finally {
      session.destroy();
    }
  });

  it('forgets BootScene load errors from the previous preload', async () => {
    const db = await content();
    const input = new InputAdapter();
    const audio = new AudioBus();
    const scene = new BootScene();
    const host = attach(scene, null, db, input, audio);
    const previousFetch = globalThis.fetch;
    vi.stubGlobal('fetch', () => Promise.reject(new Error('network')));
    try {
      scene.preload();
      expect(host.loadErrors).toHaveLength(1);
      host.loadErrors[0]?.({ key: 'mansion', url: 'tilesets/mansion.webp' });
      await scene.create();
      expect(liveLines(host.texts).join('\n')).toContain('mansion');
      scene.preload();
      expect(host.loadErrors).toHaveLength(1);
      const before = host.texts.length;
      await scene.create();
      const added = host.texts.slice(before).map((entry) => entry.text).join('\n');
      expect(added).not.toContain('mansion');
      expect(added.length).toBeGreaterThan(0);
    } finally {
      vi.stubGlobal('fetch', previousFetch);
    }
  });

  it('resets UIScene warning, dialog and long-action timers on the second entry', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new UIScene();
    const host = attach(scene, session, db, input, new AudioBus());
    const view = scene as unknown as {
      lowHpVisible: boolean;
      dialogDoneLine: unknown;
      lastDialogDraw: number;
      lastLongDraw: number;
    };
    const heroState = session.state.heroes.find((entry) => entry.id === 'gleb');
    if (!heroState) throw new Error('gleb');
    heroState.hp = 1;
    heroState.maxHp = 40;
    vi.spyOn(Date, 'now').mockReturnValue(1200);
    try {
      session.mode = 'explore';
      host.start();
      scene.update(0, 16);
      expect(view.lowHpVisible).toBe(false);
      expect(liveLines(host.texts)).not.toContain('!');
      host.stop();

      vi.spyOn(Date, 'now').mockReturnValue(0);
      host.start();
      expect(view.lowHpVisible).toBe(true);
      expect(liveLines(host.texts)).toContain('!');
      host.stop();

      session.mode = 'dialog';
      session.line = { speaker: 'gleb', text: 'x'.repeat(400) };
      session.lineStartedAt = 10_000;
      vi.spyOn(Date, 'now').mockReturnValue(10_050);
      host.start();
      scene.update(0, 16);
      expect(view.dialogDoneLine).toBeNull();
      expect(view.lastDialogDraw).toBe(10_050);
      host.stop();
      host.start();
      expect(view.dialogDoneLine).toBeNull();
      expect(view.lastDialogDraw).toBe(0);
      session.lineStartedAt = 0;
      vi.spyOn(Date, 'now').mockReturnValue(20_000);
      scene.update(0, 16);
      expect(view.dialogDoneLine).toBe(session.line);
      host.stop();
      host.start();
      expect(view.dialogDoneLine).toBeNull();

      session.mode = 'longAction';
      scene.update(0, 16);
      expect(view.lastLongDraw).toBe(20_000);
      host.stop();
      host.start();
      expect(view.lastLongDraw).toBe(0);
      expect(view.lowHpVisible).toBe(true);
    } finally {
      session.destroy();
      vi.restoreAllMocks();
    }
  });

  it('does not complete the next QTE from the previous timer', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new QTEScene();
    const host = attach(scene, session, db, input, new AudioBus());
    const completed: boolean[] = [];
    session.completeQte = (ok: boolean) => {
      completed.push(ok);
    };
    session.mode = 'qte';
    session.qteSpec = { id: 'qte_plaster', keys: ['Space', 'Enter'], windowMs: 1500 };
    try {
      host.start();
      session.handleKey('Space');
      expect(liveLines(host.texts)).toContain(session.text('qte.success'));
      const stale = host.delayed.at(-1);
      expect(stale).toBeTypeOf('function');
      host.stop();
      completed.splice(0);
      host.start();
      stale?.();
      expect(completed).toEqual([]);
      session.handleKey('KeyX');
      expect(liveLines(host.texts)).toContain(session.text('qte.failure'));
    } finally {
      session.destroy();
    }
  });

  it('rejects E in QTE while accepting Enter/Space', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new QTEScene();
    const host = attach(scene, session, db, input, new AudioBus());
    const completed: boolean[] = [];
    session.completeQte = (ok: boolean) => {
      completed.push(ok);
    };
    session.mode = 'qte';
    session.qteSpec = { id: 'qte_plaster', keys: ['Space', 'Enter'], windowMs: 1500 };
    try {
      host.start();
      session.handleKey('KeyE');
      expect(liveLines(host.texts)).toContain(session.text('qte.failure'));
      host.delayed.at(-1)?.();
      expect(completed).toEqual([false]);
    } finally {
      session.destroy();
    }
  });

  it('confirms the pause menu with KeyE like Enter', async () => {
    const db = await content();
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new PauseScene();
    const host = attach(scene, session, db, input, new AudioBus());
    try {
      session.mode = 'pause';
      host.start();
      session.handleKey('KeyE');
      expect(session.mode).toBe('explore');
    } finally {
      session.destroy();
    }
  });

  it.each([
    ['Ending', EndingScene],
    ['PrototypeEnd', PrototypeEndScene],
  ] as const)('%s returns to Title with KeyE when the session is gone', async (_name, SceneClass) => {
    const db = await content();
    const input = new InputAdapter();
    const scene = new SceneClass();
    const host = attach(scene, null, db, input, new AudioBus());
    const start = vi.spyOn(host.game.scene, 'start');
    try {
      host.start();
      input.tap('KeyE');
      (scene as { update: () => void }).update();
      expect(start).toHaveBeenCalledWith('Title');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('shows E in all four explore HUD action hint branches', async () => {
    const base = await content();
    const db = {
      ...base,
      rooms: base.rooms.map((room) =>
        room.id === 'z1_porch'
          ? {
              ...room,
              exits: [
                { object: 'locked_door', to: 'z1_vestibule', spawn: 'from_vestibule', requires: { flag: 'secret' } },
              ],
              interactables: [{ object: 'probe_door', event: 'ev_intro_porch' }],
            }
          : room,
      ),
      runtime: base.runtime.map((entry) =>
        entry.id === 'z1_porch'
          ? {
              ...entry,
              objects: [
                ...entry.objects,
                { name: 'locked_door', type: 'exit', x: 1, y: 0, trigger: 'interact' as const, repeat: false },
                { name: 'probe_door', type: 'interact', x: 0, y: 1, trigger: 'interact' as const, repeat: false },
              ],
            }
          : entry,
      ),
    };
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new UIScene();
    const host = attach(scene, session, db, input, new AudioBus());
    const prefix = 'E/Enter/Z — ';
    const restart = () => {
      host.stop();
      host.start();
    };
    try {
      session.mode = 'explore';
      host.start();
      // Fallback: nothing in front of the group.
      session.face('e');
      restart();
      expect(liveLines(host.texts)).toContain(`${prefix}${session.text('ui.interact')}`);
      // Interactable: probe_door in front.
      session.face('w');
      restart();
      expect(liveLines(host.texts)).toContain(`${prefix}${session.text('ui.interact')}`);
      // Locked exit: locked_door in front, flag missing.
      session.face('n');
      restart();
      expect(liveLines(host.texts)).toContain(`${prefix}${session.text('door.locked')}`);
      // Floor item on the current tile.
      session.assume({
        ...session.state,
        floorItems: { z1_porch: [{ itemId: 'thermal_lamp', x: 1, y: 1 }] },
      });
      restart();
      expect(liveLines(host.texts)).toContain(`${prefix}${session.itemName('thermal_lamp')}`);
    } finally {
      session.destroy();
    }
  });

  it('opens a document at the top again after scrolling', async () => {
    const db = await content();
    const previousNotes = db.notes;
    const previousI18n = db.i18n;
    const words = Array.from({ length: 40 }, (_item, index) => `word${String(index).padStart(2, '0')}`).join(' ');
    db.notes = [
      ...previousNotes,
      { id: 'note_long', kind: 'note', titleKey: 'docs.long.title', bodyKey: 'docs.long.body' },
    ];
    db.i18n = { ...previousI18n, docs: { long: { title: 'Long', body: words } } };
    const input = new InputAdapter();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), input);
    const scene = new DocumentScene();
    const host = attach(scene, session, db, input, new AudioBus());
    session.mode = 'doc';
    session.doc = { kind: 'note', id: 'note_long', revealed: false, firstRead: true };
    try {
      host.start();
      const fresh = liveLines(host.texts);
      expect(fresh.some((line) => line.startsWith('word00'))).toBe(true);
      session.handleKey('ArrowDown');
      const moved = liveLines(host.texts);
      expect(moved).not.toEqual(fresh);
      expect(moved.some((line) => line.startsWith('word00'))).toBe(false);
      host.stop();
      host.start();
      expect(liveLines(host.texts)).toEqual(fresh);
      session.handleKey('ArrowDown');
      expect(liveLines(host.texts)).toEqual(moved);
    } finally {
      db.notes = previousNotes;
      db.i18n = previousI18n;
      session.destroy();
    }
  });

  it.each([
    ['Warning', WarningScene, 'title', 'update', 'ArrowDown', true],
    ['Title', TitleScene, 'title', 'update', 'ArrowDown', true],
    ['Journal', JournalScene, 'journal', 'session', 'ArrowRight', true],
    ['Group', GroupScene, 'groups', 'session', 'ArrowDown', true],
    ['Inventory', InventoryScene, 'inventory', 'session', 'ArrowDown', true],
    ['Save', SaveScene, 'save', 'session', 'ArrowDown', true],
    ['Pause', PauseScene, 'pause', 'session', 'ArrowDown', true],
    ['Settings', SettingsScene, 'settings', 'session', 'ArrowDown', true],
    ['Map', MapScene, 'map', 'session', 'ArrowDown', false],
    ['PrototypeEnd', PrototypeEndScene, 'prototypeEnd', 'update', 'ArrowDown', true],
    ['Ending', EndingScene, 'ending', 'update', 'ArrowDown', true],
  ] as const)('%s behaves the same on the second entry', async (_name, SceneClass, mode, via, code, expectMove) => {
    const db = await content();
    const input = new InputAdapter();
    const audio = new AudioBus();
    const session = new Session(fakeGame(), db, db.i18n, audio, input);
    const scene = new SceneClass();
    const host = attach(scene, session, db, input, audio);
    session.mode = mode === 'title' ? 'explore' : mode;
    const press = () => {
      if (via === 'update') {
        input.tap(code);
        (scene as { update: () => void }).update();
        return;
      }
      session.handleKey(code);
    };
    try {
      host.start();
      const fresh = goldLines(host.texts);
      expect(fresh.length).toBeGreaterThan(0);
      press();
      const moved = goldLines(host.texts);
      if (expectMove) expect(moved).not.toEqual(fresh);
      host.stop();
      host.start();
      expect(goldLines(host.texts)).toEqual(fresh);
      press();
      expect(goldLines(host.texts)).toEqual(moved);
    } finally {
      session.destroy();
    }
  });
});
