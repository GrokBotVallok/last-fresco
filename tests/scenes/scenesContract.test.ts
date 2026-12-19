import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as constants from '../../src/core/constants';
import { SCENE_KEYS, SCREEN_SCENES } from '../../src/scenes/flow';

const SCENES = path.resolve('src/scenes');

function sceneFiles(): string[] {
  return readdirSync(SCENES).filter((name) => name.endsWith('.ts'));
}

function source(name: string): string {
  return readFileSync(path.join(SCENES, name), 'utf8');
}

describe('480x270 screen contract', () => {
  it('uses the 480x270 base canvas scaled x4 with the 46px HUD strip under a 30x14 map', () => {
    expect(constants.SCREEN_W).toBe(480 * constants.SCREEN_SCALE);
    expect(constants.SCREEN_H).toBe(270 * constants.SCREEN_SCALE);
    expect(constants.HUD_H).toBe(46 * constants.SCREEN_SCALE);
    expect(constants.HUD_Y).toBe(constants.SCREEN_H - constants.HUD_H);
    expect(constants.MAP_W * constants.TILE).toBe(480);
    expect(constants.MAP_H * constants.TILE).toBe(270 - 46);
    expect(constants.HUD_Y + constants.HUD_H).toBe(constants.SCREEN_H);
  });

  it('keeps old 480x320 / 256 screen literals out of main and scenes', () => {
    const files = [path.resolve('src/main.ts'), ...sceneFiles().map((name) => path.join(SCENES, name))];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/\b320\b/);
      expect(text, file).not.toMatch(/\b256\b/);
    }
    const main = readFileSync(path.resolve('src/main.ts'), 'utf8');
    expect(main).toContain('width: SCREEN_W');
    expect(main).toContain('height: SCREEN_H');
    expect(main).toContain('roundPixels: true');
    expect(main).toContain('pixelArt: true');
  });
});

describe('prototype scenes registration', () => {
  it('declares and registers every prototype scene key', () => {
    const expected: Record<string, string> = {
      warning: 'WarningScene.ts',
      map: 'MapScene.ts',
      journal: 'JournalScene.ts',
      group: 'GroupScene.ts',
      inventory: 'InventoryScene.ts',
      save: 'SaveScene.ts',
      pause: 'PauseScene.ts',
      settings: 'SettingsScene.ts',
      prototypeEnd: 'PrototypeEndScene.ts',
    };
    const main = readFileSync(path.resolve('src/main.ts'), 'utf8');
    for (const [key, file] of Object.entries(expected)) {
      const sceneKey = SCENE_KEYS[key as keyof typeof SCENE_KEYS];
      expect(sceneKey).toBeTruthy();
      const text = source(file);
      expect(text).toContain('extends Phaser.Scene');
      expect(text).toContain(`super('${sceneKey}')`);
      expect(main).toContain(file.replace('.ts', ''));
    }
    expect(SCREEN_SCENES.inventory).toBe(SCENE_KEYS.inventory);
    expect(SCREEN_SCENES.groups).toBe(SCENE_KEYS.group);
    expect(SCREEN_SCENES.journal).toBe(SCENE_KEYS.journal);
    expect(SCREEN_SCENES.map).toBe(SCENE_KEYS.map);
    expect(SCREEN_SCENES.save).toBe(SCENE_KEYS.save);
    expect(SCREEN_SCENES.pause).toBe(SCENE_KEYS.pause);
    expect(SCREEN_SCENES.settings).toBe(SCENE_KEYS.settings);
    expect(SCREEN_SCENES.prototypeEnd).toBe(SCENE_KEYS.prototypeEnd);
  });

  it('never mutates GameState or mode directly from any scene', () => {
    for (const file of sceneFiles()) {
      const text = source(file);
      expect(text, file).not.toMatch(/session\.state\s*=[^=]/);
      expect(text, file).not.toMatch(/session\.state\.[A-Za-z0-9_$.\[\]]+\s*=[^=]/);
      expect(text, file).not.toMatch(/session\.mode\s*=[^=]/);
      expect(text, file).not.toContain('createNewGame(');
      expect(text, file).not.toContain('setFlag(');
    }
  });

  it('renders session toasts on modal screens and binds refresh', () => {
    for (const file of ['GroupScene.ts', 'InventoryScene.ts', 'PauseScene.ts', 'JournalScene.ts', 'MapScene.ts', 'SaveScene.ts']) {
      const text = source(file);
      expect(text, file).toContain('toastOverlay');
      expect(text, file).toContain("on('ui:refresh'");
    }
  });

  it('provides clickable HUD chips for Tab, I, J and the context action', () => {
    const ui = source('UIScene.ts');
    expect(ui).toContain("session.handleKey('Tab')");
    expect(ui).toContain("session.handleKey('KeyI')");
    expect(ui).toContain("session.handleKey('KeyJ')");
    expect(ui).toContain("session.handleKey('Enter')");
    expect(ui).toContain("const INTERACT_HINT = 'E/Enter/Z';");
    expect(ui).not.toMatch(/(?<!E\/)Enter\/Z —/);
    // All four context-hint branches (floor, locked, interact, fallback) use the E prefix.
    expect(ui.match(/\$\{INTERACT_HINT\} — /g)).toHaveLength(4);
    expect(ui).toContain('this.draw.zone(');
  });

  it('implements full settings (no #36 stub) and limits battle pause menu', () => {
    const settings = source('SettingsScene.ts');
    expect(settings).not.toContain('settings.stub');
    expect(settings).toContain('settings.hints');
    expect(settings).toContain('settings.reset');
    expect(settings).toContain('settings.qte_window');
    const warning = source('WarningScene.ts');
    expect(warning).toContain('warning.title');
    expect(warning).toContain('warning.accessibility');
    expect(warning).toContain("start('Settings'");
    const pause = source('PauseScene.ts');
    expect(pause).toContain('isBattlePause');
  });
});
