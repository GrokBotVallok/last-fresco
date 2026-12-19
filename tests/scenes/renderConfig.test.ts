import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RENDER_CONFIG } from '../../src/renderConfig';

describe('painterly render config (#46)', () => {
  it('disables pixelArt, enables smoothing and keeps the canvas background', () => {
    expect(RENDER_CONFIG.pixelArt).toBe(false);
    expect(RENDER_CONFIG.antialias).toBe(true);
    expect(RENDER_CONFIG.preserveDrawingBuffer).toBe(true);
    expect(RENDER_CONFIG.backgroundColor).toBe('#0e1116');
  });

  it('main.ts uses the named config instead of inline render literals', () => {
    const main = readFileSync(path.resolve('src/main.ts'), 'utf8');
    expect(main).toContain('RENDER_CONFIG.pixelArt');
    expect(main).toContain('RENDER_CONFIG.antialias');
    expect(main).toContain('roundPixels: true');
    expect(main).not.toContain('pixelArt: true');
    expect(main).not.toContain('antialias: false');
  });

  it('BootScene does not force NEAREST filtering on loaded textures', () => {
    const boot = readFileSync(path.resolve('src/scenes/BootScene.ts'), 'utf8');
    expect(boot).not.toContain('FilterMode.NEAREST');
    expect(boot).not.toContain('setFilter(');
  });
});
