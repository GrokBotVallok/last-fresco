import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import { createNewGame } from '../../src/systems/GameFactory';
import { rollEncounter } from '../../src/systems/EncounterSystem';
import { content } from '../helpers';

describe('EncounterSystem', () => {
  it('waits for minSteps and then is reproducible', async () => {
    const db = await content();
    const encounter = db.rooms.find((room) => room.id === 'hall')?.encounter;
    if (!encounter) throw new Error('hall encounter');
    expect(encounter.minSteps).toBe(12);
    expect(encounter.rate).toBe(0.06);
    const quiet = (seed: number) => {
      let state = createNewGame(db, seed);
      const rolls: (string[] | null)[] = [];
      for (let i = 0; i < 20; i += 1) {
        const rng = Rng.fromState(state.rngState);
        const rolled = rollEncounter(state, encounter, db.encounters, rng);
        state = rolled.state;
        rolls.push(rolled.monsters);
      }
      return rolls;
    };
    const a = quiet(42);
    const b = quiet(42);
    expect(a.slice(0, 11).every((roll) => roll === null)).toBe(true);
    expect(a).toEqual(b);
    const found = [];
    for (let seed = 1; seed < 80; seed += 1) {
      const rolls = quiet(seed);
      if (rolls[11]) found.push(seed);
    }
    expect(found.length).toBeGreaterThan(0);
    expect(quiet(found[0] ?? 1)[11]?.length).toBeGreaterThan(0);
  });
});
