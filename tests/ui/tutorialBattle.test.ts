import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EngineConfig, EngineEnemy, EngineHero } from '../../src/battle/types';
import { Session, type GameLike } from '../../src/core/Session';
import { BattleScene } from '../../src/scenes/BattleScene';
import type { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import type { StorageLike } from '../../src/ui/settings';
import { isHintSeen } from '../../src/ui/tutorial';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

function memoryStorage(seed: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

interface Chainable {
  setOrigin: () => Chainable;
  setInteractive: () => Chainable;
  setAlpha: () => Chainable;
  setDepth: () => Chainable;
  setDisplaySize: () => Chainable;
  setAngle: () => Chainable;
  on: () => Chainable;
  destroy: () => void;
  fillStyle: () => void;
  fillRect: () => void;
  lineStyle: () => void;
  strokeRect: () => void;
  lineBetween: () => void;
}

function chain(): Chainable {
  const node: Chainable = {
    setOrigin: () => node,
    setInteractive: () => node,
    setAlpha: () => node,
    setDepth: () => node,
    setDisplaySize: () => node,
    setAngle: () => node,
    on: () => node,
    destroy: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
    lineStyle: () => undefined,
    strokeRect: () => undefined,
    lineBetween: () => undefined,
  };
  return node;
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
    unlock: () => undefined,
    loopPlay: () => undefined,
    play: () => undefined,
    stop: () => undefined,
  } as unknown as AudioBus;
}

function hero(overrides: Partial<EngineHero> = {}): EngineHero {
  return {
    id: 'gleb',
    nameKey: 'hero.gleb.name',
    hp: 44,
    maxHp: 44,
    atk: 1,
    def: 20,
    spd: 9,
    prayer: 1,
    items: [],
    ...overrides,
  };
}

function enemy(overrides: Partial<EngineEnemy> = {}): EngineEnemy {
  return {
    id: 'wet_shadow',
    defId: 'wet_shadow',
    nameKey: 'monster.wet_shadow.name',
    hp: 200,
    maxHp: 200,
    atk: 1,
    def: 0,
    spd: 1,
    ...overrides,
  };
}

function tutorialConfig(): EngineConfig {
  return {
    rngState: 1,
    flags: {},
    encounterId: 'enc_tutorial_shadow',
    tutorial: true,
    heroes: [hero()],
    enemies: [enemy()],
  };
}

function bossConfig(items: EngineHero['items'] = []): EngineConfig {
  return {
    rngState: 1,
    flags: {},
    encounterId: 'enc_butler',
    noFlee: true,
    heroes: [hero({ atk: 5, items })],
    enemies: [
      enemy({
        id: 'boss_butler',
        defId: 'boss_butler',
        nameKey: 'monster.boss_butler.name',
        hp: 500,
        maxHp: 500,
        def: 4,
        spd: 1,
        boss: true,
        pattern: 'butler',
        kitWeak: true,
        noFlee: true,
        prayImmune: true,
      }),
    ],
  };
}

interface RecordedText {
  x: number;
  y: number;
  text: string;
  color: string;
  destroyed: boolean;
  destroy: () => void;
  setOrigin: () => RecordedText;
}

function attach(scene: BattleScene, session: Session, texts: RecordedText[]) {
  let active = false;
  const shutdowns: Array<() => void> = [];
  const timers: Array<() => void> = [];
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: (color: string) => void; shake: () => void } };
    registry: { get: (key: string) => unknown };
    events: { once: (event: string, fn: () => void) => void };
    textures: { exists: (key: string) => boolean };
    time: { delayedCall: (delay: number, cb: () => void) => void };
    add: {
      text: (x: number, y: number, value: string, style?: { color?: string }) => RecordedText;
      graphics: () => Chainable;
      image: () => Chainable;
      rectangle: () => Chainable;
      zone: (x: number, y: number, w: number, h: number) => Chainable;
    };
    scene: { isActive: () => boolean; stop: () => void };
  };
  const services: Record<string, unknown> = {
    session,
    i18n: session.i18n,
    content: session.content,
    audio: {
      play: () => undefined,
      loopPlay: () => undefined,
      unlock: () => undefined,
      stop: () => undefined,
    },
    input: new InputAdapter(),
  };
  host.cameras = { main: { setBackgroundColor: () => undefined, shake: () => undefined } };
  host.registry = { get: (key) => services[key] };
  host.events = {
    once: (event, fn) => {
      if (event === 'shutdown') shutdowns.push(fn);
    },
  };
  host.textures = { exists: () => false };
  host.time = {
    delayedCall: (_delay, cb) => {
      timers.push(cb);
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
        destroy() {
          node.destroyed = true;
        },
        setOrigin() {
          return node;
        },
      };
      texts.push(node);
      return node;
    },
    graphics: () => chain(),
    image: () => chain(),
    rectangle: () => chain(),
    zone: () => chain(),
  };
  host.scene = {
    isActive: () => active,
    stop: () => {
      active = false;
    },
  };
  return {
    start(config: EngineConfig) {
      session.battleConfig = config;
      active = true;
      scene.create();
    },
    flush() {
      let guard = 0;
      while (timers.length > 0 && guard < 200) {
        guard += 1;
        const next = timers.shift();
        next?.();
      }
    },
    stop() {
      active = false;
      for (const fn of shutdowns.splice(0)) fn();
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BattleScene tutorial hint triggers', () => {
  it('shows battle_basic, battle_after_first and flee hints via ack', async () => {
    const db = await content();
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), new InputAdapter());
    const scene = new BattleScene();
    const texts: RecordedText[] = [];
    const host = attach(scene, session, texts);
    try {
      session.mode = 'battle';
      session.signalHint('battle_command');
      host.start(tutorialConfig());
      expect(session.peekHint()?.id).toBe('ui_tut_battle_basic');
      expect(isHintSeen('ui_tut_battle_basic', storage)).toBe(true);

      session.handleKey('Enter');
      host.flush();
      expect(session.peekHint()?.id).toBe('ui_tut_battle_after_first');
      expect(isHintSeen('ui_tut_battle_after_first', storage)).toBe(true);

      session.handleKey('ArrowDown');
      session.handleKey('ArrowDown');
      session.handleKey('ArrowDown');
      session.handleKey('Enter');
      expect(session.peekHint()?.id).toBe('ui_tut_flee');
      expect(isHintSeen('ui_tut_flee', storage)).toBe(true);
      host.flush();
    } finally {
      host.stop();
      session.destroy();
    }
  });

  it('signals boss_round2 without a kit and boss_seams_open with the kit', async () => {
    const db = await content();
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), new InputAdapter());
    const scene = new BattleScene();
    const texts: RecordedText[] = [];
    const host = attach(scene, session, texts);
    try {
      session.mode = 'battle';
      session.signalHint('boss_intro');
      host.start(bossConfig());
      expect(session.peekHint()?.id).toBe('ui_tut_boss_intro');
      expect(isHintSeen('ui_tut_boss_intro', storage)).toBe(true);

      // Attack until round 2 (no restorer kit in the active group).
      for (let round = 0; round < 2 && !isHintSeen('ui_tut_boss_no_kit', storage); round += 1) {
        session.handleKey('Enter');
        host.flush();
      }
      expect(isHintSeen('ui_tut_boss_no_kit', storage)).toBe(true);
      host.stop();

      // With the restorer kit in the story bag, seams open and the seams hint fires.
      storage.removeItem('ui_tut_boss_intro');
      storage.removeItem('ui_tut_boss_no_kit');
      storage.removeItem('ui_tut_boss_seams');
      const kit = [
        {
          id: 'restorer_kit',
          kind: 'none' as const,
          power: 0,
          consume: false,
          source: 'bag' as const,
          passive: { kitWeakBonus: 4, opensSeams: true },
        },
      ];
      session.state = { ...session.state, storyBag: ['restorer_kit'] };
      session.hint = null;
      session.signalHint('boss_intro');
      host.start(bossConfig(kit));
      session.handleKey('Enter');
      host.flush();
      expect(isHintSeen('ui_tut_boss_seams', storage)).toBe(true);
    } finally {
      host.stop();
      session.destroy();
    }
  });
});
