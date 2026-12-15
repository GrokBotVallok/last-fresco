import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';
import { createNewGame } from '../../src/systems/GameFactory';
import { rollEncounter } from '../../src/systems/EncounterSystem';
import { content } from '../helpers';

describe('EncounterSystem', () => {
  it('rolls a seeded room chance reproducibly and respects the cooldown', async () => {
    const db = await content();
    const room = db.rooms.find((entry) => entry.id === 'hall');
    const encounter = room?.encounter;
    if (!room || !encounter) throw new Error('hall encounter');
    expect(encounter.chancePercent).toBe(6);
    expect(encounter.minSteps).toBe(12);

    const rolls = (seed: number, count = 120) => {
      let state = createNewGame(db, seed);
      const out: (string[] | null)[] = [];
      for (let i = 0; i < count; i += 1) {
        const rng = Rng.fromState(state.rngState);
        const rolled = rollEncounter(state, encounter, db.encounters, rng, room.id);
        state = rolled.state;
        out.push(rolled.monsters);
      }
      return out;
    };
    expect(rolls(42)).toEqual(rolls(42));
    const found = rolls(42).filter((roll): roll is string[] => roll !== null);
    expect(found.length).toBeGreaterThan(0);
    for (const monsters of found) {
      expect(monsters.length).toBeGreaterThan(0);
      for (const monsterId of monsters) {
        expect(db.monsters.some((monster) => monster.id === monsterId)).toBe(true);
      }
    }

    const cooling = { ...createNewGame(db, 1), counters: { truth_count: 0, encounter_cooldown: 2 } };
    const waited = rollEncounter(cooling, encounter, db.encounters, Rng.fromState(cooling.rngState), room.id);
    expect(waited.monsters).toBeNull();
    expect(waited.state.counters.encounter_cooldown).toBe(1);
  });
});
