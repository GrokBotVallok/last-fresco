/**
 * Portrait orientation stub for touch devices (03 §3.6, §8.2).
 *
 * The stub is an opaque DOM layer above the canvas. The game loop is paused
 * outside QTE; inside QTE the stub is hidden by CSS and the loop keeps running
 * so the reaction window is never unfairly lost to a rotation.
 */

export const PORTRAIT_CLASS = 'show-portrait';

export interface ViewportInfo {
  width: number;
  height: number;
  coarse: boolean;
}

export function shouldShowPortraitStub(info: ViewportInfo): boolean {
  return info.coarse && info.height > info.width;
}

export function portraitPausesGame(show: boolean, mode: string | undefined): boolean {
  return show && mode !== 'qte';
}

export interface OrientationGame {
  scale: { refresh(): void };
  loop?: { sleep?: () => void; wake?: () => void };
}

export interface OrientationInput {
  held: Set<string>;
  drain(): string[];
}

export function mountOrientation(
  game: OrientationGame,
  input: OrientationInput,
  doc: Document = document,
  win: Window = window,
): () => void {
  let sleeping = false;
  const apply = (): void => {
    const coarse = typeof win.matchMedia === 'function' ? win.matchMedia('(pointer: coarse)').matches : false;
    const show = shouldShowPortraitStub({ width: win.innerWidth, height: win.innerHeight, coarse });
    doc.body.classList.toggle(PORTRAIT_CLASS, show);
    const pause = portraitPausesGame(show, doc.body.dataset.mode);
    if (pause && !sleeping) {
      input.held.clear();
      input.drain();
      game.loop?.sleep?.();
      sleeping = true;
    } else if (!pause && sleeping) {
      game.loop?.wake?.();
      input.held.clear();
      input.drain();
      sleeping = false;
    }
    game.scale.refresh();
  };
  const onResize = (): void => apply();
  win.addEventListener('resize', onResize);
  win.addEventListener('orientationchange', onResize);
  const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => apply()) : null;
  observer?.observe(doc.body, { attributes: true, attributeFilter: ['data-mode'] });
  apply();
  return () => {
    win.removeEventListener('resize', onResize);
    win.removeEventListener('orientationchange', onResize);
    observer?.disconnect();
  };
}
