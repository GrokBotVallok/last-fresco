import { describe, expect, it } from 'vitest';
import type { ContentDB } from '../../src/core/ContentLoader';
import type { Action, EventDef } from '../../src/core/schemas';
import { validateContent, validateContentDetailed } from '../../src/systems/ContentValidate';
import { validatePrototypeBfs, simulateSubset } from '../../src/systems/PrototypeValidator';
import { ALL_ROOMS, GOAL_FLAGS, HERO_IDS } from '../../src/systems/PrototypeSpec';
import { buildLegacyContent, buildPrototypeContent, clonePrototype } from './prototypeFixture';

const opts = { fileExists: () => true } as const;

describe('ContentValidate tileset contract (issue #43)', () => {
  it('accepts the real 2066x1034 x16 tileset (2 px gutter) and rejects a 128x64 sheet for 256px tiles', () => {
    const db = buildPrototypeContent();
    expect(validateContent(db, opts)).toEqual([]);
    expect(
      validateContent(db, {
        ...opts,
        imageSize: () => ({ width: 2066, height: 1034 }),
      }),
    ).toEqual([]);
    const tooSmall = validateContent(db, {
      ...opts,
      imageSize: () => ({ width: 128, height: 64 }),
    });
    expect(tooSmall.some((error) => error.includes('tileset image is 128x64, expected 2066x1034'))).toBe(true);
  });

  it('rejects mismatched tileset tile size, grid metadata and margin/spacing', () => {
    const wrongTile = buildPrototypeContent();
    const room = wrongTile.runtime[0];
    if (!room) throw new Error('runtime');
    room.tilesetTileWidth = 8;
    expect(validateContent(wrongTile, opts).some((error) => error.includes('tileset tile size must be'))).toBe(true);

    const wrongGrid = buildPrototypeContent();
    const gridRoom = wrongGrid.runtime[0];
    if (!gridRoom) throw new Error('runtime');
    gridRoom.tilesetImageWidth = 128;
    gridRoom.tilesetImageHeight = 64;
    expect(
      validateContent(wrongGrid, opts).some((error) => error.includes('does not slice into 256x256 tiles')),
    ).toBe(true);

    const badPadding = buildPrototypeContent();
    const padded = badPadding.runtime[0];
    if (!padded) throw new Error('runtime');
    padded.tilesetMargin = 3;
    padded.tilesetSpacing = 1;
    expect(
      validateContent(badPadding, opts).some((error) => error.includes('does not slice into 256x256 tiles')),
    ).toBe(true);
  });
});

function eventOf(db: ContentDB, id: string): EventDef {
  const event = db.events.find((entry) => entry.id === id);
  if (!event) throw new Error(`event ${id}`);
  return event;
}

function walk(actions: Action[] | undefined, visit: (action: Action) => void): void {
  if (!actions) return;
  for (const action of actions) {
    visit(action);
    if ('qte' in action) {
      walk(action.qte.onPass, visit);
      walk(action.qte.onFail, visit);
    } else if ('if' in action) {
      walk(action.if.then, visit);
      walk(action.if.else, visit);
    }
  }
}

function walkEvent(event: EventDef, visit: (action: Action) => void): void {
  walk(event.then, visit);
  for (const branch of event.elseIf ?? []) walk(branch.then, visit);
  walk(event.else, visit);
}

function failedSubsets(errors: string[]): string[] {
  return errors
    .filter((error) => error.startsWith('prototype BFS: subset '))
    .map((error) => {
      const match = /^prototype BFS: subset \[(.*?)\]/.exec(error);
      if (!match) throw new Error(`unparsable BFS error: ${error}`);
      return match[1] ?? '';
    })
    .sort();
}

function expectedSubsetsWithout(excluded: readonly string[]): string[] {
  const candidates = HERO_IDS.filter((hero) => !excluded.includes(hero));
  const subsets: string[] = [];
  for (let mask = 1; mask < 1 << candidates.length; mask += 1) {
    subsets.push(candidates.filter((_, index) => (mask & (1 << index)) !== 0).join(','));
  }
  return subsets.sort();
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

describe('ContentValidate v2 — prototype mode', () => {
  it('accepts a correct prototype content database', () => {
    const db = buildPrototypeContent();
    const detailed = validateContentDetailed(db, opts);
    expect(detailed.mode).toBe('prototype');
    expect(detailed.errors).toEqual([]);
  });

  it('proves all 31 non-empty living-hero subsets reach the prototype end', () => {
    const db = buildPrototypeContent();
    expect(validatePrototypeBfs(db)).toEqual([]);
    for (let mask = 1; mask < 1 << HERO_IDS.length; mask += 1) {
      const alive = HERO_IDS.filter((_, index) => (mask & (1 << index)) !== 0);
      const result = simulateSubset(db, alive);
      for (const flag of GOAL_FLAGS) expect(result.flags.has(flag), `[${alive.join(',')}] ${flag}`).toBe(true);
      for (const room of ALL_ROOMS) expect(result.reachedRooms.has(room), `[${alive.join(',')}] ${room}`).toBe(true);
      expect(result.prototypeEnd, `[${alive.join(',')}] prototypeEnd`).toBe(true);
    }
  });

  it('rejects a synthetic legacy-slice fixture in prototype mode (generic rules accept it in full mode)', () => {
    const legacy = buildLegacyContent();
    // Full mode runs validateGeneric + validateFull: the legacy slice is generic-valid and
    // rejected only by the full-version canonical checks (prefixed `full:`).
    const fullErrors = validateContent(legacy, { ...opts, mode: 'full' });
    expect(fullErrors.length).toBeGreaterThan(0);
    expect(fullErrors.every((error) => error.startsWith('full:') || error.startsWith('full BFS:'))).toBe(true);
    const errors = validateContent(legacy, opts);
    expect(errors.some((error) => error.includes('prototype: missing hero mark'))).toBe(true);
    expect(errors.some((error) => error.includes('prototype: unexpected hero lev'))).toBe(true);
    expect(errors.some((error) => error.includes('prototype: legacy flag fresco_truth_seen'))).toBe(true);
  });

  it('BFS catches exactly the gleb-dead subsets when the spare thermal lamp is removed', () => {
    const db = clonePrototype();
    removeActions(
      db,
      'ev_box_equipment',
      (action) => 'giveItem' in action && action.giveItem.item === 'thermal_lamp_spare',
    );
    const errors = validateContent(db, opts);
    expect(failedSubsets(errors)).toEqual(expectedSubsetsWithout(['gleb']));
    expect(errors.some((error) => error.includes('thermal_lamp_spare'))).toBe(true);
  });

  it('BFS catches exactly the timur-dead subsets when the spare restorer kit is removed', () => {
    const db = clonePrototype();
    removeActions(
      db,
      'ev_box_restorer_spare',
      (action) => 'giveItem' in action && action.giveItem.item === 'restorer_kit_spare',
    );
    const errors = validateContent(db, opts);
    expect(failedSubsets(errors)).toEqual(expectedSubsetsWithout(['timur']));
    expect(errors.some((error) => error.includes('restorer_kit_spare'))).toBe(true);
  });

  it('BFS catches exactly the sonya-dead subsets when both spare lockpicks and the key are removed', () => {
    const db = clonePrototype();
    removeActions(
      db,
      'ev_z2_hook_spare',
      (action) => 'giveItem' in action && action.giveItem.item === 'lockpicks_spare',
    );
    removeActions(
      db,
      'ev_pantry_key',
      (action) => 'giveItem' in action && action.giveItem.item === 'key_parlor',
    );
    const errors = validateContent(db, opts);
    expect(failedSubsets(errors)).toEqual(expectedSubsetsWithout(['sonya']));
    expect(errors.some((error) => error.includes('lock_parlor_open'))).toBe(true);
  });

  it('does not apply then and else of one event in the same application', () => {
    const db = clonePrototype();
    const beam = eventOf(db, 'ev_z2_beam');
    beam.if = [{ flagNot: 'beam_flag' }];
    beam.then = [{ setFlag: 'beam_flag' }];
    beam.else = [{ giveItem: { item: 'thermal_lamp_spare', to: 'bag' } }];
    // Remove the real spare path so only the erroneous else grant could help gleb-less subsets.
    removeActions(
      db,
      'ev_box_equipment',
      (action) => 'giveItem' in action && action.giveItem.item === 'thermal_lamp_spare',
    );
    const errors = validateContent(db, opts);
    // The else branch must not fire on the same trigger/snapshot as then.
    expect(errors.some((error) => error.includes('item:thermal_lamp_spare'))).toBe(true);
  });

  it('static spec catches a missing canonical item (key_parlor)', () => {
    const db = clonePrototype();
    db.items = db.items.filter((item) => item.id !== 'key_parlor');
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('prototype: missing item key_parlor'))).toBe(true);
  });

  it('rejects heroAlive (and heroDead) conditions on the critical path', () => {
    const db = clonePrototype();
    const corridorDoor = eventOf(db, 'ev_z1_corridor_door');
    corridorDoor.if = [...(corridorDoor.if ?? []), { heroAlive: 'gleb' }];
    const errors = validateContent(db, opts);
    expect(
      errors.some((error) => error.includes('heroAlive condition is forbidden on the critical path')),
    ).toBe(true);
  });

  it('rejects wrong qte_plaster timing and keys', () => {
    const db = clonePrototype();
    const corridor = eventOf(db, 'ev_z2_corridor_first');
    walkEvent(corridor, (action) => {
      if ('qte' in action && action.qte.id === 'qte_plaster') {
        action.qte.windowMs = 1000;
        action.qte.keys = ['Space'];
      }
    });
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('qte_plaster windowMs must be 1500'))).toBe(true);
    expect(errors.some((error) => error.includes('qte_plaster keys must include Enter'))).toBe(true);
  });

  it('rejects a boss encounter without noFlee', () => {
    const db = clonePrototype();
    const encounter = db.encounters.find((entry) => entry.id === 'enc_butler');
    if (!encounter) throw new Error('enc_butler');
    encounter.noFlee = false;
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('enc_butler must have noFlee:true'))).toBe(true);
  });

  it('rejects a service window long action without fast duration', () => {
    const db = clonePrototype();
    const service = eventOf(db, 'ev_service_window');
    walkEvent(service, (action) => {
      if ('longAction' in action && action.longAction.id === 'climb_window') {
        delete action.longAction.fastDurationMs;
      }
    });
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('ev_service_window must contain longAction'))).toBe(true);
  });

  it('rejects chandelier rope without the 600/900/900/4000 priority branches', () => {
    const db = clonePrototype();
    const rope = eventOf(db, 'ev_chandelier_rope');
    walkEvent(rope, (action) => {
      if ('longAction' in action && action.longAction.durationMs === 900) {
        action.longAction.durationMs = 1000;
      }
    });
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('ev_chandelier_rope must contain longAction 900 ms'))).toBe(true);
  });

  it('rejects truth documents without record flag / truth_count counter', () => {
    const db = clonePrototype();
    const note = eventOf(db, 'ev_note_02');
    removeActions(
      db,
      'ev_note_02',
      (action) => 'incCounter' in action,
    );
    void note;
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('record_note_02') && error.includes('truth_count'))).toBe(true);
  });

  it('rejects incorrect notes truth flags', () => {
    const db = clonePrototype();
    const note = db.notes.find((entry) => entry.id === 'note_01');
    if (!note) throw new Error('note_01');
    note.truth = 1;
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('note note_01 must not have truth:1'))).toBe(true);
  });

  it('catches a z2_corridor without a separating beam wall', () => {
    const db = clonePrototype();
    const corridor = db.runtime.find((room) => room.id === 'z2_corridor');
    if (!corridor) throw new Error('z2_corridor runtime');
    corridor.blocked[1]![18] = false;
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('z2_corridor beam must separate west and east components'))).toBe(
      true,
    );
  });

  it('rejects legacy flags and unknown flag references', () => {
    const db = clonePrototype();
    const intro = eventOf(db, 'ev_intro_porch');
    intro.if = [{ flag: 'hall_door_open' }];
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('prototype: legacy flag hall_door_open'))).toBe(true);
    const db2 = clonePrototype();
    eventOf(db2, 'ev_intro_porch').if = [{ flag: 'never_set_flag' }];
    const errors2 = validateContent(db2, opts);
    expect(errors2.some((error) => error.includes('prototype: unknown flag never_set_flag'))).toBe(true);
  });

  it('does not run prototype-only checks in full mode', () => {
    const db = clonePrototype();
    const encounter = db.encounters.find((entry) => entry.id === 'enc_butler');
    if (!encounter) throw new Error('enc_butler');
    encounter.noFlee = false;
    const errors = validateContent(db, { ...opts, mode: 'full' });
    expect(errors.some((error) => error.startsWith('prototype:'))).toBe(false);
    // Full-mode checks do run on a prototype-sized pack (it is not the full 22-room set);
    // the broken enc_butler contract is now reported by validateFull (full: prefix), not in prototype mode.
    expect(errors).toContain('full: encounter enc_butler must have noFlee:true');
    expect(errors.some((error) => error.startsWith('full: missing room'))).toBe(true);
  });

  it('rejects a 24x16 map in prototype mode', () => {
    const db = clonePrototype();
    const runtime = db.runtime.find((room) => room.id === 'z1_porch');
    if (!runtime) throw new Error('runtime');
    runtime.width = 24;
    runtime.height = 16;
    const errors = validateContent(db, opts);
    expect(errors.some((error) => error.includes('map size z1_porch must be 30x14'))).toBe(true);
    const fullErrors = validateContent(db, { ...opts, mode: 'full' });
    expect(fullErrors.some((error) => error.includes('map size z1_porch must be 30x14'))).toBe(true);
  });
});
