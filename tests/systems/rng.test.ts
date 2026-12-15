import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';

describe('Rng', () => {
  it('repeats the same sequence from the same seed', () => {
    const a = new Rng(2024);
    const b = new Rng(2024);
    const seq = [a.int(0, 10), a.int(-2, 2), a.chance(0.3), a.nextU32()];
    expect([b.int(0, 10), b.int(-2, 2), b.chance(0.3), b.nextU32()]).toEqual(seq);
  });

  it('restores from getState without rewinding', () => {
    const rng = new Rng(7);
    rng.int(0, 100);
    const saved = rng.getState();
    const next = rng.int(0, 1000);
    const restored = Rng.fromState(saved);
    expect(restored.int(0, 1000)).toBe(next);
    expect(new Rng(1).int(0, 50)).not.toBe(new Rng(2).int(0, 50));
  });
});
