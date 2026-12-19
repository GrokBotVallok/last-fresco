import { describe, expect, it } from 'vitest';
import { RENDER_CONFIG } from '../../src/renderConfig';

describe('painterly render config (#46)', () => {
  it('disables pixelArt, enables smoothing and keeps the canvas background', () => {
    expect(RENDER_CONFIG.pixelArt).toBe(false);
    expect(RENDER_CONFIG.antialias).toBe(true);
    expect(RENDER_CONFIG.preserveDrawingBuffer).toBe(true);
    expect(RENDER_CONFIG.backgroundColor).toBe('#0e1116');
  });
});
