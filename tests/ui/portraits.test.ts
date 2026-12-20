import { describe, expect, it } from 'vitest';
import { LOW_HP_RATIO } from '../../src/ui/hud';
import {
  PORTRAIT_COLUMNS,
  PORTRAIT_EXPR_HURT,
  PORTRAIT_EXPR_NORMAL,
  PORTRAIT_EXPR_SCARED,
  portraitExpression,
  portraitFrame,
  portraitScaredFromMode,
} from '../../src/ui/portraits';

describe('portrait expression frames (#61)', () => {
  it('maps the three sheet rows without magic frame offsets', () => {
    expect(PORTRAIT_COLUMNS).toBe(5);
    expect(PORTRAIT_EXPR_NORMAL).toBe(0);
    expect(PORTRAIT_EXPR_SCARED).toBe(1);
    expect(PORTRAIT_EXPR_HURT).toBe(2);
    expect(portraitFrame(0, 'normal')).toBe(0);
    expect(portraitFrame(4, 'normal')).toBe(4);
    expect(portraitFrame(0, 'scared')).toBe(PORTRAIT_COLUMNS);
    expect(portraitFrame(3, 'scared')).toBe(3 + PORTRAIT_COLUMNS);
    expect(portraitFrame(0, 'hurt')).toBe(PORTRAIT_COLUMNS * PORTRAIT_EXPR_HURT);
    expect(portraitFrame(2, 'hurt')).toBe(2 + PORTRAIT_COLUMNS * 2);
  });

  it('prefers hurt below the HUD low-HP ratio, then scared, otherwise normal', () => {
    expect(LOW_HP_RATIO).toBe(0.3);
    expect(portraitExpression({ hp: 13, maxHp: 44, scared: true })).toBe('hurt');
    expect(portraitExpression({ hp: 14, maxHp: 44, scared: true })).toBe('scared');
    expect(portraitExpression({ hp: 14, maxHp: 44, scared: false })).toBe('normal');
    expect(portraitExpression({ hp: 44, maxHp: 44 })).toBe('normal');
    expect(portraitExpression({ hp: 0, maxHp: 44 })).toBe('hurt');
  });

  it('treats battle, QTE and dialog as scared when that mode is available', () => {
    expect(portraitScaredFromMode('battle')).toBe(true);
    expect(portraitScaredFromMode('qte')).toBe(true);
    expect(portraitScaredFromMode('dialog')).toBe(true);
    expect(portraitScaredFromMode('explore')).toBe(false);
    expect(portraitScaredFromMode('inventory')).toBe(false);
    expect(portraitScaredFromMode('groups')).toBe(false);
  });
});
