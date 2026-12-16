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

export interface OrientationDocLike {
  body: {
    classList: { toggle(name: string, force?: boolean): unknown };
    dataset: Record<string, string | undefined>;
  };
}

export interface OrientationWindowLike {
  innerWidth: number;
  innerHeight: number;
  matchMedia?: (query: string) => { matches: boolean };
  addEventListener(type: string, handler: () => void): void;
  removeEventListener(type: string, handler: () => void): void;
}

export interface OrientationObserver {
  observe(target: unknown, options?: unknown): void;
  disconnect(): void;
}

export interface OrientationOptions {
  observerFactory?: (onChange: () => void) => OrientationObserver | null;
}

function defaultObserverFactory(onChange: () => void): OrientationObserver | null {
  if (typeof MutationObserver === 'undefined') return null;
  return new MutationObserver(() => onChange());
}

export function mountOrientation(
  game: OrientationGame,
  input: OrientationInput,
  doc: OrientationDocLike = document,
  win: OrientationWindowLike = window,
  options: OrientationOptions = {},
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
  const factory = options.observerFactory ?? defaultObserverFactory;
  const observer = factory(() => apply());
  observer?.observe(doc.body, { attributes: true, attributeFilter: ['data-mode'] });
  apply();
  return () => {
    win.removeEventListener('resize', onResize);
    win.removeEventListener('orientationchange', onResize);
    observer?.disconnect();
  };
}
