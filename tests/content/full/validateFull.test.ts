import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent, type ContentDB } from '../../../src/core/ContentLoader';
import type { Action, EventDef } from '../../../src/core/schemas';
import { validateContent, validateContentDetailed } from '../../../src/systems/ContentValidate';
import * as Full from '../../../src/systems/FullSpec';
import * as Prototype from '../../../src/systems/PrototypeSpec';

const publicRoot = path.resolve('public');
let base: ContentDB;

beforeAll(async () => {
  base = await loadContent(async (file) => readFileSync(path.join(publicRoot, file), 'utf8'));
});

const fullOpts = { fileExists: () => true, mode: 'full' } as const;

function clone(): ContentDB {
  return structuredClone(base);
}

function fullErrors(db: ContentDB): string[] {
  return validateContent(db, fullOpts).filter((error) => error.startsWith('full:'));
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

function qteActionOf(db: ContentDB, eventId: string): Extract<Action, { qte: unknown }> {
  const event = eventOf(db, eventId);
  let found: Extract<Action, { qte: unknown }> | null = null;
  const visit = (actions: Action[] | undefined): void => {
    for (const action of actions ?? []) {
      if ('qte' in action) found = action;
      if ('if' in action) {
        visit(action.if.then);
        visit(action.if.else);
      }
    }
  };
  visit(event.then);
  for (const branch of event.elseIf ?? []) visit(branch.then);
  visit(event.else);
  if (!found) throw new Error(`qte in ${eventId}`);
  return found;
}

describe('FullSpec canonical lists (F0; PLAN-NEXT §3.3)', () => {
  it('declares the full-version entity sets and thresholds', () => {
    expect(Full.FULL_ROOMS).toHaveLength(22);
    expect(Full.FULL_PLAN_ROOM_IDS).toEqual(Full.FULL_ROOMS);
    expect(Full.FULL_ROOMS.slice(0, 9)).toEqual([...Prototype.PROTOTYPE_ROOMS]);
    expect(Full.TRUTH_DOCS).toHaveLength(11);
    expect(Full.NON_TRUTH_DOCS).toHaveLength(6);
    expect(Full.DOC_IDS).toHaveLength(17);
    expect(Full.CASSETTE_IDS).toEqual(['cassette_01', 'cassette_02']);
    expect(Full.MAX_TRUTH_COUNT).toBe(11);
    expect(Full.TRUTH_THRESHOLD).toBe(5);
    expect(Full.FULL_ITEMS).toHaveLength(21);
    expect(Full.FULL_MONSTERS).toHaveLength(6);
    expect(Full.FULL_BOSSES).toEqual(['boss_butler', 'boss_damp', 'boss_keeper', 'boss_seversky']);
    expect(Full.FULL_MONSTER_IDS).toHaveLength(10);
    expect(Full.FULL_ENCOUNTERS).toHaveLength(18);
    expect(Full.FULL_SAVE_ROOMS).toHaveLength(7);
  });

  it('declares the four QTE windows, ending matrix and final-choice contract', () => {
    expect(Object.keys(Full.FULL_QTE)).toEqual(['qte_plaster', 'qte_chandelier', 'qte_glass', 'qte_beam']);
    expect(Full.FULL_QTE.qte_glass).toEqual({ keys: ['Space', 'Enter'], windowMs: 1500, failDamage: 12 });
    expect(Full.FULL_QTE.qte_beam).toEqual({ keys: ['Space', 'Enter'], windowMs: 1200, failDamage: 14 });
    expect(Full.ENDING_IDS).toEqual([
      'ending_0',
      'ending_1',
      'ending_2',
      'ending_3',
      'ending_4',
      'ending_5',
    ]);
    expect(Full.ENDING_RULES.map((rule) => rule.id)).toEqual([
      'ending_0',
      'ending_5',
      'ending_4',
      'ending_3',
      'ending_2',
      'ending_1',
    ]);
    expect(Full.FINAL_CHOICES).toEqual(['finish', 'leave']);
    expect(Full.SEVERSKY_DEAD_FLAG).toBe('boss_seversky_dead');
  });

  it('declares the locked-exit and open-retreat tables', () => {
    expect(Full.FULL_LOCKED_EXITS.map((exit) => `${exit.room}->${exit.to}`)).toEqual([
      'z4_corridor->z5_greenhouse',
      'z5_greenhouse->z4_corridor',
      'z5_gazebo->z6_stairs',
      'z6_stairs->z5_gazebo',
      'z7_vault->z8_gallery',
      'z8_gallery->z8_hall',
    ]);
    expect(Full.FULL_OPEN_RETREATS.map((exit) => `${exit.room}->${exit.to}`)).toEqual([
      'z7_entry->z2_kitchen',
      'z8_gallery->z7_vault',
      'z8_hall->z8_gallery',
    ]);
  });

  it('lists the full asset pack on top of the prototype baseline', () => {
    for (const asset of [
      'art/sprites/boss_damp.webp',
      'art/sprites/boss_keeper.webp',
      'art/sprites/boss_seversky.webp',
      'art/sprites/wall_crawler.webp',
      'art/notes/cassette_01.webp',
      'art/frescoes/fresco_07_revealed.webp',
      'audio/amb_z8.wav',
      'audio/sfx_glass.wav',
    ]) {
      expect(Full.ASSETS, asset).toContain(asset);
    }
    for (const asset of Prototype.ASSETS) expect(Full.ASSETS, asset).toContain(asset);
  });

  it('mirrors the shipped full pack exactly (rooms, documents, items, monsters, encounters, endings, plan)', () => {
    expect(base.rooms.map((room) => room.id).sort()).toEqual([...Full.FULL_ROOMS].sort());
    expect(base.notes.map((note) => note.id).sort()).toEqual([...Full.DOC_IDS].sort());
    expect(base.notes.filter((note) => note.truth === 1).map((note) => note.id).sort()).toEqual(
      [...Full.TRUTH_DOCS].sort(),
    );
    expect(base.items.map((item) => item.id).sort()).toEqual([...Full.FULL_ITEMS].sort());
    expect(base.monsters.map((monster) => monster.id).sort()).toEqual([...Full.FULL_MONSTER_IDS].sort());
    expect(base.encounters.map((entry) => entry.id).sort()).toEqual([...Full.FULL_ENCOUNTERS].sort());
    expect(base.endings.map((ending) => ending.id).sort()).toEqual([...Full.ENDING_IDS].sort());
    expect(base.plan?.rooms.map((room) => room.id).sort()).toEqual([...Full.FULL_PLAN_ROOM_IDS].sort());
    expect(base.plan?.fog).toEqual([]);
  });
});

describe('validateFull — positive run', () => {
  it('accepts the full public pack in full mode with no errors', () => {
    const detailed = validateContentDetailed(base, fullOpts);
    expect(detailed.mode).toBe('full');
    expect(detailed.errors).toEqual([]);
    expect(validateContent(base, fullOpts)).toEqual([]);
  });

  it('runs well under the ~3 s budget', () => {
    const started = performance.now();
    const errors = validateContent(base, fullOpts);
    const elapsed = performance.now() - started;
    expect(errors).toEqual([]);
    expect(elapsed).toBeLessThan(3000);
  });
});

describe('validateFull — canonical set mutations', () => {
  it('rejects a pack without flash_camera_spare or key_tower', () => {
    const missingFlash = clone();
    missingFlash.items = missingFlash.items.filter((item) => item.id !== 'flash_camera_spare');
    expect(fullErrors(missingFlash)).toContain('full: missing item flash_camera_spare');

    const missingKey = clone();
    missingKey.items = missingKey.items.filter((item) => item.id !== 'key_tower');
    expect(fullErrors(missingKey)).toContain('full: missing item key_tower');
  });

  it('rejects an ending table without ending_5 or with wrong rule order/content', () => {
    const missingEnding = clone();
    missingEnding.endings = missingEnding.endings.filter((ending) => ending.id !== 'ending_5');
    expect(fullErrors(missingEnding)).toContain('full: missing ending ending_5');

    const wrongWhen = clone();
    const ending5 = wrongWhen.endings.find((ending) => ending.id === 'ending_5');
    if (!ending5) throw new Error('ending_5');
    ending5.when = { survivors: 5 };
    expect(fullErrors(wrongWhen).some((error) => error.includes('ending ending_5 when must be'))).toBe(true);
  });

  it('rejects a plan with fog (full version has 22 rooms and no east-wing fog)', () => {
    const db = clone();
    if (!db.plan) throw new Error('plan');
    db.plan.fog.push({ id: 'east_wing', labelKey: 'room.z1_porch', x: 0, y: 0, w: 10, h: 10 });
    expect(fullErrors(db)).toContain('full: plan fog must be empty');
  });
});

describe('validateFull — truth_count contract', () => {
  it('rejects a truth document without truth:1', () => {
    const db = clone();
    const note = db.notes.find((entry) => entry.id === 'fresco_03');
    if (!note) throw new Error('fresco_03');
    note.truth = 0;
    expect(fullErrors(db)).toContain('full: note fresco_03 must have truth:1');
  });

  it('rejects a truth record flag without incCounter truth_count', () => {
    const db = clone();
    removeActions(db, 'ev_note_02', (action) => 'incCounter' in action);
    expect(fullErrors(db)).toContain('full: event ev_note_02 with record_note_02 must incCounter truth_count');
  });

  it('rejects truth_count increments that are not tied to a truth document', () => {
    const db = clone();
    eventOf(db, 'ev_note_01').then.push({
      incCounter: { name: 'truth_count', by: 1, onceFlag: 'record_note_01' },
    });
    expect(
      fullErrors(db).some((error) => error.includes('truth_count increment must be one-shot with record_<truth document>')),
    ).toBe(true);
  });
});

describe('validateFull — endings, test saves and final choice', () => {
  it('requires ending_3 test saves for all three text variants', () => {
    const db = clone();
    db.testSaves = db.testSaves.filter((spec) => spec.id !== 'ending_3_left');
    expect(fullErrors(db)).toContain('full: ending_3 test saves must cover text variant 2');
  });

  it('requires finish/leave actions and the truth/seversky gates', () => {
    const db = clone();
    removeActions(db, 'ev_final_leave', (action) => 'setFinalChoice' in action);
    const choice = eventOf(db, 'ev_final_choice');
    choice.elseIf = (choice.elseIf ?? []).filter((branch) => !JSON.stringify(branch.if).includes('truthAtLeast'));
    const errors = fullErrors(db);
    expect(errors).toContain('full: missing setFinalChoice action for leave');
    expect(errors).toContain('full: final choice must be gated by truthAtLeast 5');
  });

  it('binds the truth gate to the final-choice event, not to any other event', () => {
    const db = clone();
    const choice = eventOf(db, 'ev_final_choice');
    choice.elseIf = (choice.elseIf ?? []).filter((branch) => !JSON.stringify(branch.if).includes('truthAtLeast'));
    const note = eventOf(db, 'ev_note_01');
    note.if = [...(note.if ?? []), { truthAtLeast: 5 }];
    expect(fullErrors(db)).toContain('full: final choice must be gated by truthAtLeast 5');
  });

  it('binds the boss_seversky_dead gate to the final-choice event', () => {
    const db = clone();
    const choice = eventOf(db, 'ev_final_choice');
    delete choice.if;
    const note = eventOf(db, 'ev_note_01');
    note.if = [...(note.if ?? []), { flag: 'boss_seversky_dead' }];
    expect(fullErrors(db)).toContain('full: final choice must be gated by boss_seversky_dead');
  });

  it('accepts the truth gate nested inside anyOf/allOf', () => {
    const db = clone();
    const choice = eventOf(db, 'ev_final_choice');
    const branch = choice.elseIf?.[2];
    if (!branch) throw new Error('ev_final_choice branch');
    branch.if = [{ allOf: [{ anyOf: [{ truthAtLeast: 5 }] }] }];
    expect(fullErrors(db)).toEqual([]);
  });
});

describe('validateFull — boss_seversky vulnerability branches', () => {
  it('rejects vulnerability with only one branch', () => {
    const db = clone();
    const seversky = db.monsters.find((monster) => monster.id === 'boss_seversky');
    if (!seversky) throw new Error('boss_seversky');
    seversky.vulnerableAfter = [{ cassetteHeard: 'cassette_01' }];
    expect(fullErrors(db)).toContain('full: monster boss_seversky vulnerability must include flag read_fresco_07');
  });

  it('rejects removing the cassette_01 playback in z4_studio', () => {
    const db = clone();
    removeActions(
      db,
      'ev_dictaphone_spare',
      (action) =>
        'if' in action &&
        action.if.then.some((entry) => 'playCassette' in entry && entry.playCassette === 'cassette_01'),
    );
    expect(fullErrors(db)).toContain(
      'full: room z4_studio must let any hero play cassette_01 (dictaphone_spare is always available)',
    );
  });

  it('rejects a fresco_07 branch gated by a specific hero', () => {
    const db = clone();
    const fresco = eventOf(db, 'ev_fresco_07');
    fresco.if = [...(fresco.if ?? []), { heroAlive: 'lera' }];
    expect(fullErrors(db)).toContain(
      'full: boss_seversky fresco_07 branch must be reachable without a specific hero (flash_camera or flash_camera_spare)',
    );
  });
});

describe('validateFull — QTE and mandatory garden_scarecrow fight', () => {
  it('rejects wrong qte_glass / qte_beam parameters', () => {
    const glass = clone();
    qteActionOf(glass, 'ev_qte_glass').qte.windowMs = 1000;
    expect(fullErrors(glass)).toContain('full: qte_glass windowMs must be 1500');

    const beam = clone();
    qteActionOf(beam, 'ev_qte_beam').qte.onFail = [{ damage: { target: 'leader', amount: 10 } }];
    expect(fullErrors(beam)).toContain('full: qte_beam onFail must damage leader by 14');
  });

  it('rejects qte_glass without the mandatory garden_scarecrow battle', () => {
    const db = clone();
    removeActions(
      db,
      'ev_scarecrow_fight',
      (action) => 'startBattle' in action && action.startBattle.encounter === 'enc_z5_scarecrow',
    );
    expect(
      fullErrors(db).some((error) =>
        error.includes('running qte_glass must trigger the mandatory enc_z5_scarecrow battle'),
      ),
    ).toBe(true);
  });
});

describe('validateFull — doors without lockpicks and boss rewards', () => {
  it('rejects opening the Z5 door with lockpicks', () => {
    const db = clone();
    const glass = eventOf(db, 'ev_greenhouse_glass');
    glass.if = [...(glass.if ?? []), { hasItem: { item: 'lockpicks', scope: 'group' } }];
    expect(fullErrors(db)).toContain(
      'full: event ev_greenhouse_glass must not open lock_garden_open with lockpicks',
    );
  });

  it('rejects opening the Z7 door (lock_cellar) with lockpicks', () => {
    const db = clone();
    const hatch = eventOf(db, 'ev_kitchen_hatch');
    const branch = hatch.elseIf?.[0];
    if (!branch) throw new Error('ev_kitchen_hatch branch');
    branch.if.push({ hasItem: { item: 'lockpicks', scope: 'group' } });
    expect(fullErrors(db)).toContain('full: event ev_kitchen_hatch must not open lock_cellar_open with lockpicks');
  });

  it('rejects a coal chute that depends on lockpicks', () => {
    const db = clone();
    eventOf(db, 'ev_coal_chute').if = [{ hasItem: { item: 'lockpicks', scope: 'any' } }];
    expect(fullErrors(db)).toContain('full: event ev_coal_chute must not depend on lockpicks (coal chute)');
  });

  it('rejects a coal chute that does not return to z7_entry', () => {
    const db = clone();
    removeActions(db, 'ev_coal_chute', (action) => 'teleport' in action);
    expect(fullErrors(db)).toContain('full: coal chute must return to z7_entry');
  });

  it('rejects sealing the Z8 collapse retreat behind a flag', () => {
    const db = clone();
    const hall = db.rooms.find((room) => room.id === 'z8_hall');
    if (!hall) throw new Error('z8_hall');
    for (const exit of hall.exits) exit.requires = { flag: 'z8_hall_seen' };
    expect(fullErrors(db)).toContain(
      'full: room z8_hall must keep an exit without requirements (ceiling collapse never seals the retreat)',
    );
  });

  it('rejects lock_hall without consuming both keys', () => {
    const db = clone();
    removeActions(db, 'ev_lock_hall', (action) => 'removeItem' in action && action.removeItem.item === 'key_hall_2');
    expect(fullErrors(db)).toContain(
      'full: lock_hall_open must require key_hall_1 and key_hall_2 and consume both',
    );
  });

  it('rejects a boss victory without its reward', () => {
    const db = clone();
    removeActions(
      db,
      'ev_boss_damp_victory',
      (action) => 'giveItem' in action && action.giveItem.item === 'key_tower',
    );
    expect(fullErrors(db)).toContain('full: boss boss_damp victory must award key_tower');
  });
});

describe('validateFull — items, mechanics and assets', () => {
  it('keeps dictaphone_spare to z4_studio only', () => {
    const db = clone();
    const item = db.items.find((entry) => entry.id === 'dictaphone_spare');
    if (!item?.battleEffect) throw new Error('dictaphone_spare');
    item.battleEffect.studioOnly = 'z4_corridor';
    expect(fullErrors(db)).toContain('full: item dictaphone_spare studioOnly must be z4_studio');
  });

  it('rejects repaint reveal without flash_camera / flash_camera_spare', () => {
    const db = clone();
    eventOf(db, 'ev_repaint_flash').if = [{ flag: 'z6_top_seen' }];
    expect(fullErrors(db)).toContain(
      'full: repaint reveal must be triggered by flash_camera or flash_camera_spare',
    );
  });

  it('requires the pump rhythm to be solvable without the dictaphone', () => {
    const db = clone();
    const pump = eventOf(db, 'ev_pump_panel');
    delete pump.else;
    expect(fullErrors(db)).toContain('full: room z5_pumproom must allow solving the pump rhythm without dictaphone');
  });

  it('requires the projector to consume lens_tower + cassette_01', () => {
    const db = clone();
    const projector = eventOf(db, 'ev_projector');
    const branch = projector.elseIf?.[0];
    if (!branch) throw new Error('ev_projector branch');
    branch.if = [{ hasItem: { item: 'lens_tower', scope: 'bag' } }];
    expect(fullErrors(db)).toContain(
      'full: projector in z8_gallery must require lens_tower + cassette_01 and set a niche flag',
    );
  });

  it('reports a never-set goal flag', () => {
    const db = clone();
    removeActions(db, 'ev_pump_panel', (action) => 'setFlag' in action && action.setFlag === 'z5_pump_solved');
    expect(fullErrors(db)).toContain('full: goal flag z5_pump_solved is never set');
  });

  it('checks the explicit asset list', () => {
    const errors = validateContent(base, {
      fileExists: (file) => file !== 'art/sprites/boss_damp.webp',
      mode: 'full',
    });
    expect(errors).toContain('full: missing asset art/sprites/boss_damp.webp');
  });
});
