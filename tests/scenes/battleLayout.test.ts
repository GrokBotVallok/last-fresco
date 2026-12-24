import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { EngineConfig, EngineEnemy, EngineHero } from '../../src/battle/types';
import { SCREEN_H, SCREEN_W } from '../../src/core/constants';
import type { I18nTree } from '../../src/core/schemas';
import { Session, type GameLike } from '../../src/core/Session';
import { BattleScene } from '../../src/scenes/BattleScene';
import { QTEScene } from '../../src/scenes/QTEScene';
import { AudioBus } from '../../src/ui/audio';
import {
  BATTLE_COLORS,
  BATTLE_FONTS,
  BATTLE_LAYOUT as L,
  BOSS_DISPLAY_SIZE,
  ENEMY_DISPLAY_SIZE,
  ENEMY_SPACING,
} from '../../src/ui/battleLayout';
import { DEATH_ANIMATION } from '../../src/core/deathConfig';
import { MS_PER_SECOND, QTE_COLORS, QTE_LAYOUT as Q } from '../../src/ui/qteLayout';
import { InputAdapter } from '../../src/ui/InputAdapter';
import { DANGER, GOLD, TEAL } from '../../src/ui/theme';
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
  frame: number | undefined;
  displayW: number | null;
  displayH: number | null;
  originX: number | null;
  originY: number | null;
  alpha: number | null;
}

interface TextRecord {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  width: number | null;
  originX: number | null;
  originY: number | null;
  depth: number | null;
}

interface FillRecord {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number | null;
  alpha: number | null;
}

interface StrokeRecord {
  x: number;
  y: number;
  w: number;
  h: number;
  lineWidth: number | null;
  color: number | null;
  alpha: number | null;
}

interface LineRecord {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lineWidth: number | null;
  color: number | null;
  alpha: number | null;
}

interface GraphicsLog {
  fills: FillRecord[];
  strokes: StrokeRecord[];
  lines: LineRecord[];
}

interface ZoneRecord {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Node {
  setOrigin: (x: number, y: number) => Node;
  setDisplaySize: (w: number, h: number) => Node;
  setInteractive: () => Node;
  setAlpha: (value: number) => Node;
  setDepth: (value: number) => Node;
  setText: (value: string) => Node;
  on: () => Node;
  destroy: () => void;
  fillStyle: (color?: number, alpha?: number) => void;
  fillRect: (x?: number, y?: number, w?: number, h?: number) => void;
  lineStyle: (width?: number, color?: number, alpha?: number) => void;
  strokeRect: (x?: number, y?: number, w?: number, h?: number) => void;
  lineBetween: (x1?: number, y1?: number, x2?: number, y2?: number) => void;
  clear: () => void;
}

interface TextNode extends Node {
  x: number;
  y: number;
  width: number;
}

function baseNode(): Node {
  const n: Node = {
    setOrigin: () => n,
    setDisplaySize: () => n,
    setInteractive: () => n,
    setAlpha: () => n,
    setDepth: () => n,
    setText: () => n,
    on: () => n,
    destroy: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
    lineStyle: () => undefined,
    strokeRect: () => undefined,
    lineBetween: () => undefined,
    clear: () => undefined,
  };
  return n;
}

function textNode(record: TextRecord, x: number, y: number, value: string): TextNode {
  const n = { ...baseNode(), x, y, width: Math.max(1, value.length * 8) } as TextNode;
  n.setOrigin = (ox, oy) => {
    record.originX = ox;
    record.originY = oy;
    return n;
  };
  n.setDepth = (depth) => {
    record.depth = depth;
    return n;
  };
  n.setText = (next) => {
    record.text = next;
    return n;
  };
  return n;
}

function graphicsNode(log: GraphicsLog): Node {
  const n = baseNode();
  let fillColor: number | null = null;
  let fillAlpha: number | null = null;
  let lineWidth: number | null = null;
  let lineColor: number | null = null;
  let lineAlpha: number | null = null;
  n.fillStyle = (color = 0, alpha = 1) => {
    fillColor = color;
    fillAlpha = alpha;
  };
  n.fillRect = (x = 0, y = 0, w = 0, h = 0) => {
    log.fills.push({ x, y, w, h, color: fillColor, alpha: fillAlpha });
  };
  n.lineStyle = (width = 0, color = 0, alpha = 1) => {
    lineWidth = width;
    lineColor = color;
    lineAlpha = alpha;
  };
  n.strokeRect = (x = 0, y = 0, w = 0, h = 0) => {
    log.strokes.push({ x, y, w, h, lineWidth, color: lineColor, alpha: lineAlpha });
  };
  n.lineBetween = (x1 = 0, y1 = 0, x2 = 0, y2 = 0) => {
    log.lines.push({ x1, y1, x2, y2, lineWidth, color: lineColor, alpha: lineAlpha });
  };
  n.clear = () => {
    log.fills.length = 0;
    log.strokes.length = 0;
    log.lines.length = 0;
  };
  return n;
}

function imageNode(record: RecordedImage): Node {
  const n = baseNode();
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
}

function hero(id = 'gleb', patch: Partial<EngineHero> = {}): EngineHero {
  return {
    id,
    nameKey: `hero.${id}.name`,
    hp: 20,
    maxHp: 20,
    atk: 6,
    def: 2,
    spd: 5,
    prayer: 1,
    items: [],
    ...patch,
  };
}

function enemy(id: string, boss = false, hp = 18): EngineEnemy {
  return {
    id,
    defId: id,
    nameKey: `monster.${id}.name`,
    hp,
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

interface TextStyle {
  fontSize?: string;
  color?: string;
  wordWrap?: { width: number };
}

interface BattleRender {
  images: RecordedImage[];
  texts: TextRecord[];
  fills: FillRecord[];
  strokes: StrokeRecord[];
  allFills: FillRecord[];
  lines: LineRecord[];
  zones: ZoneRecord[];
  background: string[];
}

async function renderBattle(
  config: EngineConfig,
  keys: string[] = [],
  i18nOverride?: I18nTree,
): Promise<BattleRender> {
  const images: RecordedImage[] = [];
  const texts: TextRecord[] = [];
  const graphicsLogs: GraphicsLog[] = [];
  const zones: ZoneRecord[] = [];
  const background: string[] = [];
  const baseDb = await content();
  const db = i18nOverride ? { ...baseDb, i18n: i18nOverride } : baseDb;
  const audio = new AudioBus();
  const session = new Session(fakeGame(), db, db.i18n, audio, new InputAdapter());
  session.mode = 'battle';
  session.battleConfig = config;
  const scene = new BattleScene();
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: (color: string) => void } };
    registry: { get: (key: string) => unknown };
    events: { once: () => void };
    textures: { exists: () => boolean };
    time: { delayedCall: () => void };
    add: {
      text: (x: number, y: number, value: string, style?: TextStyle) => TextNode;
      graphics: () => Node;
      image: (x: number, y: number, key: string, frame?: number) => Node;
      zone: (x: number, y: number, w: number, h: number) => Node;
    };
    scene: { isActive: () => boolean; stop: () => void };
  };
  host.cameras = {
    main: {
      setBackgroundColor: (color) => {
        background.push(color);
      },
    },
  };
  host.registry = {
    get: (key) => (key === 'session' ? session : key === 'audio' ? audio : undefined),
  };
  host.events = { once: () => undefined };
  host.textures = { exists: () => true };
  host.time = { delayedCall: () => undefined };
  host.add = {
    text: (x, y, value, style) => {
      const record: TextRecord = {
        x,
        y,
        text: value,
        color: style?.color ?? '',
        size: Number.parseInt(style?.fontSize ?? '0', 10),
        width: style?.wordWrap?.width ?? null,
        originX: null,
        originY: null,
        depth: null,
      };
      texts.push(record);
      return textNode(record, x, y, value);
    },
    graphics: () => {
      const log: GraphicsLog = { fills: [], strokes: [], lines: [] };
      graphicsLogs.push(log);
      return graphicsNode(log);
    },
    image: (x, y, key, frame) => {
      const record: RecordedImage = {
        x,
        y,
        key,
        frame,
        displayW: null,
        displayH: null,
        originX: null,
        originY: null,
        alpha: null,
      };
      images.push(record);
      return imageNode(record);
    },
    zone: (x, y, w, h) => {
      zones.push({ x, y, w, h });
      return baseNode();
    },
  };
  host.scene = { isActive: () => true, stop: () => undefined };
  try {
    scene.create();
    for (const code of keys) session.battleKey?.(code);
  } finally {
    session.destroy();
  }
  const layer = graphicsLogs[0] ?? { fills: [], strokes: [], lines: [] };
  return {
    images,
    texts,
    fills: layer.fills,
    strokes: layer.strokes,
    allFills: graphicsLogs.flatMap((entry) => entry.fills),
    lines: graphicsLogs.flatMap((entry) => entry.lines),
    zones,
    background,
  };
}

function withinScreen(x: number, y: number, w: number, h: number): boolean {
  return x >= 0 && y >= 0 && x + w <= SCREEN_W && y + h <= SCREEN_H;
}

function hasFill(fills: FillRecord[], x: number, y: number, w: number, h: number): boolean {
  return fills.some((fill) => fill.x === x && fill.y === y && fill.w === w && fill.h === h);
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
    expect(MS_PER_SECOND).toBe(1000);
    expect(Q.title.size).toBe(56);
    expect(Q.instruction.size).toBe(32);
    expect(Q.instruction.size).toBeGreaterThanOrEqual(32);
    expect(Q.bar.y + Q.bar.height).toBeLessThan(Q.keys.y);
    expect(panelX + panelW).toBeLessThanOrEqual(SCREEN_W);
    expect(Q.panel.y + Q.panel.height).toBeLessThanOrEqual(SCREEN_H);
    expect(Q.banner.y + Q.banner.size).toBeLessThanOrEqual(SCREEN_H);
  });
});

describe('BattleScene rendered layout (#49)', () => {
  it('draws panels, zones, fonts and text coordinates from the ×4 battle layout', async () => {
    const render = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero()],
      enemies: [enemy('a'), enemy('b')],
    });
    expect(render.background).toContain('#0e1116');
    expect(hasFill(render.fills, 0, 0, SCREEN_W, SCREEN_H)).toBe(true);

    // Turn strip, target plate, battle log and command panel rectangles.
    expect(hasFill(render.fills, 0, 0, SCREEN_W, L.turnStrip.height)).toBe(true);
    expect(hasFill(render.fills, L.targetPlate.x, L.targetPlate.y, L.targetPlate.width, L.targetPlate.height)).toBe(true);
    expect(hasFill(render.fills, L.log.x, L.log.y, L.log.width, L.log.height)).toBe(true);
    expect(hasFill(render.fills, L.menu.x, L.menu.y, L.menu.width, L.menu.height)).toBe(true);
    for (const fill of render.fills) {
      expect(withinScreen(fill.x, fill.y, fill.w, fill.h)).toBe(true);
    }
    for (const stroke of render.strokes) {
      expect(withinScreen(stroke.x, stroke.y, stroke.w, stroke.h)).toBe(true);
    }

    // Turn-order texts: x = 6 + i × 54, y = 5, font 8 → all ×4.
    const stripTexts = render.texts.filter(
      (entry) => entry.y === L.turnStrip.textY && entry.width === L.turnStrip.textWidth,
    );
    expect(stripTexts).toHaveLength(3);
    stripTexts.forEach((entry, index) => {
      expect(entry.x).toBe(L.turnStrip.textX + index * L.turnStrip.stepX);
      expect(entry.size).toBe(BATTLE_FONTS.small);
    });

    // Target plate label at base (8, 25), font 8 → ×4.
    const plateLabel = render.texts.find(
      (entry) => entry.x === L.targetPlate.textX && entry.y === L.targetPlate.textY,
    );
    expect(plateLabel?.size).toBe(BATTLE_FONTS.small);

    // Enemy names centered above the HP bars at y 126, font 8 → ×4.
    const enemyNames = render.texts.filter(
      (entry) => entry.y === L.enemy.nameY && entry.originX === 0.5 && entry.originY === 0,
    );
    expect(enemyNames).toHaveLength(2);
    expect(enemyNames.map((entry) => entry.x)).toEqual([
      L.enemy.centerX - L.enemy.spacing / 2,
      L.enemy.centerX + L.enemy.spacing / 2,
    ]);
    for (const entry of enemyNames) expect(entry.size).toBe(BATTLE_FONTS.small);

    // Hero card texts at base (8, 204) / (150, 204) with font 8 → ×4.
    const heroName = render.texts.find(
      (entry) =>
        entry.x === L.heroCard.nameX &&
        entry.y === L.heroCard.startY &&
        entry.width === L.heroCard.nameWidth,
    );
    expect(heroName?.size).toBe(BATTLE_FONTS.small);
    const heroHp = render.texts.find(
      (entry) => entry.x === L.heroCard.hpTextX && entry.y === L.heroCard.startY,
    );
    expect(heroHp?.size).toBe(BATTLE_FONTS.small);

    // "Your turn" line at base (8, 192) → ×4.
    const yourTurn = render.texts.filter(
      (entry) =>
        entry.x === L.log.x && entry.y === L.log.yourY && entry.size === BATTLE_FONTS.small,
    );
    expect(yourTurn).toHaveLength(1);
    expect(yourTurn[0]?.color).toBe(GOLD);

    // Command menu entries at base (312, 156 + i × 20), font 10 → ×4.
    const commands = render.texts.filter(
      (entry) => entry.x === L.menu.listTextX && entry.size === BATTLE_FONTS.command,
    );
    expect(commands).toHaveLength(4);
    commands.forEach((entry, index) => {
      expect(entry.y).toBe(L.menu.commandStartY + index * L.menu.commandStepY);
    });
    expect(commands[0]?.color).toBe(GOLD);

    // Command hit zones follow the same ×4 coordinates.
    const commandZones = render.zones.filter(
      (zone) =>
        zone.x === L.menu.commandZoneX &&
        zone.w === L.menu.commandZoneWidth &&
        zone.h === L.menu.commandZoneHeight,
    );
    expect(commandZones).toHaveLength(4);
    commandZones.forEach((zone, index) => {
      expect(zone.y).toBe(L.menu.commandStartY + index * L.menu.commandStepY);
    });

    // Every rendered text uses one of the ×4 battle font sizes and stays on screen.
    const fontSizes = new Set<number>(Object.values(BATTLE_FONTS));
    for (const entry of render.texts) {
      expect(fontSizes.has(entry.size)).toBe(true);
      expect(entry.x).toBeGreaterThanOrEqual(0);
      expect(entry.y).toBeGreaterThanOrEqual(0);
      expect(entry.x + (entry.width ?? 0)).toBeLessThanOrEqual(SCREEN_W);
      expect(entry.y + entry.size).toBeLessThanOrEqual(SCREEN_H);
    }
  });

  it('draws the battle-over panel and texts at ×4 coordinates', async () => {
    const render = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero()],
      enemies: [enemy('a', false, 0)],
    });
    const over = L.over;
    expect(hasFill(render.fills, over.x, over.y, over.width, over.height)).toBe(true);
    const title = render.texts.find((entry) => entry.x === over.titleX && entry.y === over.titleY);
    expect(title?.size).toBe(BATTLE_FONTS.overTitle);
    expect(title?.width).toBe(over.titleWidth);
    const confirm = render.texts.find((entry) => entry.x === over.confirmX && entry.y === over.confirmY);
    expect(confirm?.size).toBe(BATTLE_FONTS.small);
    expect(
      render.texts.filter((entry) => entry.x === L.menu.listTextX && entry.size === BATTLE_FONTS.command),
    ).toHaveLength(0);
  });
});

describe('BattleScene enemy rendering (#49)', () => {
  it('draws two regular enemies at 256×256 with a 320 px step', async () => {
    const { images } = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero()],
      enemies: [enemy('a'), enemy('b')],
    });
    const enemies = images.filter((image) => image.key !== 'portraits');
    expect(enemies).toHaveLength(2);
    for (const image of enemies) {
      expect(image.displayW).toBe(ENEMY_DISPLAY_SIZE);
      expect(image.displayH).toBe(ENEMY_DISPLAY_SIZE);
      expect(image.y).toBe(L.enemy.groundY);
    }
    expect(enemies[1]?.x - enemies[0]?.x).toBe(ENEMY_SPACING);
  });

  it('draws the boss at 320×320 inside the screen', async () => {
    const { images } = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero()],
      enemies: [enemy('boss', true)],
    });
    const enemies = images.filter((image) => image.key !== 'portraits');
    expect(enemies).toHaveLength(1);
    const boss = enemies[0];
    expect(boss?.displayW).toBe(BOSS_DISPLAY_SIZE);
    expect(boss?.displayH).toBe(BOSS_DISPLAY_SIZE);
    expect(boss?.x).toBe(L.enemy.centerX);
    expect((boss?.x ?? 0) - BOSS_DISPLAY_SIZE / 2).toBeGreaterThanOrEqual(0);
    expect((boss?.x ?? 0) + BOSS_DISPLAY_SIZE / 2).toBeLessThanOrEqual(SCREEN_W);
    expect((boss?.y ?? 0) - BOSS_DISPLAY_SIZE).toBeGreaterThan(L.turnStrip.height + L.targetPlate.height);
  });

  it('draws hero card portraits and marks a fallen portrait gray with a crack (#32)', async () => {
    const card = L.heroCard;
    const alive = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero()],
      enemies: [enemy('a')],
    });
    const alivePortrait = alive.images.find((image) => image.key === 'portraits');
    expect(alivePortrait).toMatchObject({
      x: card.portraitX,
      y: card.startY + card.portraitYOffset,
      displayW: card.portraitSize,
      displayH: card.portraitSize,
      originX: 0,
      originY: 0,
    });
    expect(
      alive.allFills.some(
        (fill) =>
          fill.color === BATTLE_COLORS.fallenOverlay &&
          fill.x === card.portraitX &&
          fill.y === card.startY + card.portraitYOffset,
      ),
    ).toBe(false);
    expect(alive.lines).toHaveLength(0);

    const fallen = await renderBattle({
      rngState: 1,
      flags: {},
      heroes: [hero('gleb', { hp: 0 })],
      enemies: [enemy('a')],
    });
    const fallenPortrait = fallen.images.find((image) => image.key === 'portraits');
    expect(fallenPortrait).toBeDefined();
    const overlay = fallen.allFills.find(
      (fill) =>
        fill.color === BATTLE_COLORS.fallenOverlay &&
        fill.x === card.portraitX &&
        fill.y === card.startY + card.portraitYOffset,
    );
    expect(overlay).toMatchObject({
      x: card.portraitX,
      y: card.startY + card.portraitYOffset,
      w: card.portraitSize,
      h: card.portraitSize,
      alpha: DEATH_ANIMATION.fallenOverlayAlpha,
    });
    expect(fallen.lines).toHaveLength(card.crack.segments.length);
    for (const line of fallen.lines) {
      expect(line.color).toBe(BATTLE_COLORS.crack);
      expect(line.lineWidth).toBe(card.crack.lineWidth);
    }
  });
});

describe('BattleScene thermal_lamp weakness highlight (#78)', () => {
  const ruI18n = JSON.parse(
    readFileSync(path.resolve('public/i18n/ru.json'), 'utf8'),
  ) as I18nTree;
  const lamp = {
    id: 'thermal_lamp',
    kind: 'none' as const,
    power: 0,
    consume: false,
    source: 'unique' as const,
    passive: { revealsWeakness: true },
  };
  const lampSpare = {
    id: 'thermal_lamp_spare',
    kind: 'none' as const,
    power: 0,
    consume: false,
    source: 'bag' as const,
  };
  const kit = {
    id: 'restorer_kit',
    kind: 'none' as const,
    power: 0,
    consume: false,
    source: 'slot' as const,
    passive: { kitWeakBonus: 4, opensSeams: true },
  };
  const flash = {
    id: 'flash_camera',
    kind: 'flash' as const,
    power: 0,
    consume: false,
    source: 'slot' as const,
  };
  const ragDoll: EngineEnemy = { ...enemy('rag_doll'), kitWeak: true, prayImmune: true };
  const moldRat: EngineEnemy = { ...enemy('mold_rat'), prayImmune: true };

  it('shows the weakness label in the target plate only with thermal_lamp', async () => {
    const withLamp = await renderBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [hero('gleb', { items: [lamp, kit] })],
        enemies: [ragDoll],
      },
      [],
      ruI18n,
    );
    const label = withLamp.texts.find((entry) => entry.text.includes('Уязвимости:'));
    expect(label?.text).toBe('Уязвимости: швы');
    expect(label?.color).toBe(TEAL);
    expect(label?.size).toBe(BATTLE_FONTS.small);
    expect(label?.y).toBe(L.targetPlate.textY);

    const withoutLamp = await renderBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [hero('gleb', { items: [kit] })],
        enemies: [ragDoll],
      },
      [],
      ruI18n,
    );
    expect(withoutLamp.texts.some((entry) => entry.text.includes('Уязвимости:'))).toBe(false);

    const withSpare = await renderBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [hero('gleb', { items: [lampSpare, kit] })],
        enemies: [ragDoll],
      },
      [],
      ruI18n,
    );
    expect(withSpare.texts.some((entry) => entry.text.includes('Уязвимости:'))).toBe(false);
  });

  it('does not highlight a target with nothing exploitable (mold_rat)', async () => {
    const render = await renderBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [hero('gleb', { items: [lamp, kit, flash] })],
        enemies: [moldRat],
      },
      [],
      ruI18n,
    );
    expect(render.texts.some((entry) => entry.text.includes('Уязвимости:'))).toBe(false);
  });

  it('marks items effective against the current target in the item menu when the lamp is active', async () => {
    const render = await renderBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [hero('gleb', { items: [lamp, kit, flash] })],
        enemies: [ragDoll],
      },
      ['ArrowDown', 'Enter'],
      ruI18n,
    );
    const effective = render.texts.filter((entry) => entry.text.includes('эффективно'));
    expect(effective.some((entry) => entry.text.includes('Набор реставратора'))).toBe(true);
    expect(effective.some((entry) => entry.text.includes('Фотоаппарат'))).toBe(false);
    expect(effective.every((entry) => entry.color === TEAL || entry.color === GOLD)).toBe(true);

    const withoutLamp = await renderBattle(
      {
        rngState: 1,
        flags: {},
        heroes: [hero('gleb', { items: [kit, flash] })],
        enemies: [ragDoll],
      },
      ['ArrowDown', 'Enter'],
      ruI18n,
    );
    expect(withoutLamp.texts.some((entry) => entry.text.includes('эффективно'))).toBe(false);
  });
});

interface QteHarness {
  scene: QTEScene;
  session: Session;
  texts: TextRecord[];
  zones: ZoneRecord[];
  graphicsLogs: GraphicsLog[];
  delayed: Array<{ delay: number; callback: () => void }>;
  background: string[];
}

async function createQte(): Promise<QteHarness> {
  const texts: TextRecord[] = [];
  const zones: ZoneRecord[] = [];
  const graphicsLogs: GraphicsLog[] = [];
  const delayed: Array<{ delay: number; callback: () => void }> = [];
  const background: string[] = [];
  const db = await content();
  const audio = new AudioBus();
  const session = new Session(fakeGame(), db, db.i18n, audio, new InputAdapter());
  session.mode = 'qte';
  session.qteSpec = { id: 'qte_plaster', keys: ['Space', 'Enter'], windowMs: 1500 };
  const hint = {
    id: 'ui_tut_qte',
    textKey: 'hint.ui_tut_qte',
    text: session.text('hint.ui_tut_qte'),
    acked: false,
  };
  session.peekHint = () => hint;
  session.ackHint = () => undefined;
  const scene = new QTEScene();
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: (color: string) => void } };
    registry: { get: (key: string) => unknown };
    events: { once: () => void };
    add: {
      text: (x: number, y: number, value: string, style?: TextStyle) => TextNode;
      graphics: () => Node;
      zone: (x: number, y: number, w: number, h: number) => Node;
    };
    time: { delayedCall: (delay: number, callback: () => void) => void };
    scene: { isActive: () => boolean; stop: () => void };
  };
  host.cameras = {
    main: {
      setBackgroundColor: (color) => {
        background.push(color);
      },
    },
  };
  host.registry = {
    get: (key) => (key === 'session' ? session : key === 'audio' ? audio : undefined),
  };
  host.events = { once: () => undefined };
  host.add = {
    text: (x, y, value, style) => {
      const record: TextRecord = {
        x,
        y,
        text: value,
        color: style?.color ?? '',
        size: Number.parseInt(style?.fontSize ?? '0', 10),
        width: style?.wordWrap?.width ?? null,
        originX: null,
        originY: null,
        depth: null,
      };
      texts.push(record);
      return textNode(record, x, y, value);
    },
    graphics: () => {
      const log: GraphicsLog = { fills: [], strokes: [], lines: [] };
      graphicsLogs.push(log);
      return graphicsNode(log);
    },
    zone: (x, y, w, h) => {
      zones.push({ x, y, w, h });
      return baseNode();
    },
  };
  host.time = {
    delayedCall: (delay, callback) => {
      delayed.push({ delay, callback });
    },
  };
  host.scene = { isActive: () => true, stop: () => undefined };
  scene.create();
  return { scene, session, texts, zones, graphicsLogs, delayed, background };
}

describe('QTE screen rendering and update (#49)', () => {
  it('draws QTE panel, title, instruction, keys, press zone and hint at ×4 sizes', async () => {
    const harness = await createQte();
    try {
      const panelW = SCREEN_W - Q.panel.horizontalInset;
      const panelX = (SCREEN_W - panelW) / 2;
      const contentW = panelW - Q.panel.paddingX * 2;
      expect(harness.background).toContain(QTE_COLORS.backdropCss);
      const layer = harness.graphicsLogs[0];
      expect(layer).toBeDefined();
      expect(hasFill(layer?.fills ?? [], 0, 0, SCREEN_W, SCREEN_H)).toBe(true);
      expect(hasFill(layer?.fills ?? [], panelX, Q.panel.y, panelW, Q.panel.height)).toBe(true);

      const title = harness.texts.find(
        (entry) => entry.x === panelX + Q.panel.paddingX && entry.y === Q.title.y,
      );
      expect(title?.size).toBe(Q.title.size);
      expect(title?.width).toBe(contentW);
      const instruction = harness.texts.find(
        (entry) => entry.x === panelX + Q.panel.paddingX && entry.y === Q.instruction.y,
      );
      expect(instruction?.size).toBe(Q.instruction.size);
      expect(instruction?.width).toBe(contentW);
      const keys = harness.texts.find(
        (entry) => entry.x === panelX + Q.keys.xOffset && entry.y === Q.keys.y,
      );
      expect(keys?.size).toBe(Q.keys.size);
      expect(keys?.depth).toBe(Q.keys.depth);
      const press = harness.texts.find(
        (entry) => entry.x === Q.press.x && entry.y === Q.press.y,
      );
      expect(press?.size).toBe(Q.press.size);
      expect(press?.originX).toBe(0.5);
      expect(press?.originY).toBe(0);
      const hint = harness.texts.find(
        (entry) => entry.x === panelX + Q.panel.paddingX && entry.y === Q.hint.y,
      );
      expect(hint?.size).toBe(Q.hint.size);
      expect(hint?.width).toBe(contentW);
      expect(hint?.text).toBe(harness.session.text('hint.ui_tut_qte'));

      expect(harness.zones).toHaveLength(1);
      expect(harness.zones[0]).toEqual({
        x: SCREEN_W / 2 - Q.press.zoneOffsetX,
        y: Q.press.zoneY,
        w: Q.press.zoneWidth,
        h: Q.press.zoneHeight,
      });
    } finally {
      harness.session.destroy();
    }
  });

  it('updates the QTE bar and timer, then renders the finish banner at ×4 coordinates', async () => {
    const harness = await createQte();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      const update = () => (harness.scene as unknown as { update: () => void }).update();
      const panelW = SCREEN_W - Q.panel.horizontalInset;
      const panelX = (SCREEN_W - panelW) / 2;
      const timerX = SCREEN_W - panelX - Q.timer.rightInset;

      update();
      const timers = harness.texts.filter(
        (entry) => entry.x === timerX && entry.y === Q.timer.y,
      );
      expect(timers).toHaveLength(1);
      const timer = timers[0];
      expect(timer?.size).toBe(Q.timer.size);
      expect(timer?.originX).toBe(1);
      expect(timer?.originY).toBe(0);
      expect(timer?.text).toBe(harness.session.text('qte.time_left', { sec: '1,5' }));

      const barLog = harness.graphicsLogs[1];
      expect(barLog).toBeDefined();
      expect(
        hasFill(
          barLog?.fills ?? [],
          panelX + Q.panel.paddingX,
          Q.bar.y,
          panelW - Q.bar.rightInset,
          Q.bar.height,
        ),
      ).toBe(true);

      now.mockReturnValue(1200);
      update();
      expect(timer?.text).toBe(harness.session.text('qte.time_left', { sec: '1,3' }));
      expect(
        harness.texts.filter((entry) => entry.x === timerX && entry.y === Q.timer.y),
      ).toHaveLength(1);

      harness.session.handleKey('Space');
      const banner = harness.texts.find(
        (entry) => entry.x === Q.banner.x && entry.y === Q.banner.y,
      );
      expect(banner?.size).toBe(Q.banner.size);
      expect(banner?.color).toBe(GOLD);
      expect(banner?.originX).toBe(0.5);
      expect(banner?.originY).toBe(0);
      expect(banner?.text).toBe(harness.session.text('qte.success'));
      expect(harness.delayed).toHaveLength(1);
      expect(harness.delayed[0]?.delay).toBe(Q.completionDelayMs);
    } finally {
      now.mockRestore();
      harness.session.destroy();
    }
  });

  it('switches the QTE bar to the low-time colour below the lowRatio threshold', async () => {
    const harness = await createQte();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      const update = () => (harness.scene as unknown as { update: () => void }).update();
      const barLog = harness.graphicsLogs[1];
      expect(barLog).toBeDefined();
      update();
      expect(barLog?.fills.at(-1)?.color).toBe(QTE_COLORS.bar);

      const windowMs = harness.session.qteSpec?.windowMs ?? 0;
      now.mockReturnValue(1000 + windowMs * (1 - Q.bar.lowRatio / 2));
      update();
      expect(barLog?.fills.at(-1)?.color).toBe(QTE_COLORS.lowBar);
    } finally {
      now.mockRestore();
      harness.session.destroy();
    }
  });

  it('auto-fails the QTE when the timer reaches zero', async () => {
    const harness = await createQte();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const completed: boolean[] = [];
    harness.session.completeQte = (ok: boolean) => {
      completed.push(ok);
    };
    try {
      const update = () => (harness.scene as unknown as { update: () => void }).update();
      update();
      const windowMs = harness.session.qteSpec?.windowMs ?? 0;
      now.mockReturnValue(1000 + windowMs);
      update();
      const banner = harness.texts.find(
        (entry) => entry.x === Q.banner.x && entry.y === Q.banner.y,
      );
      expect(banner?.text).toBe(harness.session.text('qte.failure'));
      expect(banner?.color).toBe(DANGER);
      expect(harness.delayed).toHaveLength(1);
      harness.delayed[0]?.callback();
      expect(completed).toEqual([false]);
    } finally {
      now.mockRestore();
      harness.session.destroy();
    }
  });

  it('stops the QTE scene and clears qteKey when create runs without a spec', async () => {
    const db = await content();
    const session = new Session(fakeGame(), db, db.i18n, new AudioBus(), new InputAdapter());
    session.mode = 'qte';
    session.qteSpec = null;
    session.qteKey = () => undefined;
    const scene = new QTEScene();
    const stop = vi.fn();
    const host = scene as unknown as {
      cameras: { main: { setBackgroundColor: (color: string) => void } };
      registry: { get: (key: string) => unknown };
      scene: { stop: () => void };
    };
    host.cameras = { main: { setBackgroundColor: () => undefined } };
    host.registry = { get: (key) => (key === 'session' ? session : undefined) };
    host.scene = { stop };
    try {
      scene.create();
      expect(stop).toHaveBeenCalledTimes(1);
      expect(session.qteKey).toBeNull();
    } finally {
      session.destroy();
    }
  });
});
