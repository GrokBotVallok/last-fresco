import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../../src/battle/BattleEngine';
import type { EngineConfig, EngineEnemy, EngineHero } from '../../src/battle/types';
import {
  FLASH_CAMERA_SPARE_CHANCE_PERCENT,
  FLASH_CAMERA_SPARE_ITEM_ID,
  SEVERSKY_PHASE_FOG,
} from '../../src/battle/fullBattleConfig';
import { battleHudModel } from '../../src/ui/battleHud';

function hero(id: string, items: EngineHero['items'] = []): EngineHero {
  return { id, nameKey: `hero.${id}.name`, hp: 20, maxHp: 20, atk: 6, def: 2, spd: 5, prayer: 2, items };
}

function enemy(partial: Partial<EngineEnemy> & Pick<EngineEnemy, 'id' | 'defId'>): EngineEnemy {
  return {
    nameKey: `monster.${partial.defId}.name`,
    hp: 40,
    maxHp: 40,
    atk: 6,
    def: 2,
    spd: 3,
    ...partial,
  };
}

function engineOf(config: Partial<EngineConfig> & Pick<EngineConfig, 'heroes' | 'enemies'>): BattleEngine {
  return new BattleEngine({ rngState: 1, ...config });
}

describe('battle HUD model (#115)', () => {
  it('leaves prototype butler fights without fog, phase or layers labels', () => {
    const engine = engineOf({
      heroes: [hero('gleb')],
      enemies: [enemy({ id: 'boss_butler', defId: 'boss_butler', boss: true, pattern: 'butler' })],
    });
    const hud = battleHudModel(engine, { roomId: 'z3_dining' });
    expect(hud.fogActive).toBe(false);
    expect(hud.phase).toBeNull();
    expect(hud.layersBlocked).toBe(false);
    expect(hud.enemies).toHaveLength(1);
  });

  it('reports damp fog with a text label, not colour alone', () => {
    const engine = engineOf({
      heroes: [hero('lera')],
      enemies: [enemy({ id: 'boss_damp', defId: 'boss_damp', boss: true, pattern: 'damp', fog: true })],
    });
    const hud = battleHudModel(engine, { roomId: 'z5_gazebo' });
    expect(hud.fogActive).toBe(true);
    expect(hud.fogLabelKey).toBe('battle.status.fog');
  });

  it('reports Seversky phase, layers block and summoned shadows', () => {
    const engine = engineOf({
      heroes: [hero('gleb'), hero('lera')],
      enemies: [
        enemy({
          id: 'boss_seversky',
          defId: 'boss_seversky',
          boss: true,
          pattern: 'seversky',
          fog: true,
          summon: { monsterId: 'wet_shadow', count: 'aliveMinusOne' },
          vulnerableAfter: [{ flag: 'read_fresco_07' }],
        }),
      ],
      flags: {},
      summonTemplates: {
        wet_shadow: enemy({ id: 'wet_shadow', defId: 'wet_shadow', hp: 12, maxHp: 12 }),
      },
    });
    const hud = battleHudModel(engine, { roomId: 'z8_hall' });
    expect(hud.phase).toBe(SEVERSKY_PHASE_FOG);
    expect(hud.phaseLabelKey).toBe('battle.status.phase');
    expect(hud.layersBlocked).toBe(true);
    expect(hud.layersLabelKey).toBe('battle.layers');
  });

  it('shows the 50% spare flash chance and studio dictaphone bonus as text', () => {
    const engine = engineOf({
      heroes: [
        hero('lera', [
          {
            id: FLASH_CAMERA_SPARE_ITEM_ID,
            kind: 'flash',
            power: 0,
            consume: false,
            chancePercent: FLASH_CAMERA_SPARE_CHANCE_PERCENT,
            source: 'slot',
          },
        ]),
      ],
      enemies: [enemy({ id: 'wet_shadow', defId: 'wet_shadow' })],
      roomId: 'z4_studio',
    });
    const hud = battleHudModel(engine, { roomId: 'z4_studio', actorId: 'lera' });
    expect(hud.flashSpareChancePercent).toBe(FLASH_CAMERA_SPARE_CHANCE_PERCENT);
    expect(hud.flashSpareHintKey).toBe('battle.flash_spare_chance');
    expect(hud.dictaphoneStudioHintKey).toBe('battle.dictaphone_spare_studio');
  });
});
