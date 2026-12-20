import uiSpritesheets from '../uiSpritesheets.json';
import { isLowHp } from './hud';

/** Portrait sheet columns: one frame per hero (src/uiSpritesheets.json, #61). */
export const PORTRAIT_COLUMNS = uiSpritesheets.sheets.portraits.targetColumns;
/** Row 0 of portraits.webp: normal expression, frames `portraitRow`. */
export const PORTRAIT_EXPR_NORMAL = 0;
/** Row 1 of portraits.webp: scared expression, frames `portraitRow + PORTRAIT_COLUMNS`. */
export const PORTRAIT_EXPR_SCARED = 1;
/** Row 2 of portraits.webp: hurt expression, frames `portraitRow + PORTRAIT_COLUMNS * 2`. */
export const PORTRAIT_EXPR_HURT = 2;

export type PortraitExpression = 'normal' | 'scared' | 'hurt';

const EXPRESSION_ROW: Record<PortraitExpression, number> = {
  normal: PORTRAIT_EXPR_NORMAL,
  scared: PORTRAIT_EXPR_SCARED,
  hurt: PORTRAIT_EXPR_HURT,
};

/** Modes that count as anxious / dangerous when the scene can see them (#61). */
const SCARED_MODES = new Set(['battle', 'qte', 'dialog']);

export function portraitScaredFromMode(mode: string): boolean {
  return SCARED_MODES.has(mode);
}

/**
 * Hurt wins over scared: HP below the same HUD threshold (`LOW_HP_RATIO`)
 * shows the hurt row even during battle or a dangerous event.
 */
export function portraitExpression(input: {
  hp: number;
  maxHp: number;
  scared?: boolean;
}): PortraitExpression {
  if (isLowHp(input.hp, input.maxHp)) return 'hurt';
  if (input.scared) return 'scared';
  return 'normal';
}

/** Spritesheet frame index for a hero column and expression row. */
export function portraitFrame(portraitRow: number, expression: PortraitExpression): number {
  return portraitRow + EXPRESSION_ROW[expression] * PORTRAIT_COLUMNS;
}

/** Frame for a living or fallen hero given HP and whether the current mode is scared. */
export function heroPortraitFrame(
  portraitRow: number,
  hp: number,
  maxHp: number,
  scared = false,
): number {
  return portraitFrame(portraitRow, portraitExpression({ hp, maxHp, scared }));
}
