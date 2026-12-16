import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import {
  REGISTRY_KEYS,
  audioOf,
  contentOf,
  i18nOf,
  inputOf,
  sessionMaybe,
  sessionOf,
} from '../../src/ui/registry';

function fakeScene(values: Record<string, unknown>): Phaser.Scene {
  return {
    registry: {
      get: (key: string) => values[key],
    },
  } as unknown as Phaser.Scene;
}

describe('scene registry', () => {
  it('reads shared services by key', () => {
    const content = { manifest: { startRoom: 'hall' } };
    const i18n = { 'game.title': 'x' };
    const audio = { muted: false };
    const input = { held: new Set<string>() };
    const session = { state: null };
    const scene = fakeScene({
      [REGISTRY_KEYS.content]: content,
      [REGISTRY_KEYS.i18n]: i18n,
      [REGISTRY_KEYS.audio]: audio,
      [REGISTRY_KEYS.input]: input,
      [REGISTRY_KEYS.session]: session,
    });
    expect(contentOf(scene)).toBe(content);
    expect(i18nOf(scene)).toBe(i18n);
    expect(audioOf(scene)).toBe(audio);
    expect(inputOf(scene)).toBe(input);
    expect(sessionOf(scene)).toBe(session);
    expect(sessionMaybe(scene)).toBe(session);
  });

  it('throws the missing registry key and allows a missing session', () => {
    const scene = fakeScene({});
    expect(() => contentOf(scene)).toThrow('content');
    expect(() => sessionOf(scene)).toThrow('session');
    expect(sessionMaybe(scene)).toBeNull();
    expect(sessionMaybe(fakeScene({ session: null }))).toBeNull();
  });
});
