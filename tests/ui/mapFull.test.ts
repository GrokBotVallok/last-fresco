import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/core/ContentLoader';
import { createNewGame } from '../../src/systems/GameFactory';
import { mapModel } from '../../src/ui/views';
import { MAP_LAYOUT } from '../../src/ui/modalLayout';
import { SCREEN_H, SCREEN_W } from '../../src/core/constants';

describe('map plan of the full version (#116)', () => {
  it('draws all 22 rooms from public/content/plan.json without fog', async () => {
    const db = await loadContent(async (file) => readFileSync(path.resolve('public', file), 'utf8'));
    const state = createNewGame(db, 1);
    const model = mapModel(state, db, db.i18n);
    expect(model.rooms).toHaveLength(22);
    expect(model.fog).toEqual([]);
    expect(model.rooms.map((room) => room.id)).toContain('z8_hall');
    const scale = Math.min(MAP_LAYOUT.area.width / model.width, MAP_LAYOUT.area.height / model.height);
    expect(model.width * scale).toBeLessThanOrEqual(MAP_LAYOUT.area.width);
    expect(model.height * scale).toBeLessThanOrEqual(MAP_LAYOUT.area.height);
    expect(MAP_LAYOUT.area.x + MAP_LAYOUT.area.width).toBeLessThanOrEqual(SCREEN_W);
    expect(MAP_LAYOUT.area.y + MAP_LAYOUT.area.height).toBeLessThanOrEqual(SCREEN_H);
  });
});
