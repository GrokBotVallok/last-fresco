import { SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * Battle screen geometry at the screen layer scale (#49, plan-х16.md «Экран, ×4»).
 * Base 480×270 coordinates are multiplied by SCREEN_SCALE (×4) so the battle
 * fills the 1920×1080 canvas and enemy artwork is 256×256 (boss 320×320).
 */
const px = (base: number): number => base * SCREEN_SCALE;

/** On-screen enemy sprite size: base 64×64 → 256×256 (plan-х16.md table, #49). */
export const ENEMY_DISPLAY_SIZE = px(64);
/** On-screen boss sprite size: base 80×80 → 320×320 (plan-х16.md table, #49). */
export const BOSS_DISPLAY_SIZE = px(80);
/** Horizontal step between enemy slots: base 80 → 320 (plan-х16.md table, #49). */
export const ENEMY_SPACING = px(80);

/** Font sizes: 480×270 base 8/9/10/12 px from план-х16.md «Экран, ×4» → 32/36/40/48 (#49). */
export const BATTLE_FONTS = {
  small: px(8),
  log: px(9),
  command: px(10),
  overTitle: px(12),
} as const;

/** Prototype 480×270 BattleScene palette (colors are not scaled, #49); CSS matches camera clear colour. */
export const BATTLE_COLORS = {
  backdrop: 0x0e1116,
  backdropCss: '#0e1116',
  strip: 0x1c232b,
  plate: 0x1c232b,
  log: 0x0e1116,
  menu: 0x1c232b,
  over: 0x1c232b,
  target: 0xd9b36a,
  contrastFocus: 0xe2b14a,
  /** Fog wash over the enemy row while `fog` is active (FULL-DESIGN §6.2). */
  fogWash: 0x3f5e73,
  /** Layers-block status uses danger plus the text label, never colour alone. */
  layersBlock: 0xe07060,
  enemyHp: 0xd9433a,
  heroHp: 0x9aa394,
  heroHpDead: 0x5a4038,
  /** Gray veil over a fallen hero portrait (03 §4.10, #32). */
  fallenOverlay: 0x9aa394,
  /** Crack line over a fallen hero portrait (03 §4.10, #32). */
  crack: 0x0e1116,
} as const;

/** Panel/overlay opacity values kept from the 480×270 BattleScene prototype (#49). */
export const BATTLE_ALPHA = {
  opaque: 1,
  strip: 0.9,
  plate: 0.85,
  log: 0.94,
  menu: 0.96,
  over: 0.98,
  targetLine: 1,
  contrastFocus: 0.9,
  deadEnemy: 0.25,
  fogWash: 0.42,
  fogWashReduced: 0.18,
} as const;

/**
 * Battle animation and autoplay timings (ms) kept unchanged from the 480×270
 * prototype BattleScene: shake 80, flash 60, anim ack 460, auto delays 20–40 (#49).
 */
export const BATTLE_TIMING = {
  shakeMs: 80,
  shakeIntensity: 0.006,
  flashMs: 60,
  flashDepth: 800,
  autoAckMs: 30,
  animAckMs: 460,
  overResolveMs: 40,
  autoActMs: 20,
} as const;

/** Battle gameplay tuning constants from the prototype (auto-play) and log tail size (#49). */
export const BATTLE_RULES = {
  logTail: 2,
  autoHealRatio: 0.62,
  autoPrayRatio: 0.85,
} as const;

/**
 * BattleScene layout from план-х16.md «Экран, ×4» (#49): every coordinate and
 * panel dimension below is a 480×270 base value multiplied by SCREEN_SCALE (×4),
 * laid out to stay inside the 1920×1080 canvas.
 */
export const BATTLE_LAYOUT = {
  /** Turn order strip: base y 0, height 20, text at (6,5), step 54, width 52 → ×4. */
  turnStrip: {
    x: 0,
    y: 0,
    width: SCREEN_W,
    height: px(20),
    textX: px(6),
    textY: px(5),
    stepX: px(54),
    textWidth: px(52),
  },
  /** Target plate: base y 20, height 20, text at (8,25), status width 240 → ×4. */
  targetPlate: {
    x: 0,
    y: px(20),
    width: SCREEN_W,
    height: px(20),
    textX: px(8),
    textY: px(25),
    statusGap: px(10),
    statusWidth: px(240),
    hudY: px(25),
  },
  /** Fog / phase / layers strip under the target plate. */
  fullHud: {
    x: px(8),
    y: px(40),
    size: px(8),
    width: SCREEN_W - px(16),
  },
  /** Enemy row: base ground y 122, 256/320 sprites, 320 step, HP bar 44×4 at y 138 → ×4. */
  enemy: {
    centerX: SCREEN_W / 2,
    spacing: ENEMY_SPACING,
    groundY: px(122),
    nameY: px(126),
    hpBarOffsetX: px(22),
    hpBarY: px(138),
    hpBarWidth: px(44),
    hpBarHeight: px(4),
    targetFramePad: px(2),
    targetFrameLine: px(1),
  },
  /** Battle log panel: base (8,146) 286×42, text at (14,151), step 14 → ×4. */
  log: {
    x: px(8),
    y: px(146),
    width: px(286),
    height: px(42),
    textX: px(14),
    textY: px(151),
    lineStep: px(14),
    textWidth: px(274),
    hintY: px(174),
    yourY: px(192),
  },
  /** Hero cards: base start y 204, step 17, name 52, HP bar (84, +3) 60×4, status width 92 → ×4. */
  heroCard: {
    startY: px(204),
    stepY: px(17),
    /** Hero card portrait: 14×14 base → 56×56 px, fits the 68 px card row (#32). */
    portraitX: px(8),
    portraitYOffset: px(0),
    portraitSize: px(14),
    nameX: px(26),
    nameWidth: px(52),
    hpBarX: px(84),
    hpBarOffsetY: px(3),
    hpBarWidth: px(60),
    hpBarHeight: px(4),
    hpTextX: px(150),
    statusX: px(200),
    statusWidth: px(92),
    /** Crack polyline over a fallen portrait; coordinates are fractions of `portraitSize`. */
    crack: {
      lineWidth: px(1),
      segments: [
        { x1: 0.25, y1: 0.05, x2: 0.55, y2: 0.45 },
        { x1: 0.55, y1: 0.45, x2: 0.38, y2: 0.72 },
        { x1: 0.55, y1: 0.45, x2: 0.8, y2: 0.62 },
      ],
    },
  },
  /** Battle-over panel: base (140,160) SCREEN_W−280 × 74, title/confirm at x 156 → ×4. */
  over: {
    x: px(140),
    y: px(160),
    width: SCREEN_W - px(280),
    height: px(74),
    titleX: px(156),
    titleY: px(172),
    titleWidth: SCREEN_W - px(312),
    confirmX: px(156),
    confirmY: px(206),
  },
  /** Command/item panel: base (300,146) 172×116, rows 14/20 high, 7 visible items → ×4. */
  menu: {
    x: px(300),
    y: px(146),
    width: px(172),
    height: px(116),
    listTextX: px(312),
    listStartY: px(150),
    listStepY: px(14),
    listTextWidth: px(154),
    listZoneX: px(304),
    listZoneWidth: px(160),
    listZoneHeight: px(14),
    visibleItems: 7,
    commandStartY: px(156),
    commandStepY: px(20),
    focusX: px(306),
    focusYOffset: px(-1),
    focusWidth: px(158),
    focusHeight: px(16),
    focusLine: px(2),
    commandZoneX: px(304),
    commandZoneWidth: px(160),
    commandZoneHeight: px(18),
  },
} as const;
