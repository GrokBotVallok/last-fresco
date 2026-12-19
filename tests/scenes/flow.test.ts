import { describe, expect, it } from 'vitest';
import type { GameLike } from '../../src/core/Session';
import { SCENE_FLOW, SCENE_KEYS, SCREEN_SCENES, showEnding, showTitle } from '../../src/scenes/flow';

function fakeGame(active: string[], paused: string[] = []) {
  const activeSet = new Set(active);
  const pausedSet = new Set(paused);
  const started: string[] = [];
  const stopped: string[] = [];
  const game = {
    scene: {
      isActive: (key: string) => activeSet.has(key),
      isPaused: (key: string) => pausedSet.has(key),
      start: (key: string) => {
        started.push(key);
        activeSet.add(key);
      },
      stop: (key: string) => {
        stopped.push(key);
        activeSet.delete(key);
      },
      pause: (key: string) => {
        pausedSet.add(key);
      },
      resume: (key: string) => {
        pausedSet.delete(key);
      },
      bringToTop: () => undefined,
    },
    registry: { set: () => undefined },
  } as unknown as GameLike;
  return { game, started, stopped };
}

describe('scene flow', () => {
  it('declares the Boot -> Warning -> Title -> Explore chain and screen keys', () => {
    expect(SCENE_FLOW).toEqual(['Boot', 'Warning', 'Title', 'Explore']);
    expect(SCENE_KEYS.boot).toBe('Boot');
    expect(SCENE_KEYS.warning).toBe('Warning');
    expect(SCENE_KEYS.title).toBe('Title');
    expect(SCENE_KEYS.explore).toBe('Explore');
    expect(SCREEN_SCENES).toEqual({
      menu: SCENE_KEYS.pause,
      inventory: SCENE_KEYS.inventory,
      groups: SCENE_KEYS.group,
      journal: SCENE_KEYS.journal,
      map: SCENE_KEYS.map,
      save: SCENE_KEYS.save,
      pause: SCENE_KEYS.pause,
      settings: SCENE_KEYS.settings,
      prototypeEnd: SCENE_KEYS.prototypeEnd,
    });
  });

  it('showTitle stops play scenes, including paused ones, and starts Title once', () => {
    const { game, started, stopped } = fakeGame(['Explore', 'UI'], ['Battle']);
    showTitle(game);
    expect(started).toEqual(['Title']);
    expect(stopped).toEqual(expect.arrayContaining(['Explore', 'UI', 'Battle']));
    expect(stopped).not.toContain('Title');
  });

  it('showEnding stops play scenes and starts Ending once', () => {
    const { game, started } = fakeGame(['Explore', 'UI', 'Title']);
    showEnding(game);
    expect(started).toEqual(['Ending']);
    showEnding(game);
    expect(started).toEqual(['Ending']);
  });
});
