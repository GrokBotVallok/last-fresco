import type { GameLike } from '../core/Session';

export const SCENE_KEYS = {
  boot: 'Boot',
  warning: 'Warning',
  title: 'Title',
  explore: 'Explore',
  ui: 'UI',
  battle: 'Battle',
  qte: 'QTE',
  document: 'Document',
  ending: 'Ending',
  map: 'Map',
  journal: 'Journal',
  group: 'Group',
  inventory: 'Inventory',
  save: 'Save',
  pause: 'Pause',
  settings: 'Settings',
  prototypeEnd: 'PrototypeEnd',
  finalChoice: 'FinalChoice',
  rhythm: 'Rhythm',
} as const;

export type ScreenMode =
  | 'menu'
  | 'inventory'
  | 'groups'
  | 'journal'
  | 'map'
  | 'save'
  | 'pause'
  | 'settings'
  | 'prototypeEnd';

/** Modal/extra screen key for each Session screen mode. */
export const SCREEN_SCENES: Record<ScreenMode, string> = {
  menu: SCENE_KEYS.pause,
  inventory: SCENE_KEYS.inventory,
  groups: SCENE_KEYS.group,
  journal: SCENE_KEYS.journal,
  map: SCENE_KEYS.map,
  save: SCENE_KEYS.save,
  pause: SCENE_KEYS.pause,
  settings: SCENE_KEYS.settings,
  prototypeEnd: SCENE_KEYS.prototypeEnd,
};

/** Startup scene chain: Boot loads assets/content, Warning precedes the title, Explore renders the room. */
export const SCENE_FLOW = [SCENE_KEYS.boot, SCENE_KEYS.warning, SCENE_KEYS.title, SCENE_KEYS.explore] as const;

const PLAY = [
  SCENE_KEYS.explore,
  SCENE_KEYS.battle,
  SCENE_KEYS.qte,
  SCENE_KEYS.document,
  SCENE_KEYS.ui,
  SCENE_KEYS.warning,
  SCENE_KEYS.title,
  SCENE_KEYS.ending,
  SCENE_KEYS.map,
  SCENE_KEYS.journal,
  SCENE_KEYS.group,
  SCENE_KEYS.inventory,
  SCENE_KEYS.save,
  SCENE_KEYS.pause,
  SCENE_KEYS.settings,
  SCENE_KEYS.prototypeEnd,
  SCENE_KEYS.finalChoice,
  SCENE_KEYS.rhythm,
] as const;

function stopIf(game: GameLike, key: string): void {
  if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key);
}

export function showFinalChoice(game: GameLike): void {
  if (!game.scene.isActive(SCENE_KEYS.finalChoice)) game.scene.start(SCENE_KEYS.finalChoice);
  game.scene.bringToTop(SCENE_KEYS.finalChoice);
}

export function showEnding(game: GameLike): void {
  for (const key of PLAY) {
    if (key === SCENE_KEYS.ending) continue;
    stopIf(game, key);
  }
  if (!game.scene.isActive(SCENE_KEYS.ending)) game.scene.start(SCENE_KEYS.ending);
}

export function showTitle(game: GameLike): void {
  for (const key of PLAY) {
    if (key === SCENE_KEYS.title) continue;
    stopIf(game, key);
  }
  if (!game.scene.isActive(SCENE_KEYS.title)) game.scene.start(SCENE_KEYS.title);
}

export function showPrototypeEnd(game: GameLike): void {
  for (const key of PLAY) {
    if (key === SCENE_KEYS.prototypeEnd) continue;
    stopIf(game, key);
  }
  if (!game.scene.isActive(SCENE_KEYS.prototypeEnd)) game.scene.start(SCENE_KEYS.prototypeEnd);
}
