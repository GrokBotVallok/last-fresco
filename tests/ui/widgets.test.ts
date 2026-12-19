import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { DrawList, bar, clock, isConfirm, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../../src/ui/widgets';

interface FakeNode {
  destroyed: number;
  destroy: () => void;
}

function fakeNode(): FakeNode {
  const node: FakeNode = {
    destroyed: 0,
    destroy() {
      node.destroyed += 1;
    },
  };
  return node;
}

function chainable(node: FakeNode): FakeNode & Record<string, unknown> {
  const record = node as FakeNode & Record<string, unknown>;
  record.setOrigin = () => record;
  record.setInteractive = () => record;
  record.setDepth = () => record;
  record.setAlpha = () => record;
  record.on = () => record;
  record.fillStyle = () => record;
  record.fillRect = () => record;
  record.lineStyle = () => record;
  record.strokeRect = () => record;
  return record;
}

function fakeScene(): { scene: Phaser.Scene; nodes: FakeNode[] } {
  const nodes: FakeNode[] = [];
  const make = () => {
    const node = chainable(fakeNode());
    nodes.push(node);
    return node;
  };
  const scene = {
    add: {
      text: make,
      graphics: make,
      image: make,
      zone: make,
      rectangle: make,
    },
  } as unknown as Phaser.Scene;
  return { scene, nodes };
}

interface GfxCall {
  fn: string;
  args: number[];
}

function fakeGraphics(): { g: Phaser.GameObjects.Graphics; calls: GfxCall[] } {
  const calls: GfxCall[] = [];
  const g = {
    fillStyle: (...args: number[]) => calls.push({ fn: 'fillStyle', args }),
    fillRect: (...args: number[]) => calls.push({ fn: 'fillRect', args }),
    lineStyle: (...args: number[]) => calls.push({ fn: 'lineStyle', args }),
    strokeRect: (...args: number[]) => calls.push({ fn: 'strokeRect', args }),
  } as unknown as Phaser.GameObjects.Graphics;
  return { g, calls };
}

describe('DrawList', () => {
  it('tracks created nodes and destroys them on clear', () => {
    const { scene, nodes } = fakeScene();
    const draw = new DrawList(scene);
    draw.text(1, 2, 'hello');
    draw.gfx();
    draw.image(3, 4, 'icons', 2);
    draw.zone(5, 6, 20, 10, () => undefined);
    expect(nodes).toHaveLength(4);
    const first = nodes[0];
    const last = nodes[3];
    draw.clear();
    expect(first?.destroyed).toBe(1);
    expect(last?.destroyed).toBe(1);
    expect(nodes.every((node) => node.destroyed === 1)).toBe(true);

    draw.text(0, 0, 'again');
    const after = nodes[nodes.length - 1];
    draw.clear();
    expect(after?.destroyed).toBe(1);
  });

  it('binds pointer zones to the supplied callback', () => {
    const listeners: Record<string, () => void> = {};
    const zone = {
      destroyed: 0,
      destroy() {
        zone.destroyed += 1;
      },
      setOrigin: () => zone,
      setInteractive: () => zone,
      on: (event: string, fn: () => void) => {
        listeners[event] = fn;
        return zone;
      },
    };
    const scene = { add: { zone: () => zone } } as unknown as Phaser.Scene;
    const draw = new DrawList(scene);
    let taps = 0;
    draw.zone(0, 0, 10, 10, () => {
      taps += 1;
    });
    listeners.pointerdown?.();
    expect(taps).toBe(1);
    draw.clear();
    expect(zone.destroyed).toBe(1);
  });
});

describe('widget helpers', () => {
  it('draws a panel and a clamped bar through Graphics', () => {
    const { g, calls } = fakeGraphics();
    panel(g, 10, 20, 100, 50);
    expect(calls.some((call) => call.fn === 'fillRect' && call.args.join(',') === '10,20,100,50')).toBe(true);
    expect(calls.some((call) => call.fn === 'strokeRect')).toBe(true);

    const clamped = fakeGraphics();
    bar(clamped.g, 0, 0, 100, 8, 2, 0x00ff00);
    expect(clamped.calls.some((call) => call.fn === 'fillRect' && call.args.join(',') === '0,0,100,8')).toBe(true);

    const empty = fakeGraphics();
    bar(empty.g, 0, 0, 100, 8, -1, 0x00ff00);
    expect(empty.calls.filter((call) => call.fn === 'fillRect')).toHaveLength(1);
  });

  it('maps menu directions and confirm keys', () => {
    expect(menuDir('ArrowUp')).toBe('up');
    expect(menuDir('KeyS')).toBe('down');
    expect(menuDir('KeyA')).toBe('left');
    expect(menuDir('ArrowRight')).toBe('right');
    expect(menuDir('Enter')).toBeNull();
    expect(isConfirm('Enter')).toBe(true);
    expect(isConfirm('Space')).toBe(true);
    expect(isConfirm('NumpadEnter')).toBe(true);
    expect(isConfirm('KeyE')).toBe(false);
    expect(isConfirmOrInteract('KeyE')).toBe(true);
    for (const code of ['Enter', 'Space', 'NumpadEnter', 'KeyZ']) {
      expect(isConfirmOrInteract(code), code).toBe(true);
    }
    expect(isConfirmOrInteract('Escape')).toBe(false);
    expect(isConfirmOrInteract('KeyX')).toBe(false);
  });

  it('formats the play clock', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65)).toBe('1:05');
  });

  it('draws a live toast strip and skips an expired one', () => {
    const { scene, nodes } = fakeScene();
    const draw = new DrawList(scene);
    toastOverlay(draw, 'Здоровье уже полное', Date.now() + 1000);
    expect(nodes.length).toBeGreaterThanOrEqual(2);
    draw.clear();
    const before = nodes.length;
    toastOverlay(draw, 'expired', Date.now() - 1);
    expect(nodes.length).toBe(before);
  });
});
