import {
  REPAINT_PALETTE_HEX,
  REPAINT_ROOM_ID,
  REPAINT_STATE_REVEALED,
  REPAINT_STATE_SHIFTED,
} from '../core/repaintConfig';
import type { GameState } from '../core/schemas';
import { isTrueLayerRevealed } from '../systems/RepaintSystem';
import type { SettingsData } from './settings';

/** Overlay alpha of the shifted painted layer (doc1 §3 cold wash). */
export const REPAINT_OVERLAY_ALPHA = 0.38;
/** Reduced overlay when flashes or animations are toned down (DESIGN.md §3.3). */
export const REPAINT_OVERLAY_ALPHA_REDUCED = 0.16;
/** True-layer frame outline colour index 7 from the art-bible palette. */
export const REPAINT_TRUE_FRAME_HEX = REPAINT_PALETTE_HEX[7];
/** Cold wash colour index 14 used while the layer is shifted. */
export const REPAINT_SHIFT_WASH_HEX = REPAINT_PALETTE_HEX[14];

export interface RepaintVisual {
  visible: boolean;
  layer: typeof REPAINT_STATE_SHIFTED | typeof REPAINT_STATE_REVEALED | null;
  overlayAlpha: number;
  washHex: string;
  frameHex: string;
  labelKey: string | null;
}

function hexToFill(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}

export function repaintFill(hex: string): number {
  return hexToFill(hex);
}

/**
 * Deterministic overlay for `z6_top`. Reads `state.repaint` only; never writes
 * GameState, collisions or saves.
 */
export function repaintVisual(
  state: GameState,
  roomId: string,
  settings: Pick<SettingsData, 'reduceFlashes' | 'reduceAnimations'>,
): RepaintVisual {
  const hidden: RepaintVisual = {
    visible: false,
    layer: null,
    overlayAlpha: 0,
    washHex: REPAINT_SHIFT_WASH_HEX,
    frameHex: REPAINT_TRUE_FRAME_HEX,
    labelKey: null,
  };
  if (roomId !== REPAINT_ROOM_ID) return hidden;
  const layerState = state.repaint[roomId];
  if (!layerState) return hidden;
  const revealed = isTrueLayerRevealed(state, roomId);
  const reduced = settings.reduceFlashes || settings.reduceAnimations;
  return {
    visible: true,
    layer: revealed ? REPAINT_STATE_REVEALED : REPAINT_STATE_SHIFTED,
    overlayAlpha: reduced ? REPAINT_OVERLAY_ALPHA_REDUCED : REPAINT_OVERLAY_ALPHA,
    washHex: revealed ? REPAINT_TRUE_FRAME_HEX : REPAINT_SHIFT_WASH_HEX,
    frameHex: REPAINT_TRUE_FRAME_HEX,
    labelKey: revealed ? 'explore.repaint.revealed' : 'explore.repaint.shifted',
  };
}
