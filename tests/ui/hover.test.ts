import { describe, expect, it } from 'vitest';
import { HOVER_NONE, HoverCursor, hoverIndexAt, hoverMarker } from '../../src/ui/hover';
import { HOVER_FILL, HOVER_LINE, HOVER_MARKER, SELECTED_FILL } from '../../src/ui/theme';

describe('UI hover chrome (#83)', () => {
  it('keeps hover tokens distinct from keyboard selected fill and not colour-only', () => {
    expect(HOVER_FILL).not.toBe(SELECTED_FILL);
    expect(HOVER_LINE).toBeGreaterThan(0);
    expect(HOVER_MARKER.length).toBeGreaterThan(0);
    expect(hoverMarker(true, true)).toBe(HOVER_MARKER);
    expect(hoverMarker(true, false)).toBe('');
    expect(hoverMarker(false, true)).toBe('');
  });

  it('tracks hover independently and resets for scene re-entry', () => {
    const hover = new HoverCursor();
    expect(hover.index).toBe(HOVER_NONE);
    let redraws = 0;
    const first = hover.bind(1, () => {
      redraws += 1;
    });
    first.onOver();
    expect(hover.index).toBe(1);
    first.onOver();
    expect(redraws).toBe(1);
    first.onOut();
    expect(hover.index).toBe(HOVER_NONE);
    hover.bind(2, () => {
      redraws += 1;
    }).onOver();
    hover.reset();
    expect(hover.index).toBe(HOVER_NONE);
  });

  it('clears hover when the pointer leaves every tracked row', () => {
    const hits = [
      { x: 10, y: 10, w: 40, h: 20, index: 0 },
      { x: 10, y: 40, w: 40, h: 20, index: 1 },
    ];
    expect(hoverIndexAt(hits, 20, 15)).toBe(0);
    expect(hoverIndexAt(hits, 20, 45)).toBe(1);
    expect(hoverIndexAt(hits, 0, 0)).toBe(HOVER_NONE);
  });
});
