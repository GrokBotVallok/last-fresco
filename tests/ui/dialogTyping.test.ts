import { afterEach, describe, expect, it, vi } from 'vitest';
import { Session, type GameLike } from '../../src/core/Session';
import { UIScene } from '../../src/scenes/UIScene';
import type { AudioBus } from '../../src/ui/audio';
import { HUD_LAYOUT } from '../../src/ui/hudLayout';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor(_config?: unknown) {}
  }
  return { default: { Scene } };
});

interface RecordedText {
  x: number;
  y: number;
  text: string;
  width: number;
  height: number;
  destroyed: boolean;
  destroy: () => void;
  setOrigin: () => RecordedText;
  setDepth: () => RecordedText;
  setAlpha: () => RecordedText;
  setDisplaySize: () => RecordedText;
}

interface Chainable {
  setOrigin?: () => Chainable;
  setDepth?: () => Chainable;
  setAlpha?: () => Chainable;
  setDisplaySize?: () => Chainable;
  setInteractive?: () => Chainable;
  on?: () => Chainable;
  destroy?: () => void;
  fillStyle?: () => void;
  fillRect?: () => void;
  lineStyle?: () => void;
  strokeRect?: () => void;
}

function chain(): Chainable {
  const node: Chainable = {
    setOrigin: () => node,
    setDepth: () => node,
    setAlpha: () => node,
    setDisplaySize: () => node,
    setInteractive: () => node,
    on: () => node,
    destroy: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
    lineStyle: () => undefined,
    strokeRect: () => undefined,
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

function attach(scene: UIScene, session: Session, input: InputAdapter, texts: RecordedText[]) {
  const services: Record<string, unknown> = {
    session,
    input,
    content: session.content,
    i18n: session.i18n,
    audio: fakeAudio(),
  };
  const host = scene as unknown as {
    cameras: { main: { transparent?: boolean } };
    registry: { get: (key: string) => unknown };
    events: { once: (event: string, fn: () => void) => void };
    textures: { exists: (key: string) => boolean };
    time: { delayedCall: (delay: number, cb: () => void) => void };
    add: {
      text: (x: number, y: number, value: string) => RecordedText;
      graphics: () => Chainable;
      image: () => Chainable;
      zone: () => Chainable;
    };
  };
  host.cameras = { main: {} };
  host.registry = { get: (key) => services[key] };
  host.events = { once: () => undefined };
  host.textures = { exists: () => false };
  host.time = { delayedCall: () => undefined };
  host.add = {
    text: (x, y, value) => {
      const node: RecordedText = {
        x,
        y,
        text: value,
        width: value.length * 6,
        height: 10,
        destroyed: false,
        destroy() {
          node.destroyed = true;
        },
        setOrigin() {
          return node;
        },
        setDepth() {
          return node;
        },
        setAlpha() {
          return node;
        },
        setDisplaySize() {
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
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('UIScene dialogue text speed', () => {
  it('redraws the completed dialogue line when the reveal reaches full length', async () => {
    const db = await content();
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    const session = new Session(fakeGame(), db, db.i18n, fakeAudio(), new InputAdapter());
    const input = new InputAdapter();
    const texts: RecordedText[] = [];
    const scene = new UIScene();
    attach(scene, session, input, texts);
    let now = 1_000;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      session.settings = { ...session.settings, textSpeed: 'normal' };
      session.mode = 'dialog';
      session.line = { speaker: '', text: 'Привет' };
      session.lineStartedAt = 1_000;
      scene.create();
      const dialogText = () =>
        texts
          .filter(
            (entry) =>
              !entry.destroyed &&
              entry.x === HUD_LAYOUT.dialog.textX &&
              entry.y === HUD_LAYOUT.dialog.bodyNoSpeakerY,
          )
          .at(-1)?.text;
      expect(dialogText()).toBe('');

      // Partial reveal tick renders "Прив".
      now = 1_100;
      scene.update(0, 16);
      expect(dialogText()).toBe('Прив');

      // Next tick reveals the final character, but is below the 50 ms throttle.
      now = 1_150;
      scene.update(0, 16);
      expect(dialogText()).toBe('Привет');
    } finally {
      spy.mockRestore();
      session.destroy();
    }
  });
});
