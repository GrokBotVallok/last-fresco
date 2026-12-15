import type Phaser from 'phaser';
import type { ContentDB } from '../core/ContentLoader';
import type { Session } from '../core/Session';
import type { I18nTree } from '../core/schemas';
import type { AudioBus } from './audio';
import type { InputAdapter } from './InputAdapter';

function take<T>(scene: Phaser.Scene, key: string): T {
  const value = scene.registry.get(key) as T | undefined;
  if (value == null) throw new Error(key);
  return value;
}

export const contentOf = (scene: Phaser.Scene): ContentDB => take(scene, 'content');
export const i18nOf = (scene: Phaser.Scene): I18nTree => take(scene, 'i18n');
export const audioOf = (scene: Phaser.Scene): AudioBus => take(scene, 'audio');
export const inputOf = (scene: Phaser.Scene): InputAdapter => take(scene, 'input');
export const sessionOf = (scene: Phaser.Scene): Session => take(scene, 'session');

export function sessionMaybe(scene: Phaser.Scene): Session | null {
  return (scene.registry.get('session') as Session | null | undefined) ?? null;
}
