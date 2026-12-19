import { describe, expect, it, vi } from 'vitest';
import type { EngineConfig, EngineEnemy, EngineHero } from '../../src/battle/types';
import { Session, type GameLike } from '../../src/core/Session';
import { BattleScene } from '../../src/scenes/BattleScene';
import { AudioBus } from '../../src/ui/audio';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { BATTLE_LAYOUT } from '../../src/ui/battleLayout';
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
  destroy: () => void;
  setOrigin: () => RecordedText;
}

interface Chainable {
  setOrigin: () => Chainable;
  setInteractive: () => Chainable;
  setAlpha: () => Chainable;
  on: () => Chainable;
  destroy: () => void;
  fillStyle: () => void;
  fillRect: () => void;
  lineStyle: () => void;
  strokeRect: () => void;
}

function chain(): Chainable {
  const node: Chainable = {
    setOrigin: () => node,
    setInteractive: () => node,
    setAlpha: () => node,
    on: () => node,
    destroy: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
    lineStyle: () => undefined,
    strokeRect: () => undefined,
  };
  return node;
}

function selectedCommand(texts: RecordedText[]): string | null {
  const selected = texts.filter(
    (entry) => !entry.destroyed && entry.x === BATTLE_LAYOUT.menu.listTextX && entry.color === GOLD,
  );
  if (selected.length > 1) throw new Error(`menu highlights: ${selected.length}`);
  return selected[0]?.text ?? null;
}

function hero(): EngineHero {
  return {
    id: 'lev',
    nameKey: 'hero.lev.name',
    hp: 20,
    maxHp: 20,
    atk: 6,
    def: 2,
    spd: 5,
    prayer: 1,
    items: [],
  };
}

function enemy(boss: boolean, hp = 18): EngineEnemy {
  return {
    id: 'soot',
    defId: 'soot',
    nameKey: 'monster.soot.name',
    hp,
    maxHp: 18,
    atk: 4,
    def: 1,
    spd: 3,
    boss,
  };
}

function battleConfig(boss: boolean, enemyHp = 18): EngineConfig {
  return { rngState: 1, flags: {}, heroes: [hero()], enemies: [enemy(boss, enemyHp)] };
}

interface SceneHost {
  cameras: { main: { setBackgroundColor: (color: string) => void } };
  registry: { get: (key: string) => unknown };
  events: { once: (event: string, fn: () => void) => void };
  textures: { exists: (key: string) => boolean };
  time: { delayedCall: (delay: number, cb: () => void) => void };
  add: {
    text: (x: number, y: number, value: string, style?: { color?: string }) => RecordedText;
    graphics: () => Chainable;
    image: () => Chainable;
    zone: (x: number, y: number, w: number, h: number) => Chainable;
  };
  scene: { isActive: () => boolean; stop: () => void };
}

function attach(scene: BattleScene, session: Session, texts: RecordedText[]) {
  let active = false;
  const shutdowns: Array<() => void> = [];
  const host = scene as unknown as SceneHost;
  host.cameras = { main: { setBackgroundColor: () => undefined } };
  host.registry = { get: (key) => (key === 'session' ? session : undefined) };
  host.events = {
    once: (event, fn) => {
      if (event === 'shutdown') shutdowns.push(fn);
    },
  };
  host.textures = { exists: () => false };
  host.time = { delayedCall: () => undefined };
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
    stop() {
      active = false;
      for (const fn of shutdowns.splice(0)) fn();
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

describe('BattleScene reuse', () => {
  it('moves the command menu with ArrowDown in a second battle on the same scene', async () => {
    const db = await content();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    const texts: RecordedText[] = [];
    const scene = new BattleScene();
    const host = attach(scene, session, texts);
    session.mode = 'battle';
    let finished = 0;
    const resolveBattle = session.resolveBattle.bind(session);
    session.resolveBattle = (result) => {
      finished += 1;
      expect(result.outcome).toBe('victory');
      resolveBattle(result);
    };
    try {
      // Движок v2: враг с hp 0 — бой уже окончен победой, экран итога, меню команд не показано.
      host.start(battleConfig(true, 0));
      expect(selectedCommand(texts)).toBeNull();
      session.handleKey('Enter');
      expect(finished).toBe(1);
      host.stop();

      host.start(battleConfig(true, 0));
      session.handleKey('KeyE');
      expect(finished).toBe(2);
      host.stop();

      host.start(battleConfig(false));
      expect(selectedCommand(texts)).toBe(session.text('ui.attack'));
      session.handleKey('ArrowDown');
      expect(selectedCommand(texts)).toBe(session.text('ui.item'));
      expect(() => session.handleKey('Escape')).not.toThrow();
      expect(selectedCommand(texts)).toBe(session.text('ui.item'));
      host.stop();

      host.start(battleConfig(false));
      expect(selectedCommand(texts)).toBe(session.text('ui.attack'));
    } finally {
      session.destroy();
    }
  });
});
