import type { GameLike } from '../core/Session';

const PLAY = ['Explore', 'Battle', 'QTE', 'Document', 'UI', 'Title', 'Ending'] as const;

function stopIf(game: GameLike, key: string): void {
  if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key);
}

export function showEnding(game: GameLike): void {
  for (const key of PLAY) {
    if (key === 'Ending') continue;
    stopIf(game, key);
  }
  if (!game.scene.isActive('Ending')) game.scene.start('Ending');
}

export function showTitle(game: GameLike): void {
  for (const key of PLAY) {
    if (key === 'Title') continue;
    stopIf(game, key);
  }
  if (!game.scene.isActive('Title')) game.scene.start('Title');
}
