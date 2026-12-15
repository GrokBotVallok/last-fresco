/** Deterministic mulberry32. State is a uint32 and is safe to store in a save. */
export class Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  static fromState(state: number): Rng {
    return new Rng(state >>> 0);
  }

  getState(): number {
    return this.s >>> 0;
  }

  nextU32(): number {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Inclusive integer range. Uses modulo; the span is tiny next to 2^32. */
  int(min: number, max: number): number {
    if (max < min) throw new Error(`rng range ${min}..${max}`);
    const span = max - min + 1;
    return min + (this.nextU32() % span);
  }

  /** `p` is 0..1. Threshold is an integer so the draw does not depend on float division. */
  chance(p: number): boolean {
    if (p <= 0) {
      this.nextU32();
      return false;
    }
    if (p >= 1) {
      this.nextU32();
      return true;
    }
    const threshold = Math.floor(p * 4294967296);
    return this.nextU32() < threshold;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('rng pick empty');
    return items[this.int(0, items.length - 1)] as T;
  }
}
