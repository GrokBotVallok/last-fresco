import { describe, expect, it, vi } from 'vitest';
import type { EngineConfig, EngineEnemy, EngineHero } from '../../src/battle/types';
import { SCREEN_H, SCREEN_W } from '../../src/core/constants';
import { Session, type GameLike } from '../../src/core/Session';
import { BattleScene } from '../../src/scenes/BattleScene';
import { QTEScene } from '../../src/scenes/QTEScene';
import { AudioBus } from '../../src/ui/audio';
import {
  BATTLE_FONTS,
  BATTLE_LAYOUT as L,
  BOSS_DISPLAY_SIZE,
  ENEMY_DISPLAY_SIZE,
  ENEMY_SPACING,
} from '../../src/ui/battleLayout';
import { QTE_LAYOUT as Q } from '../../src/ui/qteLayout';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { content } from '../helpers';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

interface RecordedImage {
  x: number;
  y: number;
  key: string;
  displayW: number | null;
  displayH: number | null;
  originX: number | null;
  originY: number | null;
  alpha: number | null;
}

interface Node {
  setOrigin: (x: number, y: number) => Node;
  setDisplaySize: (w: number, h: number) => Node;
  setInteractive: () => Node;
  setAlpha: (value: number) => Node;
  setDepth: () => Node;
  on: () => Node;
  destroy: () => void;
  fillStyle: () => void;
  fillRect: () => void;
  lineStyle: () => void;
  strokeRect: () => void;
}

function node(): Node {
  const n: Node = {
    setOrigin: () => n,
    setDisplaySize: () => n,
    setInteractive: () => n,
    setAlpha: () => n,
    setDepth: () => n,
    on: () => n,
    destroy: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
    lineStyle: () => undefined,
    strokeRect: () => undefined,
  };
  return n;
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

function enemy(id: string, boss = false): EngineEnemy {
  return {
    id,
    defId: id,
    nameKey: `monster.${id}.name`,
    hp: 18,
    maxHp: 18,
    atk: 4,
    def: 1,
    spd: 3,
    boss,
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

async function renderBattle(config: EngineConfig): Promise<RecordedImage[]> {
  const images: RecordedImage[] = [];
  const db = await content();
  const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
  session.mode = 'battle';
  session.battleConfig = config;
  const scene = new BattleScene();
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: () => void } };
    registry: { get: (key: string) => unknown };
    events: { once: () => void };
    textures: { exists: () => boolean };
    time: { delayedCall: () => void };
    add: {
      text: () => Node & { x: number; y: number; width: number };
      graphics: () => Node;
      image: (x: number, y: number, key: string) => Node;
      zone: () => Node;
    };
    scene: { isActive: () => boolean; stop: () => void };
  };
  host.cameras = { main: { setBackgroundColor: () => undefined } };
  host.registry = { get: (key) => (key === 'session' ? session : undefined) };
  host.events = { once: () => undefined };
  host.textures = { exists: () => true };
  host.time = { delayedCall: () => undefined };
  host.add = {
    text: () => ({ ...node(), x: 0, y: 0, width: 0 }),
    graphics: () => node(),
    image: (x, y, key) => {
      const record: RecordedImage = {
        x,
        y,
        key,
        displayW: null,
        displayH: null,
        originX: null,
        originY: null,
        alpha: null,
      };
      images.push(record);
      const n = node();
      n.setOrigin = (ox, oy) => {
        record.originX = ox;
        record.originY = oy;
        return n;
      };
      n.setDisplaySize = (w, h) => {
        record.displayW = w;
        record.displayH = h;
        return n;
      };
      n.setAlpha = (value) => {
        record.alpha = value;
        return n;
      };
      return n;
    },
    zone: () => node(),
  };
  host.scene = { isActive: () => true, stop: () => undefined };
  try {
    scene.create();
  } finally {
    session.destroy();
  }
  return images;
}

describe('battle layout scale (#49)', () => {
  it('scales enemy and boss display sizes and spacing ×4', () => {
    expect(ENEMY_DISPLAY_SIZE).toBe(256);
    expect(BOSS_DISPLAY_SIZE).toBe(320);
    expect(ENEMY_SPACING).toBe(320);
    expect(BATTLE_FONTS.small).toBe(32);
    expect(BATTLE_FONTS.command).toBe(40);
  });

  it('keeps all battle panels, cards and fonts inside 1920×1080', () => {
    expect(SCREEN_W).toBe(1920);
    expect(SCREEN_H).toBe(1080);
    const panels = [
      [0, 0, L.turnStrip.width, L.turnStrip.height],
      [L.targetPlate.x, L.targetPlate.y, L.targetPlate.width, L.targetPlate.height],
      [L.log.x, L.log.y, L.log.width, L.log.height],
      [L.menu.x, L.menu.y, L.menu.width, L.menu.height],
      [L.over.x, L.over.y, L.over.width, L.over.height],
    ];
    for (const [x, y, w, h] of panels) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(SCREEN_W);
      expect(y + h).toBeLessThanOrEqual(SCREEN_H);
    }
    // Max party size is three heroes.
    const lastHeroY = L.heroCard.startY + 2 * L.heroCard.stepY;
    expect(lastHeroY + BATTLE_FONTS.small).toBeLessThanOrEqual(SCREEN_H);
    // Seven visible item rows fit inside the command panel.
    const lastRowY = L.menu.listStartY + (L.menu.visibleItems - 1) * L.menu.listStepY;
    expect(lastRowY + L.menu.listZoneHeight).toBeLessThanOrEqual(L.menu.y + L.menu.height);
  });

  it('fits enemy row and boss inside the battle area without clipping', () => {
    const twoEnemyEdges = [
      L.enemy.centerX - L.enemy.spacing / 2 - ENEMY_DISPLAY_SIZE / 2,
      L.enemy.centerX + L.enemy.spacing / 2 + ENEMY_DISPLAY_SIZE / 2,
    ];
    expect(twoEnemyEdges[0]).toBeGreaterThanOrEqual(0);
    expect(twoEnemyEdges[1]).toBeLessThanOrEqual(SCREEN_W);
    const bossTop = L.enemy.groundY - BOSS_DISPLAY_SIZE;
    expect(bossTop).toBeGreaterThan(L.turnStrip.height + L.targetPlate.height);
    expect(L.enemy.hpBarY + L.enemy.hpBarHeight).toBeLessThan(L.log.y);
  });

  it('scales QTE panel, bar, banner and fonts inside 1920×1080', () => {
    const panelW = SCREEN_W - Q.panel.horizontalInset;
    const panelX = (SCREEN_W - panelW) / 2;
    expect(panelX).toBe(320);
    expect(panelW).toBe(1280);
    expect(Q.title.size).toBe(56);
    expect(Q.instruction.size).toBeGreaterThanOrEqual(32);
    expect(Q.bar.y + Q.bar.height).toBeLessThan(Q.keys.y);
    expect(panelX + panelW).toBeLessThanOrEqual(SCREEN_W);
    expect(Q.panel.y + Q.panel.height).toBeLessThanOrEqual(SCREEN_H);
    expect(Q.banner.y + Q.banner.size).toBeLessThanOrEqual(SCREEN_H);
  });
});

interface RecordedQteText {
  x: number;
  y: number;
  size: number;
  width: number | null;
}

async function renderQte(): Promise<{ texts: RecordedQteText[]; zones: Array<[number, number, number, number]> }> {
  const texts: RecordedQteText[] = [];
  const zones: Array<[number, number, number, number]> = [];
  const db = await content();
  const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
  session.mode = 'qte';
  session.qteSpec = { id: 'qte_plaster', keys: ['Space', 'Enter'], windowMs: 1500 };
  const scene = new QTEScene();
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: () => void } };
    registry: { get: (key: string) => unknown };
    events: { once: () => void };
    add: {
      text: (x: number, y: number, value: string, style?: { fontSize?: string; wordWrap?: { width: number } }) => Node;
      graphics: () => Node;
      zone: (x: number, y: number, w: number, h: number) => Node;
    };
    time: { delayedCall: () => void };
    scene: { isActive: () => boolean; stop: () => void };
  };
  host.cameras = { main: { setBackgroundColor: () => undefined } };
  host.registry = { get: (key) => (key === 'session' ? session : undefined) };
  host.events = { once: () => undefined };
  host.add = {
    text: (x, y, _value, style) => {
      texts.push({
        x,
        y,
        size: Number.parseInt(style?.fontSize ?? '0', 10),
        width: style?.wordWrap?.width ?? null,
      });
      return node();
    },
    graphics: () => node(),
    zone: (x, y, w, h) => {
      zones.push([x, y, w, h]);
      return node();
    },
  };
  host.time = { delayedCall: () => undefined };
  host.scene = { isActive: () => true, stop: () => undefined };
  try {
    scene.create();
  } finally {
    session.destroy();
  }
  return { texts, zones };
}

describe('QTE screen rendering (#49)', () => {
  it('renders QTE title, instruction, keys and banner at ×4 sizes inside 1920×1080', async () => {
    const { texts, zones } = await renderQte();
    const sizes = texts.map((entry) => entry.size);
    expect(sizes).toContain(Q.title.size);
    expect(sizes).toContain(Q.instruction.size);
    expect(sizes).toContain(Q.keys.size);
    expect(Q.title.size).toBe(56);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(32);
    for (const entry of texts) {
      expect(entry.x).toBeGreaterThanOrEqual(0);
      expect(entry.y).toBeGreaterThanOrEqual(0);
      expect(entry.x).toBeLessThanOrEqual(SCREEN_W);
      expect(entry.y).toBeLessThanOrEqual(SCREEN_H);
      if (entry.width !== null) {
        expect(entry.x + entry.width).toBeLessThanOrEqual(SCREEN_W);
      }
    }
    expect(zones).toHaveLength(1);
    const [zx, zy, zw, zh] = zones[0] ?? [0, 0, 0, 0];
    expect(zx).toBe(SCREEN_W / 2 - Q.press.zoneOffsetX);
    expect(zy).toBe(Q.press.zoneY);
    expect(zw).toBe(Q.press.zoneWidth);
    expect(zh).toBe(Q.press.zoneHeight);
  });
});

describe('BattleScene enemy rendering (#49)', () => {
  it('draws two regular enemies at 256×256 with a 320 px step', async () => {
    const images = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero()],
      enemies: [enemy('a'), enemy('b')],
    });
    expect(images).toHaveLength(2);
    for (const image of images) {
      expect(image.displayW).toBe(ENEMY_DISPLAY_SIZE);
      expect(image.displayH).toBe(ENEMY_DISPLAY_SIZE);
      expect(image.y).toBe(L.enemy.groundY);
    }
    expect(images[1]?.x - images[0]?.x).toBe(ENEMY_SPACING);
  });

  it('draws the boss at 320×320 inside the screen', async () => {
    const images = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero()],
      enemies: [enemy('boss', true)],
    });
    expect(images).toHaveLength(1);
    const boss = images[0];
    expect(boss?.displayW).toBe(BOSS_DISPLAY_SIZE);
    expect(boss?.displayH).toBe(BOSS_DISPLAY_SIZE);
    expect(boss?.x).toBe(L.enemy.centerX);
    expect((boss?.x ?? 0) - BOSS_DISPLAY_SIZE / 2).toBeGreaterThanOrEqual(0);
    expect((boss?.x ?? 0) + BOSS_DISPLAY_SIZE / 2).toBeLessThanOrEqual(SCREEN_W);
    expect((boss?.y ?? 0) - BOSS_DISPLAY_SIZE).toBeGreaterThan(L.turnStrip.height + L.targetPlate.height);
  });
});
