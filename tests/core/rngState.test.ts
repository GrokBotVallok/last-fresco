import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import { SCHEMA_VERSION } from '../../src/core/constants';
import type { GameState } from '../../src/core/schemas';
import { createNewGame } from '../../src/systems/GameFactory';
import { content } from '../helpers';

describe('rngState persistence', () => {
  it('stores a uint32 in the game state', async () => {
    const db = await content();
    const state = createNewGame(db, 0x1_0000_0001);
    expect(Number.isInteger(state.rngState)).toBe(true);
    expect(state.rngState).toBeGreaterThanOrEqual(0);
    expect(state.rngState).toBeLessThanOrEqual(0xffff_ffff);
    expect(state.seed).toBe(1);
    expect(new Rng(state.seed).getState()).toBe(state.rngState);
  });

  it('survives a save round-trip and continues the same sequence', async () => {
    const db = await content();
    const original = createNewGame(db, 123);
    const writer = new Rng(original.rngState);
    writer.int(0, 100);
    const savedState = writer.getState();
    const nextDraws = [writer.int(0, 100), writer.chance(0.4), writer.nextU32(), writer.pick(['a', 'b', 'c'])];
    const finalState = writer.getState();

    const saved = { ...original, rngState: savedState };
    const restored = JSON.parse(JSON.stringify(saved)) as GameState;
    expect(restored.schemaVersion).toBe(SCHEMA_VERSION);
    expect(restored.rngState).toBe(savedState);

    const resumed = Rng.fromState(restored.rngState);
    const resumedDraws = [resumed.int(0, 100), resumed.chance(0.4), resumed.nextU32(), resumed.pick(['a', 'b', 'c'])];
    expect(resumedDraws).toEqual(nextDraws);
    expect(resumed.getState()).toBe(finalState);
  });

  it('normalises negative and oversized seeds to uint32', () => {
    expect(new Rng(-1).getState()).toBe(0xffff_ffff);
    expect(new Rng(0x1_0000_0005).getState()).toBe(5);
    expect(Rng.fromState(-1).getState()).toBe(0xffff_ffff);
  });
});
