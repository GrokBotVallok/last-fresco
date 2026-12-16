import { describe, expect, it } from 'vitest';
import { portraitPausesGame, shouldShowPortraitStub } from '../../src/ui/orientation';

describe('portrait orientation stub', () => {
  it('shows only on coarse-pointer portrait viewports', () => {
    expect(shouldShowPortraitStub({ width: 390, height: 844, coarse: true })).toBe(true);
    expect(shouldShowPortraitStub({ width: 844, height: 390, coarse: true })).toBe(false);
    expect(shouldShowPortraitStub({ width: 390, height: 844, coarse: false })).toBe(false);
  });

  it('pauses the game everywhere except QTE, where the window keeps running', () => {
    expect(portraitPausesGame(true, 'explore')).toBe(true);
    expect(portraitPausesGame(true, 'battle')).toBe(true);
    expect(portraitPausesGame(true, 'qte')).toBe(false);
    expect(portraitPausesGame(false, 'explore')).toBe(false);
    expect(portraitPausesGame(true, undefined)).toBe(true);
  });
});
