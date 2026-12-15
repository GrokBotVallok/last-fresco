import { describe, expect, it } from 'vitest';
import { DIRS, DIR_FRAME, DIR_VEC, opposite } from '../../src/core/dir';
import * as legacyDirs from '../../src/core/dirs';

describe('dir', () => {
  it('exposes the four cardinal directions and their vectors', () => {
    expect(DIRS).toEqual(['n', 'e', 's', 'w']);
    expect(DIR_VEC).toEqual({
      n: { x: 0, y: -1 },
      e: { x: 1, y: 0 },
      s: { x: 0, y: 1 },
      w: { x: -1, y: 0 },
    });
    expect(Object.values(DIR_FRAME).sort()).toEqual([0, 1, 2, 3]);
  });

  it('maps directions to opposite ones', () => {
    for (const dir of DIRS) {
      expect(opposite(opposite(dir))).toBe(dir);
      expect(opposite(dir)).not.toBe(dir);
      expect(DIR_VEC[opposite(dir)].x + DIR_VEC[dir].x).toBe(0);
      expect(DIR_VEC[opposite(dir)].y + DIR_VEC[dir].y).toBe(0);
    }
  });

  it('keeps dirs.ts as a compatibility re-export', () => {
    expect(legacyDirs.DIRS).toBe(DIRS);
    expect(legacyDirs.DIR_VEC).toBe(DIR_VEC);
    expect(legacyDirs.opposite('n')).toBe('s');
  });
});
