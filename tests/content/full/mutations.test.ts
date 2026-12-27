/**
 * Negative mutation suite of the full-version validator (F8, #112; docs/PLAN-NEXT.md §3.3).
 *
 * Every mutation breaks exactly one rule of the full canon on an in-memory copy of the
 * shipped pack: `public/content/` is never rewritten and no files are touched. The suite
 * pins the readable message of `validateFull` (`full: ...`) and/or the reachability
 * error of `validateFullBfs` (`full BFS: subset [...] cannot reach ...`), while the
 * unmutated pack stays green.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { recordFlag } from '../../../src/core/cassetteConfig';
import { loadContent, type ContentDB } from '../../../src/core/ContentLoader';
import { QTE_BEAM_ID, QTE_GLASS_ID } from '../../../src/core/qteConfig';
import type { Action, Condition, EventDef } from '../../../src/core/schemas';
import { validateContent, type ValidateOptions } from '../../../src/systems/ContentValidate';
import { ENDING_3_VARIANT_LEFT_WITH_TRUTH } from '../../../src/systems/EndingSystem';
import * as Full from '../../../src/systems/FullSpec';
import { validateFullBfs } from '../../../src/systems/FullValidator';

const publicRoot = path.resolve('public');
const fullOpts: ValidateOptions = { fileExists: () => true, mode: 'full' };
const BFS_PREFIX = 'full BFS: ';
const REACH_MARKER = ' cannot reach ';

let base: ContentDB;

beforeAll(async () => {
  base = await loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
});

type QteAction = Extract<Action, { qte: unknown }>['qte'];

interface MutationResult {
  errors: string[];
  staticErrors: string[];
  bfsErrors: string[];
}

/** Clones the base pack in memory, applies the mutation and returns its validation errors. */
function validateMutated(mutate: (db: ContentDB) => void): MutationResult {
  const db = structuredClone(base);
  mutate(db);
  const errors = validateContent(db, fullOpts);
  return {
    errors,
    staticErrors: errors.filter((error) => !error.startsWith(BFS_PREFIX)),
    bfsErrors: errors.filter((error) => error.startsWith(BFS_PREFIX)),
  };
}

// --- Content mutation helpers ---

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

/** All actions of an event, including nested `if`/`qte` branches. */
function eventActions(event: EventDef): Action[] {
  const out: Action[] = [];
  const visit = (actions: readonly Action[] | undefined): void => {
    for (const action of actions ?? []) {
      out.push(action);
      if ('qte' in action) {
        visit(action.qte.onPass);
        visit(action.qte.onFail);
      } else if ('if' in action) {
        visit(action.if.then);
        visit(action.if.else);
      }
    }
  };
  visit(event.then);
  for (const branch of event.elseIf ?? []) visit(branch.then);
  visit(event.else);
  return out;
}

function findEventWithAction(db: ContentDB, predicate: (action: Action) => boolean): EventDef {
  const found = db.events.find((event) => eventActions(event).some(predicate));
  if (!found) throw new Error('no event matches the action predicate');
  return found;
}

function qteEntries(db: ContentDB, qteId: string): QteAction[] {
  const entries: QteAction[] = [];
  for (const event of db.events) {
    for (const action of eventActions(event)) {
      if ('qte' in action && action.qte.id === qteId) entries.push(action.qte);
    }
  }
  return entries;
}

// --- BFS assertion helpers ---

function allSubsets(): string[][] {
  const subsets: string[][] = [];
  for (let mask = 1; mask < 1 << Full.HERO_IDS.length; mask += 1) {
    subsets.push(Full.HERO_IDS.filter((_, index) => (mask & (1 << index)) !== 0));
  }
  return subsets;
}

function subsetsWithout(hero: string): string[][] {
  return allSubsets().filter((alive) => !alive.includes(hero));
}

function failedSubsets(errors: string[]): string[][] {
  return errors.map((error) => {
    const match = /^full BFS: subset \[(.*?)\] cannot reach /.exec(error);
    if (!match) throw new Error(`unexpected error: ${error}`);
    return match[1]!.split(',');
  });
}

function reachedTargets(error: string): string[] {
  const index = error.indexOf(REACH_MARKER);
  if (index === -1) throw new Error(`unexpected error: ${error}`);
  return error.slice(index + REACH_MARKER.length).split(', ');
}

/** Asserts every one of the 31 living-hero subsets fails with all the given targets. */
function expectBfsTargets(errors: string[], targets: readonly string[]): void {
  expect(errors, 'one full BFS error per living-hero subset').toHaveLength(allSubsets().length);
  for (const error of errors) {
    expect(error.startsWith(`${BFS_PREFIX}subset `), error).toBe(true);
    const reached = reachedTargets(error);
    for (const target of targets) expect(reached, error).toContain(target);
  }
}

function heroWithUnique(itemId: string): string {
  const hero = base.heroes.find((entry) => entry.uniqueItem === itemId);
  if (!hero) throw new Error(`no hero owns ${itemId}`);
  return hero.id;
}

function endingRuleId(predicate: (rule: (typeof Full.ENDING_RULES)[number]) => boolean): string {
  const rule = Full.ENDING_RULES.find(predicate);
  if (!rule) throw new Error('ending rule not found');
  return rule.id;
}

// --- Tests ---

describe('full content mutations — positive control and budget', () => {
  it('keeps the unmutated pack green for both validateFull and the 31-subset BFS', () => {
    expect(validateContent(base, fullOpts)).toEqual([]);
    expect(validateFullBfs(base)).toEqual([]);
  });

  it('validates a mutated pack well under the ~3 s budget', () => {
    const started = performance.now();
    const { staticErrors } = validateMutated((db) => {
      db.items = db.items.filter((item) => item.id !== Full.FLASH_CAMERA_SPARE_ID);
    });
    expect(performance.now() - started).toBeLessThan(3000);
    expect(staticErrors).toContain(`full: missing item ${Full.FLASH_CAMERA_SPARE_ID}`);
  });
});

describe('mutations — canonical item set and mandatory rewards', () => {
  it('rejects removing flash_camera_spare or key_tower from the item set', () => {
    for (const itemId of [Full.FLASH_CAMERA_SPARE_ID, Full.KEY_TOWER_ITEM]) {
      const { errors, staticErrors, bfsErrors } = validateMutated((db) => {
        db.items = db.items.filter((item) => item.id !== itemId);
      });
      expect(staticErrors).toContain(`full: missing item ${itemId}`);
      expect(errors).toContain(`give ${itemId}`);
      expect(bfsErrors).toEqual([]);
    }
  });

  it('rejects removing the boss_damp key_tower reward (static and BFS lose Z6 and the Z8 niche)', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_boss_damp_victory',
        (action) => 'giveItem' in action && action.giveItem.item === Full.KEY_TOWER_ITEM,
      );
    });
    expect(staticErrors).toContain(`full: boss boss_damp victory must award ${Full.KEY_TOWER_ITEM}`);
    expectBfsTargets(bfsErrors, [
      `flag:${Full.LOCK_FLAGS.tower}`,
      `flag:${Full.LOCK_FLAGS.cellar}`,
      'room:z6_stairs',
      'room:z6_workshop',
      'room:z6_top',
      `doc:${Full.CASSETTE_IDS[1]}`,
      `doc:${Full.PROJECTOR.document}`,
    ]);
  });

  it('rejects removing the boss_keeper key_hall_1 reward (static and BFS lose Z8 hall and the finale)', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_boss_keeper_victory',
        (action) => 'giveItem' in action && action.giveItem.item === Full.KEY_HALL_1_ITEM,
      );
    });
    expect(staticErrors).toContain(`full: boss boss_keeper victory must award ${Full.KEY_HALL_1_ITEM}`);
    expectBfsTargets(bfsErrors, [
      `flag:${Full.LOCK_FLAGS.hall}`,
      `vulnerability:${Full.READ_FRESCO_07}`,
      'room:z8_hall',
      `doc:${Full.FRESCO_07}`,
      ...Full.FINAL_CHOICES.map((choice) => `final:${choice}`),
      'final:ending',
    ]);
  });

  it('BFS catches a removed flash_camera_spare pickup even when static rules stay green', () => {
    const flashHero = heroWithUnique(Full.FLASH_CAMERA_ID);
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_camera_spare_shelf',
        (action) => 'giveItem' in action && action.giveItem.item === Full.FLASH_CAMERA_SPARE_ID,
      );
    });
    expect(staticErrors).toEqual([]);
    expect(failedSubsets(bfsErrors)).toEqual(subsetsWithout(flashHero));
    for (const error of bfsErrors) {
      expect(error).toContain(`vulnerability:${Full.READ_FRESCO_07}`);
      expect(error).toContain(`doc:${Full.FRESCO_07}`);
    }
  });

  it('BFS catches a removed lens_tower pickup even when static rules stay green', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_lens_chest',
        (action) => 'giveItem' in action && action.giveItem.item === Full.LENS_TOWER_ITEM,
      );
    });
    expect(staticErrors).toEqual([]);
    expectBfsTargets(bfsErrors, ['flag:z8_niche_open', `doc:${Full.PROJECTOR.document}`]);
  });
});

describe('mutations — Z5/Z7 doors never open from lockpicks alone', () => {
  it('rejects a Z5 glass gated by lockpicks and reports the solo subsets that cannot open the door', () => {
    const lockpicksHero = heroWithUnique(Full.LOCKPICKS_ITEMS[0]);
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      const glass = eventOf(db, 'ev_greenhouse_glass');
      glass.if = [...(glass.if ?? []), { hasItem: { item: Full.LOCKPICKS_ITEMS[0], scope: 'any' } }];
    });
    expect(staticErrors).toContain(
      `full: event ev_greenhouse_glass must not open ${Full.LOCK_FLAGS.garden} with lockpicks`,
    );
    expect(staticErrors).toContain(
      `full: z5 door (${Full.LOCK_FLAGS.garden}) needs a solo path without items (greenhouse glass)`,
    );
    // The crowbar path needs two living heroes, so only lone heroes without lockpicks fail.
    expect(failedSubsets(bfsErrors)).toEqual(
      Full.HERO_IDS.filter((hero) => hero !== lockpicksHero).map((hero) => [hero]),
    );
    for (const error of bfsErrors) {
      expect(error).toContain(`flag:${Full.LOCK_FLAGS.garden}`);
      expect(error).toContain('room:z5_greenhouse');
      expect(error).toContain('room:z5_pumproom');
      expect(error).toContain('room:z5_gazebo');
      expect(error).toContain('room:z6_top');
    }
  });

  it('rejects Z7 opened only by lockpicks (hatch and coal chute) and loses Z7..Z8 without the lockpicks hero', () => {
    const lockpicksHero = heroWithUnique(Full.LOCKPICKS_ITEMS[0]);
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      const hatch = eventOf(db, 'ev_kitchen_hatch');
      const branch = hatch.elseIf?.[0];
      if (!branch) throw new Error('ev_kitchen_hatch code branch');
      branch.if.push({ hasItem: { item: Full.LOCKPICKS_ITEMS[0], scope: 'group' } });
      eventOf(db, 'ev_coal_chute').if = [{ hasItem: { item: Full.LOCKPICKS_ITEMS[0], scope: 'any' } }];
    });
    expect(staticErrors).toContain(
      `full: event ev_kitchen_hatch must not open ${Full.LOCK_FLAGS.cellar} with lockpicks`,
    );
    expect(staticErrors).toContain('full: event ev_coal_chute must not depend on lockpicks (coal chute)');
    expect(failedSubsets(bfsErrors)).toEqual(subsetsWithout(lockpicksHero));
    for (const error of bfsErrors) {
      expect(error).toContain(`flag:${Full.LOCK_FLAGS.cellar}`);
      expect(error).toContain('flag:coal_chute_open');
      expect(error).toContain('room:z7_entry');
      expect(error).toContain('room:z8_gallery');
      expect(error).toContain('room:z8_hall');
      expect(error).toContain(`doc:${Full.FRESCO_07}`);
      expect(error).toContain(`doc:${Full.PROJECTOR.document}`);
    }
  });

  it('BFS catches the Z7 code path lost with cassette_02 playback (Z7 still reachable via coal chute)', () => {
    const recorderHero = heroWithUnique(Full.DICTAPHONE_ID);
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_dictaphone_spare',
        (action) =>
          'if' in action &&
          action.if.then.some(
            (entry) => 'playCassette' in entry && entry.playCassette === Full.CASSETTE_IDS[1],
          ),
      );
    });
    expect(staticErrors).toEqual([]);
    expect(failedSubsets(bfsErrors)).toEqual(subsetsWithout(recorderHero));
    for (const error of bfsErrors) {
      expect(error).toContain(`flag:${Full.LOCK_FLAGS.cellar}`);
      expect(error).toContain(`doc:${Full.CASSETTE_IDS[1]}`);
      expect(error).not.toContain('room:z7_entry');
    }
  });
});

describe('mutations — boss_seversky vulnerability needs both reachable branches', () => {
  it('rejects losing the fresco_07 branch (read_fresco_07 never set)', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(db, 'ev_fresco_07', (action) => 'setFlag' in action && action.setFlag === Full.READ_FRESCO_07);
    });
    expect(staticErrors).toContain(
      `full: boss_seversky ${Full.FRESCO_07} branch must be reachable without a specific hero ` +
        `(${Full.FLASH_CAMERA_ID} or ${Full.FLASH_CAMERA_SPARE_ID})`,
    );
    expect(staticErrors).toContain(`full: goal flag ${Full.READ_FRESCO_07} is never set`);
    expectBfsTargets(bfsErrors, [`vulnerability:${Full.READ_FRESCO_07}`]);
    for (const error of bfsErrors) {
      expect(error).not.toContain(`vulnerability:${Full.CASSETTE_01_HEARD}`);
    }
  });

  it('rejects losing the cassette_01_heard branch (playCassette removed from z4_studio)', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_dictaphone_spare',
        (action) =>
          'if' in action &&
          action.if.then.some(
            (entry) => 'playCassette' in entry && entry.playCassette === Full.CASSETTE_IDS[0],
          ),
      );
    });
    expect(staticErrors).toContain(
      `full: room ${Full.STUDIO_ROOM} must let any hero play ${Full.CASSETTE_IDS[0]} ` +
        '(dictaphone_spare is always available)',
    );
    expectBfsTargets(bfsErrors, [`vulnerability:${Full.CASSETTE_01_HEARD}`, `doc:${Full.CASSETTE_IDS[0]}`]);
    for (const error of bfsErrors) {
      expect(error).not.toContain(`vulnerability:${Full.READ_FRESCO_07}`);
    }
  });

  it('rejects a boss_seversky vulnerableAfter list with only one branch', () => {
    const cases: { kept: Condition; missing: string }[] = [
      {
        kept: { cassetteHeard: Full.CASSETTE_IDS[0] },
        missing: `full: monster ${Full.SEVERSKY_ID} vulnerability must include flag ${Full.READ_FRESCO_07}`,
      },
      {
        kept: { flag: Full.READ_FRESCO_07 },
        missing: `full: monster ${Full.SEVERSKY_ID} vulnerability must include cassetteHeard ${Full.CASSETTE_IDS[0]}`,
      },
    ];
    for (const entry of cases) {
      const { staticErrors } = validateMutated((db) => {
        const seversky = db.monsters.find((monster) => monster.id === Full.SEVERSKY_ID);
        if (!seversky) throw new Error(Full.SEVERSKY_ID);
        seversky.vulnerableAfter = [entry.kept];
      });
      expect(staticErrors).toContain(entry.missing);
    }
  });
});

describe('mutations — truth documents and the truth_count contract', () => {
  it('rejects a truth document without truth:1', () => {
    for (const docId of [Full.TRUTH_DOCS[0], Full.CASSETTE_IDS[0]]) {
      const { staticErrors, bfsErrors } = validateMutated((db) => {
        const note = db.notes.find((entry) => entry.id === docId);
        if (!note) throw new Error(docId);
        note.truth = 0;
      });
      expect(staticErrors).toContain(`full: note ${docId} must have truth:1`);
      expect(bfsErrors).toEqual([]);
    }
  });

  it('rejects truth_count incremented by a non-truth document', () => {
    const docId = Full.NON_TRUTH_DOCS.find((id) => id.startsWith('note_'));
    if (!docId) throw new Error('non-truth note document');
    let readerId = '';
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      const reader = findEventWithAction(db, (action) => 'addNote' in action && action.addNote === docId);
      readerId = reader.id;
      reader.then.push({
        incCounter: { name: Full.TRUTH_COUNTER, by: 1, onceFlag: recordFlag(docId) },
      });
    });
    expect(staticErrors).toContain(
      `full: event ${readerId} ${Full.TRUTH_COUNTER} increment must be one-shot with record_<truth document>`,
    );
    expect(bfsErrors).toEqual([]);
  });

  it('rejects a truth record flag without incCounter truth_count', () => {
    const docId = Full.TRUTH_DOCS.find((id) => id !== Full.CASSETTE_IDS[0]);
    if (!docId) throw new Error('truth document with a counter');
    let setterId = '';
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      const setter = findEventWithAction(
        db,
        (action) => 'setFlag' in action && action.setFlag === recordFlag(docId),
      );
      setterId = setter.id;
      removeActions(
        db,
        setter.id,
        (action) => 'incCounter' in action && action.incCounter.name === Full.TRUTH_COUNTER,
      );
    });
    expect(staticErrors).toContain(
      `full: event ${setterId} with ${recordFlag(docId)} must incCounter ${Full.TRUTH_COUNTER}`,
    );
    expect(bfsErrors).toEqual([]);
  });

  it('rejects losing truth_count increments so the pack falls below the threshold (BFS truth_count>=5)', () => {
    const countedDocs = Full.TRUTH_DOCS.filter((id) => id !== Full.CASSETTE_IDS[0]);
    const kept = new Set<string>(countedDocs.slice(0, 2));
    const removed = countedDocs.filter((id) => !kept.has(id));
    const expectedMessages: string[] = [];
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      for (const docId of removed) {
        const setter = findEventWithAction(
          db,
          (action) => 'setFlag' in action && action.setFlag === recordFlag(docId),
        );
        removeActions(
          db,
          setter.id,
          (action) => 'incCounter' in action && action.incCounter.name === Full.TRUTH_COUNTER,
        );
        expectedMessages.push(
          `full: event ${setter.id} with ${recordFlag(docId)} must incCounter ${Full.TRUTH_COUNTER}`,
        );
      }
    });
    for (const message of expectedMessages) expect(staticErrors).toContain(message);
    // Only 2 counted documents + cassette_01 stay reachable, below TRUTH_THRESHOLD.
    expectBfsTargets(bfsErrors, [
      `truth_count>=${Full.TRUTH_THRESHOLD}`,
      'flag:final_choice_ready',
      ...Full.FINAL_CHOICES.map((choice) => `final:${choice}`),
    ]);
  });
});

describe('mutations — QTE parameters and the mandatory fight after qte_glass', () => {
  it('rejects wrong windows, keys and fail damage for qte_glass and qte_beam', () => {
    for (const qteId of [QTE_GLASS_ID, QTE_BEAM_ID]) {
      const expected = Full.FULL_QTE[qteId];
      const firstKey = expected?.keys[0];
      if (!expected || !firstKey) throw new Error(`canonical qte ${qteId}`);

      const windowMutation = validateMutated((db) => {
        for (const qte of qteEntries(db, qteId)) qte.windowMs = expected.windowMs + 1;
      });
      expect(windowMutation.staticErrors).toContain(
        `full: ${qteId} windowMs must be ${expected.windowMs}`,
      );

      const keysMutation = validateMutated((db) => {
        for (const qte of qteEntries(db, qteId)) {
          qte.keys = qte.keys.filter((key) => key !== firstKey);
        }
      });
      expect(keysMutation.staticErrors).toContain(`full: ${qteId} keys must include ${firstKey}`);

      const damageMutation = validateMutated((db) => {
        for (const qte of qteEntries(db, qteId)) {
          qte.onFail = [{ damage: { target: 'leader', amount: expected.failDamage + 1 } }];
        }
      });
      expect(damageMutation.staticErrors).toContain(
        `full: ${qteId} onFail must damage leader by ${expected.failDamage}`,
      );
    }
  });

  it('rejects a qte_glass without the mandatory enc_z5_scarecrow battle', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_greenhouse_glass',
        (action) => 'runEvent' in action && action.runEvent.event === 'ev_scarecrow_fight',
      );
    });
    expect(staticErrors).toContain(
      `full: event ev_greenhouse_glass running ${QTE_GLASS_ID} must trigger the mandatory ` +
        `${Full.SCARECROW_ENCOUNTER_ID} battle`,
    );
    expect(bfsErrors).toEqual([]);
  });

  it('rejects removing qte_glass itself from z5_greenhouse', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(
        db,
        'ev_greenhouse_glass',
        (action) => 'runEvent' in action && action.runEvent.event === 'ev_qte_glass',
      );
      removeActions(db, 'ev_qte_glass', (action) => 'qte' in action);
    });
    expect(staticErrors).toContain(`full: missing qte ${QTE_GLASS_ID}`);
    expect(staticErrors).toContain(`full: ${Full.QTE_GLASS_ROOM} must trigger ${QTE_GLASS_ID}`);
    expect(bfsErrors).toEqual([]);
  });
});

describe('mutations — endings, test saves and ending_3 variants', () => {
  const ending5 = endingRuleId((rule) => rule.when.survivors === Full.HERO_IDS.length);

  it('rejects a missing ending row (ending_5 or ending_3)', () => {
    for (const endingId of [ending5, Full.ENDING_3]) {
      const { staticErrors } = validateMutated((db) => {
        db.endings = db.endings.filter((ending) => ending.id !== endingId);
      });
      expect(staticErrors).toContain(`full: missing ending ${endingId}`);
    }
  });

  it('rejects a pack with no test save for ending_5', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      db.testSaves = db.testSaves.filter((spec) => spec.endingId !== ending5);
    });
    expect(staticErrors).toContain(`full: no test save for ${ending5}`);
    expect(staticErrors).toContain(`no test save for ${ending5}`);
    expect(bfsErrors).toEqual([]);
  });

  it('rejects ending_3 test saves that do not cover all three text variants', () => {
    const { staticErrors } = validateMutated((db) => {
      db.testSaves = db.testSaves.filter((spec) => spec.id !== 'ending_3_left');
    });
    expect(staticErrors).toContain(
      `full: ending_3 test saves must cover text variant ${ENDING_3_VARIANT_LEFT_WITH_TRUTH}`,
    );
  });

  it('BFS catches a final choice flow without any ending action even when static rules stay green', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      removeActions(db, 'ev_final_choice', (action) => 'ending' in action);
    });
    expect(staticErrors).toEqual([]);
    expectBfsTargets(bfsErrors, ['final:ending']);
    for (const error of bfsErrors) {
      for (const choice of Full.FINAL_CHOICES) expect(error).not.toContain(`final:${choice}`);
    }
  });
});

describe('mutations — dictaphone_spare stays inside z4_studio', () => {
  it('rejects a studioOnly room other than z4_studio', () => {
    const otherRoom = Full.FULL_ROOMS.find((roomId) => roomId !== Full.STUDIO_ROOM);
    if (!otherRoom) throw new Error('other full room');
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      const item = db.items.find((entry) => entry.id === Full.DICTAPHONE_SPARE_ID);
      if (!item?.battleEffect) throw new Error(Full.DICTAPHONE_SPARE_ID);
      item.battleEffect.studioOnly = otherRoom;
    });
    expect(staticErrors).toContain(
      `full: item ${Full.DICTAPHONE_SPARE_ID} studioOnly must be ${Full.STUDIO_ROOM}`,
    );
    expect(bfsErrors).toEqual([]);
  });

  it('rejects changing the dictaphone battle effect or its prayer bonus', () => {
    const noEffect = validateMutated((db) => {
      const item = db.items.find((entry) => entry.id === Full.DICTAPHONE_SPARE_ID);
      if (!item) throw new Error(Full.DICTAPHONE_SPARE_ID);
      delete item.battleEffect;
    });
    expect(noEffect.staticErrors).toContain(
      `full: item ${Full.DICTAPHONE_SPARE_ID} battleEffect must be dictaphone`,
    );

    const wrongBonus = validateMutated((db) => {
      const item = db.items.find((entry) => entry.id === Full.DICTAPHONE_SPARE_ID);
      if (!item?.battleEffect) throw new Error(Full.DICTAPHONE_SPARE_ID);
      item.battleEffect.prayerBonus = Full.DICTAPHONE_SPARE_PRAYER + 1;
    });
    expect(wrongBonus.staticErrors).toContain(
      `full: item ${Full.DICTAPHONE_SPARE_ID} prayerBonus must be ${Full.DICTAPHONE_SPARE_PRAYER}`,
    );
  });
});

describe('mutations — Z8 collapse and coal_chute never break passability (F0)', () => {
  const collapseRetreat = Full.FULL_OPEN_RETREATS.find((retreat) =>
    (Full.COLLAPSE_ROOMS as readonly string[]).includes(retreat.to),
  );

  it('rejects sealing the Z8 collapse retreat behind a flag', () => {
    if (!collapseRetreat) throw new Error('collapse retreat');
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      const room = db.rooms.find((entry) => entry.id === collapseRetreat.room);
      if (!room) throw new Error(collapseRetreat.room);
      for (const exit of room.exits) exit.requires = { flag: `${collapseRetreat.room}_sealed` };
    });
    expect(staticErrors).toContain(
      `full: room ${collapseRetreat.room} must keep an exit without requirements ` +
        '(ceiling collapse never seals the retreat)',
    );
    expect(staticErrors).toContain(
      `full: ${collapseRetreat.label}: exit ${collapseRetreat.room}->${collapseRetreat.to} ` +
        'must not require a flag',
    );
    expect(bfsErrors).toEqual([]);
  });

  it('BFS catches a coal chute gated behind the cellar flag (the chute can never open)', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      eventOf(db, 'ev_coal_chute').if = [{ flag: Full.LOCK_FLAGS.cellar }];
    });
    expect(staticErrors).toEqual([]);
    expectBfsTargets(bfsErrors, ['flag:coal_chute_open']);
  });

  it('rejects a coal chute without the z7_entry return teleport or one depending on lockpicks', () => {
    const noReturn = validateMutated((db) => {
      removeActions(db, 'ev_coal_chute', (action) => 'teleport' in action);
    });
    expect(noReturn.staticErrors).toContain(`full: coal chute must return to ${Full.COAL_CHUTE.room}`);

    const lockpicks = validateMutated((db) => {
      eventOf(db, 'ev_coal_chute').if = [{ hasItem: { item: Full.LOCKPICKS_ITEMS[0], scope: 'any' } }];
    });
    expect(lockpicks.staticErrors).toContain('full: event ev_coal_chute must not depend on lockpicks (coal chute)');
  });

  it('BFS loses Z7/Z8 when neither the code path nor the coal chute can open the cellar', () => {
    const { staticErrors, bfsErrors } = validateMutated((db) => {
      eventOf(db, 'ev_kitchen_hatch').elseIf = [];
      eventOf(db, 'ev_coal_chute').if = [{ flag: Full.LOCK_FLAGS.cellar }];
    });
    expect(staticErrors).toContain(`full: no event opens ${Full.LOCK_FLAGS.cellar}`);
    expect(staticErrors).toContain(`full: goal flag ${Full.LOCK_FLAGS.cellar} is never set`);
    expectBfsTargets(bfsErrors, [
      `flag:${Full.LOCK_FLAGS.cellar}`,
      'flag:coal_chute_open',
      'room:z7_entry',
      'room:z7_vault',
      'room:z8_gallery',
      'room:z8_hall',
      `doc:${Full.FRESCO_07}`,
      `doc:${Full.PROJECTOR.document}`,
    ]);
  });
});
