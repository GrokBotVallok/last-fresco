import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent, type ContentDB } from '../../../src/core/ContentLoader';
import type { Action, EventDef } from '../../../src/core/schemas';
import { validateContent } from '../../../src/systems/ContentValidate';
import {
  FULL_BFS_MAX_ITERATIONS,
  simulateFullSubset,
  validateFullBfs,
} from '../../../src/systems/FullValidator';
import * as Full from '../../../src/systems/FullSpec';

const publicRoot = path.resolve('public');
let base: ContentDB;

beforeAll(async () => {
  base = await loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
});

const fullOpts = { fileExists: () => true, mode: 'full' } as const;

function clone(): ContentDB {
  return structuredClone(base);
}

function eventOf(db: ContentDB, id: string): EventDef {
  const event = db.events.find((entry) => entry.id === id);
  if (!event) throw new Error(`event ${id}`);
  return event;
}

function removeActions(db: ContentDB, eventId: string, predicate: (action: Action) => boolean): void {
  const event = eventOf(db, eventId);
  const filter = (actions: Action[] | undefined): Action[] | undefined => {
    if (!actions) return actions;
    const kept: Action[] = [];
    for (const action of actions) {
      if (predicate(action)) continue;
      if ('qte' in action) {
        action.qte.onPass = filter(action.qte.onPass);
        action.qte.onFail = filter(action.qte.onFail);
      } else if ('if' in action) {
        action.if.then = filter(action.if.then) ?? [];
        action.if.else = filter(action.if.else);
      }
      kept.push(action);
    }
    return kept;
  };
  event.then = filter(event.then) ?? [];
  for (const branch of event.elseIf ?? []) branch.then = filter(branch.then) ?? [];
  event.else = filter(event.else);
}

/** Parses `full BFS: subset [a,b] cannot reach ...` errors into sorted subset member lists. */
function failedSubsets(errors: string[]): string[][] {
  return errors
    .filter((error) => error.startsWith('full BFS: subset ') && error.includes(' cannot reach '))
    .map((error) => {
      const match = /^full BFS: subset \[(.*?)\] cannot reach /.exec(error);
      if (!match) throw new Error(`unexpected error: ${error}`);
      return match[1]!.split(',');
    });
}

function subsetsWithout(hero: string): string[][] {
  const expected: string[][] = [];
  for (let mask = 1; mask < 1 << Full.HERO_IDS.length; mask += 1) {
    const alive = Full.HERO_IDS.filter((_, index) => (mask & (1 << index)) !== 0);
    if (!alive.includes(hero as (typeof Full.HERO_IDS)[number])) expected.push([...alive]);
  }
  return expected;
}

describe('FullValidator вЂ” positive run on the full content (F8, #111)', () => {
  it('proves all 31 living-hero subsets over the 22 rooms and 17 documents', () => {
    expect(validateFullBfs(base)).toEqual([]);
    for (let mask = 1; mask < 1 << Full.HERO_IDS.length; mask += 1) {
      const alive = Full.HERO_IDS.filter((_, index) => (mask & (1 << index)) !== 0);
      const result = simulateFullSubset(base, alive);
      const label = `[${alive.join(',')}]`;
      expect(result.converged, `${label} converged`).toBe(true);
      expect(result.iterations, `${label} iterations`).toBeLessThanOrEqual(FULL_BFS_MAX_ITERATIONS);
      for (const flag of Full.GOAL_FLAGS) {
        expect(result.flags.has(flag), `${label} flag ${flag}`).toBe(true);
      }
      for (const flag of [Full.READ_FRESCO_07, Full.CASSETTE_01_HEARD]) {
        expect(result.flags.has(flag), `${label} vulnerability flag ${flag}`).toBe(true);
      }
      expect(result.truthCount, `${label} truth_count`).toBeGreaterThanOrEqual(Full.TRUTH_THRESHOLD);
      for (const choice of Full.FINAL_CHOICES) {
        expect(result.finalChoices.has(choice), `${label} final ${choice}`).toBe(true);
      }
      expect(result.endingReached, `${label} ending`).toBe(true);
      for (const room of Full.FULL_ROOMS) {
        expect(result.reachedRooms.has(room), `${label} room ${room}`).toBe(true);
      }
      for (const doc of Full.DOC_IDS) {
        expect(result.notes.has(doc), `${label} doc ${doc}`).toBe(true);
      }
    }
  });

  it('runs all 31 subsets well under the ~3 s budget', () => {
    const started = performance.now();
    const errors = validateFullBfs(base);
    const elapsed = performance.now() - started;
    expect(errors).toEqual([]);
    expect(elapsed).toBeLessThan(3000);
  });

  it('keeps the truth_count maximum reachable by the full party', () => {
    const result = simulateFullSubset(base, Full.HERO_IDS);
    expect(result.truthCount).toBe(Full.MAX_TRUTH_COUNT);
  });
});

describe('FullValidator вЂ” unreachable rooms and goals', () => {
  it('reports readable subset names and the unreachable room/goal targets', () => {
    const db = clone();
    // Without key_hall_1 the Z8 hall door can never open (exit + teleport both gated).
    removeActions(
      db,
      'ev_boss_keeper_victory',
      (action) => 'giveItem' in action && action.giveItem.item === Full.KEY_HALL_1_ITEM,
    );
    const errors = validateFullBfs(db);
    expect(errors).toHaveLength((1 << Full.HERO_IDS.length) - 1);
    expect(errors.every((error) => error.startsWith('full BFS: subset ['))).toBe(true);

    const glebMark = errors.find((error) => error.startsWith('full BFS: subset [gleb,mark] cannot reach '));
    expect(glebMark).toBeDefined();
    expect(glebMark).toContain('room:z8_hall');
    expect(glebMark).toContain('flag:boss_seversky_dead');
    expect(glebMark).toContain('doc:fresco_07');
    expect(glebMark).toContain('final:finish');
    expect(glebMark).toContain('final:ending');
    expect(glebMark).not.toContain('room:z8_gallery');

    const everyone = errors.find((error) =>
      error.startsWith('full BFS: subset [gleb,lera,timur,sonya,mark] cannot reach '),
    );
    expect(everyone).toBeDefined();

    const t0 = performance.now();
    const validation = validateContent(db, fullOpts);
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(validation.some((error) => error.startsWith('full BFS: subset [gleb,mark] cannot reach '))).toBe(
      true,
    );
  });

  it('isolates exactly the timur-less subsets when restorer_kit_spare is removed', () => {
    const db = clone();
    removeActions(
      db,
      'ev_box_restorer_spare',
      (action) => 'giveItem' in action && action.giveItem.item === 'restorer_kit_spare',
    );
    const errors = validateFullBfs(db);
    expect(failedSubsets(errors)).toEqual(subsetsWithout('timur'));
    expect(errors.some((error) => error.includes('doc:fresco_03'))).toBe(true);
    expect(errors.some((error) => error.includes('doc:fresco_05'))).toBe(true);
    expect(errors.some((error) => error.includes('doc:note_07'))).toBe(true);
    expect(errors.some((error) => error.includes('room:'))).toBe(false);
  });
});

describe('FullValidator вЂ” boss_seversky vulnerability branches', () => {
  it('requires the cassette_01 heard branch to be reachable', () => {
    const db = clone();
    removeActions(
      db,
      'ev_dictaphone_spare',
      (action) =>
        'if' in action &&
        action.if.then.some(
          (entry) => 'playCassette' in entry && entry.playCassette === Full.CASSETTE_IDS[0],
        ),
    );
    const errors = validateFullBfs(db);
    expect(errors).toHaveLength((1 << Full.HERO_IDS.length) - 1);
    for (const error of errors) {
      expect(error).toContain('vulnerability:cassette_01_heard');
      expect(error).not.toContain('vulnerability:read_fresco_07');
      expect(error).toContain('doc:cassette_01');
    }
  });

  it('requires the fresco_07 branch to be reachable', () => {
    const db = clone();
    removeActions(
      db,
      'ev_fresco_07',
      (action) => 'setFlag' in action && action.setFlag === Full.READ_FRESCO_07,
    );
    const errors = validateFullBfs(db);
    expect(errors).toHaveLength((1 << Full.HERO_IDS.length) - 1);
    for (const error of errors) {
      expect(error).toContain('vulnerability:read_fresco_07');
      expect(error).not.toContain('vulnerability:cassette_01_heard');
    }
  });
});

describe('FullValidator вЂ” iteration limit', () => {
  it('stops at the budget instead of hanging and reports the limit', () => {
    const errors = validateFullBfs(base, { maxIterations: 1 });
    expect(errors.length).toBeGreaterThan(0);
    for (const error of errors) {
      expect(error).toMatch(/^full BFS: subset \[.*\] did not converge within 1 iterations$/);
    }
    const run = simulateFullSubset(base, ['gleb'], { maxIterations: 1 });
    expect(run.converged).toBe(false);
    expect(run.iterations).toBe(1);
  });

  it('catches runaway non-converging content within the lowered budget', () => {
    const db = clone();
    // An increment without onceFlag changes facts on every iteration forever.
    eventOf(db, 'ev_z2_beam').then.push({
      incCounter: { name: Full.TRUTH_COUNTER, by: 1 },
    });
    const started = performance.now();
    const errors = validateFullBfs(db, { maxIterations: 8 });
    expect(performance.now() - started).toBeLessThan(3000);
    expect(errors).toHaveLength((1 << Full.HERO_IDS.length) - 1);
    for (const error of errors) {
      expect(error).toMatch(/^full BFS: subset \[.*\] did not converge within 8 iterations$/);
    }
  });
});
