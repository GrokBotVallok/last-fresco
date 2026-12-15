import type { Dir } from './schemas';

export const DIRS: Dir[] = ['n', 'e', 's', 'w'];

export const DIR_VEC: Record<Dir, { x: number; y: number }> = {
  n: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  s: { x: 0, y: 1 },
  w: { x: -1, y: 0 },
};

export const DIR_FRAME: Record<Dir, number> = { s: 0, w: 1, e: 2, n: 3 };

export function opposite(dir: Dir): Dir {
  if (dir === 'n') return 's';
  if (dir === 's') return 'n';
  if (dir === 'e') return 'w';
  return 'e';
}
