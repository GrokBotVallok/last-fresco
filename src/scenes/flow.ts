import type { GameLike } from '../core/Session';

export const SCENE_KEYS = {
  boot: 'Boot',
  title: 'Title',
  explore: 'Explore',
  ui: 'UI',
  battle: 'Battle',
  qte: 'QTE',
  document: 'Document',
  ending: 'Ending',
} as const;

/** Startup scene chain: Boot loads assets/content, Title owns menus, Explore renders the room. */
export const SCENE_FLOW = [SCENE_KEYS.boot, SCENE_KEYS.title, SCENE_KEYS.explore] as const;

const PLAY = [
  SCENE_KEYS.explore,
  SCENE_KEYS.battle,
  SCENE_KEYS.qte,
  SCENE_KEYS.document,
  SCENE_KEYS.ui,
  SCENE_KEYS.title,
  SCENE_KEYS.ending,
] as const;

function stopIf(game: GameLike, key: string): void {
  if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key);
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
