import type Phaser from 'phaser';
import type { ContentDB } from '../core/ContentLoader';
import type { Session } from '../core/Session';
import type { I18nTree } from '../core/schemas';
import type { AudioBus } from './audio';
import type { InputAdapter } from './InputAdapter';

/** Shared services are published on the Phaser registry under these keys. */
export const REGISTRY_KEYS = {
  content: 'content',
  i18n: 'i18n',
  audio: 'audio',
  input: 'input',
  session: 'session',
} as const;

function take<T>(scene: Phaser.Scene, key: string): T {
  const value = scene.registry.get(key) as T | undefined;
  if (value == null) throw new Error(key);
  return value;
}

export const contentOf = (scene: Phaser.Scene): ContentDB => take(scene, REGISTRY_KEYS.content);
export const i18nOf = (scene: Phaser.Scene): I18nTree => take(scene, REGISTRY_KEYS.i18n);
export const audioOf = (scene: Phaser.Scene): AudioBus => take(scene, REGISTRY_KEYS.audio);
export const inputOf = (scene: Phaser.Scene): InputAdapter => take(scene, REGISTRY_KEYS.input);
export const sessionOf = (scene: Phaser.Scene): Session => take(scene, REGISTRY_KEYS.session);

export function sessionMaybe(scene: Phaser.Scene): Session | null {
  return (scene.registry.get(REGISTRY_KEYS.session) as Session | null | undefined) ?? null;
}
