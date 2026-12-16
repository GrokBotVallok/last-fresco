import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameLike } from '../../src/core/Session';
import { SCENE_FLOW, SCENE_KEYS, showEnding, showTitle } from '../../src/scenes/flow';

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

function sceneSource(name: string): string {
  return readFileSync(path.resolve('src/scenes', name), 'utf8');
}

describe('scene flow', () => {
  it('declares the Boot -> Warning -> Title -> Explore chain', () => {
    expect(SCENE_FLOW).toEqual(['Boot', 'Warning', 'Title', 'Explore']);
    expect(SCENE_KEYS.boot).toBe('Boot');
    expect(SCENE_KEYS.warning).toBe('Warning');
    expect(SCENE_KEYS.title).toBe('Title');
    expect(SCENE_KEYS.explore).toBe('Explore');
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

describe('scene separation contracts', () => {
  it('boots through Boot -> Title -> Explore using shared scene keys', () => {
    const boot = sceneSource('BootScene.ts');
    const title = sceneSource('TitleScene.ts');
    const explore = sceneSource('ExploreScene.ts');
    expect(boot).toContain("super('Boot')");
    expect(boot).toContain("start('Title')");
    expect(title).toContain("super('Title')");
    expect(title).toContain("start('Explore')");
    expect(explore).toContain("super('Explore')");
    for (const source of [boot, title, explore]) {
      expect(source).toContain('extends Phaser.Scene');
    }
  });

  it('scenes read Session state but never assign or own GameState', () => {
    const files = [
      'BootScene.ts',
      'TitleScene.ts',
      'ExploreScene.ts',
      'UIScene.ts',
      'BattleScene.ts',
      'QTEScene.ts',
      'DocumentScene.ts',
      'EndingScene.ts',
      'flow.ts',
      'shot.ts',
    ];
    for (const file of files) {
      const source = sceneSource(file);
      expect(source).not.toMatch(/session\.state\s*=[^=]/);
      expect(source).not.toMatch(/session\.state\.[A-Za-z_$][\w$.[\]]*\s*=[^=]/);
      expect(source).not.toContain('createNewGame(');
      expect(source).not.toContain('setFlag(');
    }
  });

  it('Session is the meeting point that sets GameState', () => {
    const session = readFileSync(path.resolve('src/core/Session.ts'), 'utf8');
    expect(session).toMatch(/this\.state\s*=[^=]/);
    expect(session).toContain('createNewGame(content');
    expect(session).toContain('runEvent(');
  });
});
