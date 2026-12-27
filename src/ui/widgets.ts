import type Phaser from 'phaser';
import { hoverIndexAt, type HoverCursor, type HoverHit } from './hover';
import { TOAST_LAYOUT } from './modalLayout';
import { FONT, GOLD, INK, STRIP_FILL } from './theme';

export function panel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = 0x1c1412,
  alpha = 0.94,
): void {
  g.fillStyle(fill, alpha);
  g.fillRect(x, y, w, h);
  g.lineStyle(1, 0xc4a15a, 0.9);
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

export function bar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: number,
): void {
  g.fillStyle(0x2a211c, 1);
  g.fillRect(x, y, w, h);
  g.fillStyle(color, 1);
  const width = Math.max(0, Math.min(w, Math.round(w * ratio)));
  if (width > 0) g.fillRect(x, y, width, h);
}

export function label(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  opts?: { size?: number; color?: string; width?: number; align?: string },
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: FONT,
    fontSize: `${opts?.size ?? 14}px`,
    color: opts?.color ?? INK,
    align: opts?.align,
    wordWrap: opts?.width ? { width: opts.width } : undefined,
  });
}

/** Game objects created between clears, so a redraw does not leak text. */
export class DrawList {
  private nodes: Phaser.GameObjects.GameObject[] = [];
  private hoverHits: HoverHit[] = [];
  private hoverCursor: HoverCursor | null = null;
  private hoverRedraw: (() => void) | null = null;
  private hoverWatching = false;
  private onHoverMove = (pointer: Phaser.Input.Pointer): void => {
    this.syncHover(pointer.x, pointer.y);
  };
  private onHoverOut = (): void => {
    this.syncHover(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);
  };

  constructor(private scene: Phaser.Scene) {}

  add<T extends Phaser.GameObjects.GameObject>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  text(
    x: number,
    y: number,
    text: string,
    opts?: { size?: number; color?: string; width?: number; align?: string },
  ): Phaser.GameObjects.Text {
    return this.add(label(this.scene, x, y, text, opts));
  }

  gfx(): Phaser.GameObjects.Graphics {
    return this.add(this.scene.add.graphics());
  }

  image(x: number, y: number, key: string, frame?: number): Phaser.GameObjects.Image {
    const image = this.scene.add.image(x, y, key, frame);
    return this.add(image);
  }

  zone(
    x: number,
    y: number,
    w: number,
    h: number,
    onDown: () => void,
    hover?: {
      index?: number;
      cursor?: HoverCursor;
      redraw?: () => void;
      onOver?: () => void;
      onOut?: () => void;
    },
  ): Phaser.GameObjects.Zone {
    const zone = this.scene.add.zone(x, y, w, h).setOrigin(0, 0).setInteractive();
    zone.on('pointerdown', () => onDown());
    if (hover?.onOver) zone.on('pointerover', () => hover.onOver?.());
    if (hover?.onOut) zone.on('pointerout', () => hover.onOut?.());
    if (hover?.cursor && hover.redraw && hover.index !== undefined) {
      this.hoverHits.push({ x, y, w, h, index: hover.index });
      this.watchHover(hover.cursor, hover.redraw);
    }
    return this.add(zone);
  }

  clear(): void {
    for (const node of this.nodes) node.destroy();
    this.nodes = [];
    this.hoverHits = [];
    this.unwatchHover();
  }

  /** Drop pointer listeners; call from scene shutdown so re-entry does not stack handlers. */
  releaseHover(): void {
    this.unwatchHover();
    this.hoverHits = [];
    this.hoverCursor = null;
    this.hoverRedraw = null;
  }

  private watchHover(cursor: HoverCursor, redraw: () => void): void {
    this.hoverCursor = cursor;
    this.hoverRedraw = redraw;
    if (this.hoverWatching) return;
    const input = this.scene.input as Phaser.Input.InputPlugin | undefined;
    if (!input || typeof input.on !== 'function') return;
    input.on('pointermove', this.onHoverMove);
    input.on('gameout', this.onHoverOut);
    this.hoverWatching = true;
  }

  private unwatchHover(): void {
    if (!this.hoverWatching) return;
    const input = this.scene.input as Phaser.Input.InputPlugin | undefined;
    if (input && typeof input.off === 'function') {
      input.off('pointermove', this.onHoverMove);
      input.off('gameout', this.onHoverOut);
    }
    this.hoverWatching = false;
  }

  private syncHover(x: number, y: number): void {
    const cursor = this.hoverCursor;
    const redraw = this.hoverRedraw;
    if (!cursor || !redraw) return;
    const next = hoverIndexAt(this.hoverHits, x, y);
    if (!cursor.set(next)) return;
    redraw();
  }
}

/** Toast strip shared by modal screens, scaled ×4 via TOAST_LAYOUT (03 §3.4, #52). */
export function toastOverlay(draw: DrawList, text: string, until: number, y = TOAST_LAYOUT.y): void {
  if (!text || Date.now() > until) return;
  const g = draw.gfx();
  panel(g, TOAST_LAYOUT.x, y, TOAST_LAYOUT.width, TOAST_LAYOUT.height, STRIP_FILL, TOAST_LAYOUT.alpha);
  const labelNode = draw.text(TOAST_LAYOUT.textX, y + TOAST_LAYOUT.textY - TOAST_LAYOUT.y, text, {
    size: TOAST_LAYOUT.textSize,
    color: GOLD,
    align: 'center',
    width: TOAST_LAYOUT.textWidth,
  });
  labelNode.setOrigin(0.5, 0);
}

export function clock(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

/** Confirm keys without the E alias (03 §3.3; QTE checks `spec.keys` and must reject E). */
const CONFIRM_KEYS: readonly string[] = ['Enter', 'Space', 'NumpadEnter', 'KeyZ'];

/** Cancel/back keys (03 §3.3). */
const CANCEL_KEYS: readonly string[] = ['Escape', 'KeyX'];

/** Alias for "look/interact" — accepted like confirm outside QTE (#65). */
export const INTERACT_ALIAS_KEY = 'KeyE';

export function isConfirm(code: string): boolean {
  return CONFIRM_KEYS.includes(code);
}

export function isCancel(code: string): boolean {
  return CANCEL_KEYS.includes(code);
}

/** Confirm in menus/battle/dialog, or interact/look in exploration; E is an alias for confirm/interact. */
export function isConfirmOrInteract(code: string): boolean {
  return isConfirm(code) || code === INTERACT_ALIAS_KEY;
}

export function menuDir(code: string): 'up' | 'down' | 'left' | 'right' | null {
  if (code === 'ArrowUp' || code === 'KeyW') return 'up';
  if (code === 'ArrowDown' || code === 'KeyS') return 'down';
  if (code === 'ArrowLeft' || code === 'KeyA') return 'left';
  if (code === 'ArrowRight' || code === 'KeyD') return 'right';
  return null;
}
