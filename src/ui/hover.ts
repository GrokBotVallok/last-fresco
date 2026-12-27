import type Phaser from 'phaser';
import { SCREEN_SCALE } from '../core/constants';
import {
  HOVER_FILL,
  HOVER_FILL_ALPHA,
  HOVER_LINE,
  HOVER_LINE_ALPHA,
  HOVER_LINE_WIDTH,
  HOVER_MARKER,
  HOVER_UNDERLINE_INSET,
} from './theme';

/**
 * Mouse hover chrome for interactive UI rows (#83, DESIGN.md §2.2).
 * Hover is independent of the keyboard cursor: fill + underline, never colour alone.
 * `contrastFocus` adds a `·` marker; `reduceAnimations` keeps the same static chrome
 * (no fade), so the highlight stays readable.
 */

/** Sentinel: no row is hovered. */
export const HOVER_NONE = -1;

export interface HoverChromeOptions {
  contrastFocus?: boolean;
  reduceAnimations?: boolean;
}

/** Tracks the hovered row index; reset in scene `create()` / `shutdown`. */
export class HoverCursor {
  index = HOVER_NONE;

  reset(): void {
    this.index = HOVER_NONE;
  }

  /**
   * Pointer handlers that update this cursor and redraw only when the index
   * actually changes, so keyboard navigation is not stolen.
   */
  bind(
    index: number,
    redraw: () => void,
  ): { index: number; cursor: HoverCursor; redraw: () => void; onOver: () => void; onOut: () => void } {
    return {
      index,
      cursor: this,
      redraw,
      onOver: () => {
        if (this.index === index) return;
        this.index = index;
        redraw();
      },
      onOut: () => {
        if (this.index !== index) return;
        this.index = HOVER_NONE;
        redraw();
      },
    };
  }

  /** Sets the hovered index; returns true when the value changed. */
  set(index: number): boolean {
    if (this.index === index) return false;
    this.index = index;
    return true;
  }
}

export interface HoverHit {
  x: number;
  y: number;
  w: number;
  h: number;
  index: number;
}

/** Hit-test hover rects; later zones win when they overlap. */
export function hoverIndexAt(hits: readonly HoverHit[], x: number, y: number): number {
  for (let i = hits.length - 1; i >= 0; i -= 1) {
    const hit = hits[i]!;
    if (x >= hit.x && y >= hit.y && x < hit.x + hit.w && y < hit.y + hit.h) return hit.index;
  }
  return HOVER_NONE;
}

/** Prefix shown on a hovered row when contrast focus is on (in addition to colour). */
export function hoverMarker(hovered: boolean, contrastFocus: boolean): string {
  return hovered && contrastFocus ? HOVER_MARKER : '';
}

/**
 * Draws hover fill and a gold underline. `reduceAnimations` does not hide the
 * chrome; it only documents that hover is static.
 */
export function paintHoverChrome(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  hovered: boolean,
  _opts: HoverChromeOptions = {},
): void {
  if (!hovered) return;
  g.fillStyle(HOVER_FILL, HOVER_FILL_ALPHA);
  g.fillRect(x, y, w, h);
  g.lineStyle(HOVER_LINE_WIDTH, HOVER_LINE, HOVER_LINE_ALPHA);
  const inset = HOVER_UNDERLINE_INSET;
  const underlineY = y + h - HOVER_LINE_WIDTH;
  g.lineBetween(x + inset, underlineY, x + w - inset, underlineY);
}

/** Base hover underline inset at 480×270, scaled × SCREEN_SCALE. */
export const HOVER_CHROME_PAD = 2 * SCREEN_SCALE;
