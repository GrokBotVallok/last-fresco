import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../core/constants';

/**
 * Modal screen geometry at the screen layer scale (#52, план-х16.md «Экран, ×4»).
 * Base 480×270 coordinates and font sizes are multiplied by SCREEN_SCALE (×4)
 * so that Map, Journal, Group, Inventory, Save, Pause, Settings and the shared
 * toast overlay fit the 1920×1080 canvas. The base numbers below are the only
 * literals; scenes read everything through these named fields.
 *
 * Field naming contract: absolute positions use `x`/`y` (or `panelX`/`panelY`);
 * fields named `*Right`/`right` are insets from the right screen edge and must
 * be subtracted from SCREEN_W by the scene (e.g. `SCREEN_W - L.close.right`).
 */
const px = (base: number): number => base * SCREEN_SCALE;

/** Toast width from 03 §3.4: min(480 − 160, 300) base → min(1280, 1200) = 1200 px ×4. */
const TOAST_WIDTH = Math.min(SCREEN_W - px(160), px(300));

/** Shared toast strip drawn by `toastOverlay` on modal screens (03 §3.4). */
export const TOAST_LAYOUT = {
  x: (SCREEN_W - TOAST_WIDTH) / 2,
  y: px(30), // old toast top 30 → 120
  width: TOAST_WIDTH,
  height: px(20), // old toast height 20 → 80
  alpha: 0.95,
  textX: SCREEN_W / 2,
  textY: px(30) + px(5), // 5 px inner offset under the strip top
  textWidth: TOAST_WIDTH - px(8), // 4 px padding each side
  textSize: px(9), // old toast font 9 → 36
} as const;

/**
 * Map screen (plan.json 300×200 drawn into a ×4 area, so the plan scale doubles ×4 too).
 * Insets and room/marker steps are the old 480×270 map-screen literals ×4.
 */
export const MAP_LAYOUT = {
  backdropAlpha: 0.72,
  panel: {
    x: px(12), // 480-space outer panel inset 12
    y: px(10), // 480-space outer panel inset 10
    width: SCREEN_W - px(24),
    height: SCREEN_H - px(20),
    alpha: 0.98,
  },
  title: { x: SCREEN_W / 2, y: px(16), size: px(14) },
  /** Plan area inside the panel: x 24, y 34, h 186 in the 480×270 base (w = 480 − 48). */
  area: { x: px(24), y: px(34), width: SCREEN_W - px(48), height: px(186) },
  links: { width: px(1), alpha: 0.8 },
  room: {
    borderWidth: px(1),
    currentBorderWidth: px(2),
    unknownBorderAlpha: 0.9,
    fillAlpha: 0.9,
    labelOffsetY: px(5),
    labelSize: px(8),
    /** Smaller labels when the full 22-room plan is drawn into the same map area. */
    labelSizeDense: px(6),
    denseRoomCount: 12,
    labelMinWidth: px(40),
    labelPadX: px(4),
    unknownSize: px(10),
  },
  marker: {
    startX: px(8), // first marker offset inside a room rect
    stepX: px(11), // marker spacing along the room's bottom edge
    bottomInset: px(8),
    radius: px(3),
    labelSize: px(8),
  },
  fog: {
    alpha: 0.55,
    borderWidth: px(1),
    borderAlpha: 0.8,
    labelOffsetY: px(6),
    labelSize: px(8),
    unknownSize: px(10),
  },
  /** "Карта врёт" (T5, DESIGN.md §2.3): dashed false links and unit-bounded position shifts. */
  lie: {
    lineWidth: px(1),
    dash: px(2),
    gap: px(2),
    alpha: 0.9,
    glyphSize: px(10),
    maxShiftX: px(10),
    maxShiftY: px(8),
  },
  /** One-off highlight of true links after a room was first seen on the map. */
  truth: { lineWidth: px(2), alpha: 0.9 },
  legend: { x: px(24), y: SCREEN_H - px(36), size: px(8), width: SCREEN_W - px(48) },
  /** Right-aligned label inset from the right edge; scene uses SCREEN_W - right. */
  close: { right: px(24), y: SCREEN_H - px(36), size: px(8) },
  closeZone: {
    x: SCREEN_W - px(130),
    y: SCREEN_H - px(40),
    width: px(118),
    height: px(18),
  },
} as const;

/** Journal screen: tabs, list and document preview (base 480×270 values ×4). */
export const JOURNAL_LAYOUT = {
  /** Index of the cassettes tab. Prototype content keeps it as a stub; full content activates it. */
  stubTab: 2,
  cassetteTab: 2,
  backdropAlpha: 0.85,
  panel: {
    x: px(10),
    y: px(8),
    width: SCREEN_W - px(20),
    height: SCREEN_H - px(16),
    alpha: 0.98,
  },
  title: { x: px(20), y: px(14), size: px(14) },
  /** Right insets from the 480×270 header (20 px); scenes subtract from SCREEN_W. */
  truth: { right: px(20), y: px(14), size: px(8) },
  truthFull: { right: px(20), y: px(24), size: px(8) },
  tabs: {
    startX: px(20),
    stepX: px(120), // tab pitch from the old 120 px tab strip
    textY: px(46),
    size: px(9),
    width: px(112),
    zoneY: px(42),
    zoneWidth: px(116),
    zoneHeight: px(18),
  },
  divider: { x1: px(20), x2: SCREEN_W - px(20), y: px(60), width: px(1), alpha: 0.8 },
  stub: { x: SCREEN_W / 2, y: px(116), size: px(10), width: px(360) },
  list: {
    startY: px(72),
    stepY: px(22), // one journal entry per 22 px row in the 480×270 layout
    textX: px(24),
    size: px(10),
    width: px(196),
    zoneX: px(20),
    zonePadY: px(2),
    zoneWidth: px(204),
    zoneHeight: px(20),
  },
  detail: {
    panelX: px(232), // right preview column starts at 232 in the old layout
    panelY: px(68),
    panelWidth: SCREEN_W - px(252), // 232 left + 252 right inset
    panelHeight: px(164),
    panelAlpha: 0.95,
    imageX: px(240),
    imageY: px(74),
    /** Note preview: old 64×80 display size ×4. */
    noteImageWidth: px(64),
    noteImageHeight: px(80),
    /** Fresco preview: old 112×63 display size ×4. */
    frescoImageWidth: px(112),
    frescoImageHeight: px(63),
    noteTextOffsetX: px(74), // note text starts 74 px right of the preview image
    metaSize: px(8),
    titleSize: px(9),
    noteTitleWidth: SCREEN_W - px(252) - px(86),
    truthOffsetY: px(28),
    foundOffsetY: px(42),
    frescoTitleOffsetY: px(72),
    frescoTitleWidth: SCREEN_W - px(260),
    frescoTruthOffsetY: px(96),
    /** Cassette cover preview uses the note 64×80 box. */
    cassetteImageWidth: px(64),
    cassetteImageHeight: px(80),
    cassetteTitleOffsetY: px(8),
    cassetteBodyOffsetY: px(36),
    cassetteBodyWidth: SCREEN_W - px(252) - px(86),
    listenRight: px(24),
    listenY: px(206),
    listenSize: px(10),
    listenZoneX: SCREEN_W - px(140),
    listenZoneY: px(202),
    listenZoneWidth: px(122),
    listenZoneHeight: px(20),
    /** "Open" label is right-aligned 24 px from the screen edge. */
    openRight: px(24),
    openY: px(206),
    openSize: px(10),
    openZoneX: SCREEN_W - px(100),
    openZoneY: px(202),
    openZoneWidth: px(82),
    openZoneHeight: px(20),
  },
  footer: {
    hintX: px(20),
    y: SCREEN_H - px(24),
    hintSize: px(8),
    hintWidth: px(330),
    /** Right-aligned close label inset (20 px), subtracted from SCREEN_W in the scene. */
    closeRight: px(20),
    closeSize: px(9),
    closeZoneX: SCREEN_W - px(100),
    closeZoneY: SCREEN_H - px(28),
    closeZoneWidth: px(84),
    closeZoneHeight: px(18),
  },
} as const;

/** Group management screen: group cards, hero rows, losses and action list (base 480×270 ×4). */
export const GROUP_LAYOUT = {
  backdropAlpha: 0.86,
  panel: {
    x: px(10),
    y: px(8),
    width: SCREEN_W - px(20),
    height: SCREEN_H - px(16),
    alpha: 0.98,
  },
  title: { x: px(20), y: px(14), size: px(14) },
  cards: {
    singleWidth: px(300), // one group card: old 300 px (centered) → 1200
    pairWidth: px(220), // two group cards: old 220 px each → 880
    pairStartX: px(18), // two-card row starts 18 px from the left inset → 72
    gap: px(8), // 8 px between paired cards → 32
    y: px(36),
    height: px(126),
    fillAlpha: 0.92,
    activeBorderWidth: px(2),
    labelOffsetX: px(8),
    labelOffsetY: px(6),
    labelSize: px(10),
    activeSize: px(8),
    roomOffsetY: px(18),
    roomSize: px(8),
    heroesOffsetY: px(30),
  },
  heroRow: {
    stepY: px(30), // one hero row per 30 px in the old card
    focusPadX: px(4),
    focusPadY: px(2),
    focusHeight: px(27),
    focusAlpha: 0.9,
    portraitOffsetX: px(8),
    /** Hero row portrait: old 18×24 display size ×4 → 72×96. */
    portraitWidth: px(18),
    portraitHeight: px(24),
    disabledAlpha: 0.5,
    textOffsetX: px(30),
    nameSize: px(9),
    nameWidth: px(110),
    hpOffsetY: px(11),
    hpSize: px(8),
    hpWidthTrim: px(40),
    zonePadX: px(4),
    zonePadY: px(2),
    zoneHeight: px(27),
  },
  losses: {
    y: px(170),
    titleX: px(20),
    titleSize: px(9),
    startX: px(22),
    stepX: px(90), // one fallen-hero slot per 90 px horizontally
    portraitOffsetY: px(14),
    /** Fallen hero portrait: old 16×20 display size ×4 → 64×80. */
    portraitWidth: px(16),
    portraitHeight: px(20),
    portraitAlpha: 0.45,
    cross: { padX: px(2), y1: px(16), x2: px(14), y2: px(30), width: px(1), alpha: 0.8 },
    nameOffsetX: px(20),
    nameOffsetY: px(18),
    nameSize: px(8),
    nameWidth: px(68),
  },
  actions: {
    count: 5,
    startY: px(198),
    stepY: px(13), // action rows every 13 px in the old menu → 52
    focusX: px(20),
    focusPadY: px(1),
    focusWidth: px(210),
    focusHeight: px(13),
    focusAlpha: 0.9,
    textX: px(24),
    textSize: px(8),
    textWidth: px(200),
  },
  selection: { x: px(238), y: px(198), size: px(8), width: SCREEN_W - px(258) },
  differentRooms: { x: px(238), y: px(216), size: px(8), width: SCREEN_W - px(258) },
  hint: { x: px(238), y: px(232), size: px(8), width: SCREEN_W - px(258) },
  /** Right-aligned close hint inset (20 px); scene subtracts from SCREEN_W. */
  closeHint: { right: px(20), y: SCREEN_H - px(20), size: px(8) },
  confirmMerge: {
    panelX: px(90),
    panelY: px(94),
    panelWidth: SCREEN_W - px(180),
    panelHeight: px(82),
    panelAlpha: 0.99,
    textX: px(104),
    textY: px(106),
    textSize: px(9),
    textWidth: SCREEN_W - px(208),
    confirmY: px(138),
    cancelY: px(156),
    buttonSize: px(10),
    zoneOffsetX: px(60),
    zoneOffsetY: px(4),
    zoneWidth: px(120),
    zoneHeight: px(16),
  },
} as const;

/**
 * Inventory screen: three-column layout (hero portrait, hero info, item rows).
 * Item icons are shown at 64×64 (px(16), план-х16.md «Экран, ×4 → Иконки», #59);
 * item rows step by 64 px so three 64 px icons fit beside the 128×160 portrait.
 */
export const INVENTORY_LAYOUT = {
  backdropAlpha: 0.85,
  panel: {
    x: px(10),
    y: px(8),
    width: SCREEN_W - px(20),
    height: SCREEN_H - px(16),
    alpha: 0.98,
  },
  title: { x: px(20), y: px(14), size: px(14) },
  tabs: {
    startX: px(20),
    stepX: px(136), // tab pitch from the old 136 px tab width
    textY: px(34),
    size: px(10),
    width: px(130),
    zoneY: px(31),
    zoneHeight: px(16),
  },
  divider: { x1: px(20), x2: SCREEN_W - px(20), y: px(48), width: px(1), alpha: 0.8 },
  /** Left list panel: x 16, y 52, 216×188 in the 480×270 base. */
  leftPanel: { x: px(16), y: px(52), width: px(216), height: px(188), alpha: 0.9 },
  /** Right detail panel: x 238, width 480 − 254 = 226 in the 480×270 base. */
  rightPanel: { x: px(238), y: px(52), width: SCREEN_W - px(254), height: px(188), alpha: 0.9 },
  heroCard: {
    startY: px(56),
    stepY: px(60), // one hero card per 60 px in the old panel → 240
    portraitX: px(22),
    /** Hero portrait: old 32×40 display size ×4 → 128×160. */
    portraitWidth: px(32),
    portraitHeight: px(40),
    nameX: px(58),
    nameSize: px(9),
    nameWidth: px(72),
    hpOffsetY: px(11),
    hpSize: px(8),
    rowIconX: px(130), // item column starts right of portrait + name column
    rowIconSize: px(16), // 64×64 display size (#59)
    rowLabelX: px(148),
    rowLabelOffsetY: px(4),
    rowStepY: px(16), // matches the 64 px icon height
    rowLabelSize: px(8),
    rowLabelWidth: px(78),
    rowZonePadX: px(2),
    rowZoneWidth: px(96),
    rowZoneHeight: px(16),
  },
  bag: {
    emptyX: px(124), // horizontal centre of the 216-wide left panel
    emptyY: px(130),
    emptySize: px(10),
    emptyWidth: px(190),
    startX: px(24),
    startY: px(64),
    columns: 6,
    stepX: px(34), // bag grid cell pitch: 34 px horizontally, 30 px vertically old
    stepY: px(30),
    iconSize: px(16), // 64×64 display size (#59)
    selectPad: px(2), // selection frame sits 2 px (×4) outside the icon
    selectSize: px(20), // 20×20 old cell frame → 80×80
    selectLine: px(1),
  },
  detail: {
    iconX: px(246),
    iconY: px(60),
    iconSize: px(16), // 64×64 display size (#59)
    nameX: px(268), // 6 px gap after the 64 px detail icon
    nameY: px(60),
    nameSize: px(10),
    nameWidth: px(190), // right panel inner width from 268 to the right inset
    descX: px(246),
    descY: px(98),
    metaSize: px(8),
    metaWidth: SCREEN_W - px(270),
    whereY: px(166),
    availableY: px(180),
    applyX: px(246),
    applyY: px(202),
    applySize: px(9),
    applyZoneX: px(240),
    applyZoneY: px(198),
    applyZoneWidth: px(100),
    applyZoneHeight: px(18),
  },
  targeting: {
    panelX: px(238),
    panelY: px(110),
    panelWidth: SCREEN_W - px(254),
    panelHeight: px(120),
    panelAlpha: 0.99,
    titleX: px(246),
    titleY: px(116),
    titleSize: px(9),
    startY: px(134),
    stepY: px(16), // one target row per 16 px → 64
    size: px(8),
    zoneX: px(242),
    zonePadY: px(2),
    zoneWidth: SCREEN_W - px(266),
    zoneHeight: px(15),
  },
  footer: { x: SCREEN_W / 2, y: SCREEN_H - px(22), size: px(8) },
} as const;

/** Save screen: three slots, close row and status note (base 480×270 ×4). */
export const SAVE_LAYOUT = {
  backdropAlpha: 0.72,
  panel: {
    x: px(60), // old 60 px side inset → 240
    y: px(24),
    width: SCREEN_W - px(120),
    height: SCREEN_H - px(48),
    alpha: 0.98,
  },
  title: { x: SCREEN_W / 2, y: px(34), size: px(14) },
  slots: {
    count: 3,
    startY: px(64),
    stepY: px(40), // one save slot per 40 px vertically → 160
    panelX: px(78),
    panelWidth: SCREEN_W - px(156),
    panelHeight: px(32),
    panelAlpha: 0.95,
    labelX: px(88),
    labelOffsetY: px(5),
    labelSize: px(9),
    /** Shortened from old 480−200 to leave room for the right-aligned action label. */
    labelWidth: SCREEN_W - px(240),
    /** Right-aligned "save" action inset from the right edge; scene subtracts it. */
    actionRight: px(90),
    actionOffsetY: px(10),
    actionSize: px(9),
    overwriteOffsetY: px(19),
    overwriteSize: px(8),
  },
  close: {
    rowIndex: 3, // close row sits right after the three slots
    labelOffsetY: px(8),
    labelSize: px(10),
    zoneOffsetX: px(80),
    zoneWidth: px(160),
    zoneHeight: px(24),
  },
  /** Status note sits above the footer hint so two wrapped lines fit the panel. */
  note: { x: SCREEN_W / 2, y: px(210), size: px(8), width: SCREEN_W - px(160) },
  hint: { x: SCREEN_W / 2, y: SCREEN_H - px(34), size: px(8) },
} as const;

/** Pause screen: root menu, controls reference and to-title confirmation (base 480×270 ×4). */
export const PAUSE_LAYOUT = {
  backdropAlpha: 0.72,
  /** Centered 280×214 panel at x 100, y 26 in the old 480×270 layout. */
  panel: { x: px(100), y: px(26), width: px(280), height: px(214), alpha: 0.98 },
  title: { x: SCREEN_W / 2, y: px(36), size: px(14) },
  controls: { startY: px(62), stepY: px(12), textX: px(118), size: px(8), width: px(244) },
  confirm: { x: px(118), y: px(70), size: px(9), width: px(244) },
  root: {
    startY: px(64),
    stepY: px(22), // one root menu row per 22 px → 88
    textX: px(118),
    textSize: px(11),
    textWidth: px(244),
    zoneX: px(110),
    zoneWidth: px(260),
    zoneHeight: px(20),
  },
  sub: {
    startY: px(190), // controls/confirm action rows below the page body
    stepY: px(18),
    textX: px(118),
    textSize: px(9),
    zoneX: px(110),
    zoneWidth: px(260),
    zoneHeight: px(16),
  },
  hint: { x: SCREEN_W / 2, y: SCREEN_H - px(14), size: px(8) },
} as const;

/** Settings screen: 17 rows of label/value pairs (base 480×270 ×4). */
export const SETTINGS_LAYOUT = {
  backdropAlpha: 1,
  panel: {
    x: px(30), // old 30 px side inset → 120
    y: px(6),
    width: SCREEN_W - px(60),
    height: SCREEN_H - px(12),
    alpha: 0.98,
  },
  title: { x: SCREEN_W / 2, y: px(12), size: px(12) },
  rows: {
    startY: px(32),
    stepY: px(12), // 16 rows per 12 px in the old settings list → 48
    textX: px(44),
    textSize: px(8),
    textWidth: SCREEN_W - px(88),
    zoneX: px(38),
    zonePadY: px(2),
    zoneWidth: SCREEN_W - px(76),
    zoneHeight: px(12),
    focusX: px(40.5), // old 40.5 focus frame left edge ×4
    focusPadY: px(1.5),
    focusWidth: SCREEN_W - px(81),
    focusHeight: px(11),
    focusLine: px(1),
    focusLineContrast: px(2),
    focusAlpha: 0.9,
  },
  hint: { x: SCREEN_W / 2, y: SCREEN_H - px(16), size: px(8) },
} as const;
