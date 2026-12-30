import { describe, expect, it, vi } from 'vitest';
import { RHYTHM_PUMP_PATTERN_MS, RHYTHM_PUMP_TOLERANCE_MS } from '../../src/core/rhythmConfig';
import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../../src/core/constants';
import { RhythmScene } from '../../src/scenes/RhythmScene';
import {
  RHYTHM_LAYOUT as L,
  TRACK_HIT_MARK,
  TRACK_MISS_MARK,
  TRACK_OVERFLOW_MARK,
} from '../../src/ui/rhythmLayout';
import { GOOD_FILL, GOLD_LINE_FILL, LINE_FILL } from '../../src/ui/theme';
import { rhythmMarkerX } from '../../src/ui/rhythmUi';

vi.mock('phaser', () => {
  class Scene {
    constructor(_config?: unknown) {}
  }
  return { default: { Scene } };
});

const px = (base: number): number => base * SCREEN_SCALE;

describe('rhythm layout ×4 (#133, docs/DESIGN-T7-rhythm.md §3)', () => {
  it('scales the panel and the recomposed vertical stack', () => {
    expect(L.panel.x).toBe(px(50));
    expect(L.panel.y).toBe(px(40));
    expect(L.panel.width).toBe(SCREEN_W - px(100));
    expect(L.panel.height).toBe(SCREEN_H - px(80));
    const panelRight = L.panel.x + L.panel.width;
    const panelBottom = L.panel.y + L.panel.height;
    expect(panelRight).toBe(1720);
    expect(panelBottom).toBe(920);

    expect(L.title.y).toBe(216);
    expect(L.body.y).toBe(304);
    expect(L.track.y).toBe(400);
    expect(L.status.y).toBe(648);
    expect(L.taps.y).toBe(716);
    expect(L.attempts.y).toBe(776);
    expect(L.actions.y).toBe(848);

    expect(L.lineH.title).toBe(px(17));
    expect(L.lineH.body).toBe(px(12));
    expect(L.lineH.status).toBe(px(12));
    expect(L.lineH.taps).toBe(px(11));
    expect(L.lineH.attempts).toBe(px(10));
    expect(L.lineH.actions).toBe(px(12));

    // Stack gaps are all ≥ 16 and every block clears the next one (P1/P2 removed).
    const stack = [
      [L.title.y, L.lineH.title],
      [L.body.y, L.lineH.body],
      [L.track.y, L.track.height],
      [L.status.y, L.lineH.status],
      [L.taps.y, L.lineH.taps],
      [L.attempts.y, L.lineH.attempts],
      [L.actions.y, L.lineH.actions],
    ] as const;
    for (let i = 1; i < stack.length; i += 1) {
      const [prevY, prevH] = stack[i - 1]!;
      const [y] = stack[i]!;
      expect(y - (prevY + prevH)).toBeGreaterThanOrEqual(16);
    }
    expect(L.title.y + L.lineH.title).toBe(284);
    expect(L.body.y + L.lineH.body).toBe(352);
    expect(L.track.y + L.track.height).toBe(616);
    expect(L.status.y + L.lineH.status).toBe(696);
    expect(L.taps.y + L.lineH.taps).toBe(760);
    expect(L.attempts.y + L.lineH.attempts).toBe(816);
    expect(L.actions.y + L.lineH.actions).toBe(896);
    expect(L.actions.y + L.lineH.actions).toBeLessThan(panelBottom);
  });

  it('lays out the three-interval track on a 1 px = 1 ms rail inside the panel', () => {
    const t = L.track;
    expect(t.x).toBe(240);
    expect(t.width).toBe(SCREEN_W - px(120));
    expect(t.height).toBe(px(54));
    expect(t.railX).toBe(360);
    expect(t.railW).toBe(1040);
    expect(t.msPerPx).toBe(1);
    expect(t.capacityMs).toBe(t.railW / t.msPerPx);
    expect(t.rowOffsetY).toBe(48);
    expect(t.rowStepY).toBe(60);
    expect(t.bandHeight).toBe(32);
    expect(t.barHeight).toBe(24);

    // Label, delta column and legend never cross the rail or leave the panel.
    expect(t.label.x).toBe(248);
    expect(t.label.x + t.label.width).toBeLessThan(t.railX);
    expect(t.delta.x).toBe(1416);
    expect(t.delta.x + t.delta.width).toBe(1656);
    expect(t.delta.x + t.delta.width).toBeLessThanOrEqual(L.panel.x + L.panel.width);
    expect(t.railX + t.railW).toBe(1400);
    expect(t.railX + t.railW).toBeLessThanOrEqual(t.x + t.width);
    expect(t.originTick.x).toBe(t.railX);
    expect(t.originTick.width).toBe(px(1));
    expect(t.originTick.height).toBe(t.bandHeight);

    // Three rows 448 / 508 / 568; the last one stays above the track bottom.
    const firstRow = t.y + t.rowOffsetY;
    const rows = [0, 1, 2].map((index) => firstRow + index * t.rowStepY);
    expect(rows).toEqual([448, 508, 568]);
    expect(rows[2]! + t.bandHeight).toBeLessThanOrEqual(t.y + t.height);

    // Legend sits above the first row without overlapping it.
    expect(t.legend.x).toBe(t.delta.x);
    expect(t.legend.y).toBe(404);
    expect(t.legend.y + t.legend.size).toBeLessThanOrEqual(firstRow);

    // Gold target ticks at railX + targetMs with tolerance bands inside the rail.
    expect(t.target.tickWidth).toBe(px(1));
    expect(t.target.tickWidth).toBe(t.originTick.width);
    const marks = RHYTHM_PUMP_PATTERN_MS.map((ms) => t.railX + ms);
    expect(marks).toEqual([760, 760, 1160]);
    RHYTHM_PUMP_PATTERN_MS.forEach((ms) => {
      const target = t.railX + ms;
      expect(target - RHYTHM_PUMP_TOLERANCE_MS).toBeGreaterThanOrEqual(t.railX);
      expect(target + RHYTHM_PUMP_TOLERANCE_MS).toBeLessThanOrEqual(t.railX + t.railW);
    });
  });

  it('keeps the verdict marker clear of the delta column at every valid delta (incl. clamp)', () => {
    const t = L.track;
    expect(t.marker.reserve).toBe(px(12));
    expect(t.marker.gap).toBe(px(1));
    for (const valueMs of [0, 360, 400, 760, 800, 1040, 1200, 1440, 4000]) {
      const barRight = t.railX + Math.min(valueMs, t.capacityMs);
      const markerX = rhythmMarkerX(barRight, t.delta.x, t.marker.reserve, t.marker.gap);
      expect(markerX).toBeGreaterThanOrEqual(t.railX);
      expect(markerX + t.marker.reserve).toBeLessThanOrEqual(t.delta.x);
    }
    // The clamped edge (bar fill = capacity) sits flush against the reserved width.
    const clamped = rhythmMarkerX(t.railX + t.capacityMs, t.delta.x, t.marker.reserve, t.marker.gap);
    expect(clamped).toBe(t.delta.x - t.marker.reserve - t.marker.gap);
  });

  it('fits the target caption into the inter-row gap and clear of the delta column', () => {
    const t = L.track;
    expect(t.target.size).toBe(px(3));
    expect(t.target.offsetY).toBe(px(2));
    // The caption box (size + offsetY) must fit the gap rowStepY − bandHeight = 28 px.
    expect(t.target.size + t.target.offsetY).toBeLessThanOrEqual(t.rowStepY - t.bandHeight);
    const firstRow = t.y + t.rowOffsetY;
    for (let index = 0; index < RHYTHM_PUMP_PATTERN_MS.length; index += 1) {
      const rowY = firstRow + index * t.rowStepY;
      const captionBottom = rowY - t.target.offsetY;
      const captionTop = captionBottom - t.target.size;
      expect(captionBottom).toBeLessThanOrEqual(rowY - px(2));
      if (index > 0) {
        // Rows 2 and 3 stay below the previous row's band outline with a px(2) margin.
        const prevBandBottom = rowY - t.rowStepY + t.bandHeight;
        expect(captionTop).toBeGreaterThanOrEqual(prevBandBottom + px(2));
      }
    }
    for (const ms of RHYTHM_PUMP_PATTERN_MS) {
      const center = t.railX + ms;
      expect(center - t.target.width / 2).toBeGreaterThanOrEqual(t.label.x + t.label.width);
      expect(center + t.target.width / 2).toBeLessThanOrEqual(t.delta.x);
    }
  });

  it('puts the three actions on one row inside the panel (P1 removed)', () => {
    const a = L.actions;
    expect(a.firstX).toBe(480);
    expect(a.stepX).toBe(480);
    expect(a.zoneWidth).toBe(480);
    expect(a.zoneHeight).toBe(72);
    expect(a.zoneOffsetX).toBe(240);
    expect(a.zoneOffsetY).toBe(8);
    const left = a.firstX - a.zoneOffsetX;
    const right = a.firstX + 2 * a.stepX + a.zoneOffsetX;
    const bottom = a.y - a.zoneOffsetY + a.zoneHeight;
    expect(left).toBe(240);
    expect(right).toBe(1680);
    expect(left).toBeGreaterThanOrEqual(L.panel.x);
    expect(right).toBeLessThanOrEqual(L.panel.x + L.panel.width);
    expect(bottom).toBe(912);
    expect(bottom).toBeLessThan(L.panel.y + L.panel.height);
    expect(a.slots.map((slot) => slot.label)).toEqual(['rhythm.tap', 'rhythm.recorded', 'rhythm.cancel']);
  });

  it('exposes non-colour verdict markers', () => {
    expect(TRACK_HIT_MARK).toBe('✓');
    expect(TRACK_MISS_MARK).toBe('✗');
    expect(TRACK_OVERFLOW_MARK).toBe('»');
  });
});

interface MockFill {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number | null;
  alpha: number;
}
interface MockStroke {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number | null;
  width: number;
  alpha: number;
}
interface MockText {
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  originX: number | null;
  originY: number | null;
}

function makeSession(overrides: Record<string, unknown> = {}) {
  const refreshers: Array<() => void> = [];
  const session = {
    rhythmKey: null as ((code: string) => void) | null,
    rhythmAttempt: { attemptsUsed: 0, solved: false },
    rhythmTaps: [] as number[],
    rhythmLastMatched: null as boolean | null,
    mode: 'rhythm',
    state: { activeGroupId: 'group_a', storyBag: [] as string[], heroes: [] as unknown[], groups: [] as unknown[] },
    text: (key: string) => key,
    peekHint: () => null,
    tapRhythm: () => undefined,
    playRecordedRhythm: () => undefined,
    cancelRhythm: () => undefined,
    ...overrides,
    bus: {
      on: (_event: string, cb: () => void) => {
        refreshers.push(cb);
        return () => undefined;
      },
    },
  };
  return { session, refresh: () => refreshers.forEach((cb) => cb()) };
}

function renderTrack(session: unknown, refresh: () => void, taps: number[]) {
  const fills: MockFill[] = [];
  const strokes: MockStroke[] = [];
  const texts: MockText[] = [];
  const scene = new RhythmScene();
  const host = scene as unknown as {
    cameras: { main: { setBackgroundColor: (color: string) => void } };
    registry: { get: (key: string) => unknown };
    events: { once: (event: string, fn: () => void) => void };
    scene: { isActive: () => boolean };
    trackTaps: number[];
    add: {
      graphics: () => unknown;
      text: (x: number, y: number, value: string, style?: { fontSize?: string; color?: string }) => unknown;
      zone: () => unknown;
    };
  };
  let fill = 0;
  let alpha = 1;
  let lineWidth = 0;
  let lineColor = 0;
  let lineAlpha = 1;
  host.cameras = { main: { setBackgroundColor: () => undefined } };
  host.registry = { get: (key) => (key === 'session' ? session : undefined) };
  host.events = { once: () => undefined };
  host.scene = { isActive: () => true };
  host.add = {
    graphics: () => {
      const own: Array<MockFill | MockStroke> = [];
      const node = {
        fillStyle: (color: number, a = 1) => {
          fill = color;
          alpha = a;
        },
        fillRect: (x: number, y: number, w: number, h: number) => {
          const record: MockFill = { x, y, w, h, color: fill, alpha };
          own.push(record);
          fills.push(record);
        },
        lineStyle: (width: number, color: number, a = 1) => {
          lineWidth = width;
          lineColor = color;
          lineAlpha = a;
        },
        strokeRect: (x: number, y: number, w: number, h: number) => {
          const record: MockStroke = { x, y, w, h, color: lineColor, width: lineWidth, alpha: lineAlpha };
          own.push(record);
          strokes.push(record);
        },
        setDepth: () => node,
        clear: () => undefined,
        destroy: () => {
          for (const record of own) {
            const fi = fills.indexOf(record as MockFill);
            if (fi >= 0) fills.splice(fi, 1);
            const si = strokes.indexOf(record as MockStroke);
            if (si >= 0) strokes.splice(si, 1);
          }
        },
      };
      return node;
    },
    text: (x, y, value, style) => {
      const record: MockText = {
        x,
        y,
        text: value,
        size: Number.parseInt(style?.fontSize ?? '0', 10),
        color: style?.color ?? '',
        originX: null,
        originY: null,
      };
      texts.push(record);
      const node = {
        setOrigin: (ox: number, oy: number) => {
          record.originX = ox;
          record.originY = oy;
          return node;
        },
        setDepth: () => node,
        destroy: () => {
          const index = texts.indexOf(record);
          if (index >= 0) texts.splice(index, 1);
        },
      };
      return node;
    },
    zone: () => {
      const node = { setOrigin: () => node, setInteractive: () => node, on: () => node, destroy: () => undefined };
      return node;
    },
  };
  scene.create();
  host.trackTaps = taps;
  refresh();
  return { fills, strokes, texts };
}

describe('RhythmScene track rendering (#133 review)', () => {
  const bandWidth = 2 * RHYTHM_PUMP_TOLERANCE_MS;

  it('draws an empty track before the first reveal (Q3): no tick, band, target, Δ or legend', () => {
    const { session, refresh } = makeSession();
    const view = renderTrack(session, refresh, []);
    expect(view.fills.filter((f) => f.color === GOLD_LINE_FILL)).toEqual([]);
    expect(view.strokes.filter((s) => s.w === bandWidth)).toEqual([]);
    expect(view.texts.some((t) => t.text === 'rhythm.track.legend')).toBe(false);
    expect(view.texts.some((t) => t.text === 'rhythm.track.target')).toBe(false);
    expect(view.texts.some((t) => t.text === 'rhythm.track.delta')).toBe(false);
    // Row labels are the only track text before the reveal.
    expect(view.texts.filter((t) => t.text === 'rhythm.track.interval')).toHaveLength(3);
  });

  it('strokes the band, gold-ticks each target and shows Δ after the reveal', () => {
    const { session, refresh } = makeSession({
      rhythmAttempt: { attemptsUsed: 1, solved: false },
      rhythmLastMatched: false,
    });
    const view = renderTrack(session, refresh, [0, 360, 800, 1280]); // intervals 360 / 440 / 480 (−40/+40/−320)
    const bands = view.strokes.filter((s) => s.w === bandWidth);
    expect(bands).toHaveLength(3);
    for (const band of bands) expect(band).toMatchObject({ color: LINE_FILL, alpha: 0.35 });
    // The band is an outline, never a translucent fill.
    expect(view.fills.some((f) => f.w === bandWidth && f.color === LINE_FILL)).toBe(false);
    // One gold 1 px tick per target at railX + targetMs (origin ticks are excluded).
    const ticks = view.fills.filter(
      (f) => f.color === GOLD_LINE_FILL && f.w === L.track.target.tickWidth && f.h === L.track.bandHeight && f.x !== L.track.originTick.x,
    );
    expect(ticks.map((tick) => tick.x)).toEqual([760, 760, 1160]);
    // Target captions sit above the row (origin 0.5 / 1) so they miss the verdict marker.
    const captions = view.texts.filter((t) => t.text === 'rhythm.track.target');
    expect(captions.map((caption) => caption.x)).toEqual([760, 760, 1160]);
    expect(captions.every((caption) => caption.originX === 0.5 && caption.originY === 1)).toBe(true);
    expect(view.texts.filter((t) => t.text === 'rhythm.track.delta')).toHaveLength(3);
    expect(view.texts.filter((t) => t.text === TRACK_HIT_MARK)).toHaveLength(2);
    expect(view.texts.filter((t) => t.text === TRACK_MISS_MARK)).toHaveLength(1);
    expect(view.texts.some((t) => t.text === 'rhythm.track.legend')).toBe(true);
  });

  it('draws the input fill before the target tick so a hit never hides it (§3.2 order)', () => {
    const { session, refresh } = makeSession({
      rhythmAttempt: { attemptsUsed: 1, solved: false },
      rhythmLastMatched: true,
    });
    const view = renderTrack(session, refresh, [0, 400, 800, 1600]); // exact hit: 400 / 400 / 800
    const barIndex = view.fills.findIndex(
      (f) => f.color === GOOD_FILL && f.x === L.track.railX && f.w === 400 && f.h === L.track.barHeight,
    );
    const tickIndex = view.fills.findIndex(
      (f) =>
        f.color === GOLD_LINE_FILL &&
        f.x === L.track.railX + 400 &&
        f.w === L.track.target.tickWidth &&
        f.h === L.track.bandHeight,
    );
    expect(barIndex).toBeGreaterThanOrEqual(0);
    expect(tickIndex).toBeGreaterThan(barIndex);
  });

  it('clamps the verdict marker left of the delta column at the rail edge', () => {
    const { session, refresh } = makeSession({
      rhythmAttempt: { attemptsUsed: 1, solved: false },
      rhythmLastMatched: false,
    });
    const view = renderTrack(session, refresh, [0, 5000, 5400, 6200]); // row 0 clamps to capacity
    const marker = view.texts.find((t) => t.text === `${TRACK_OVERFLOW_MARK}${TRACK_MISS_MARK}`);
    expect(marker).toBeDefined();
    const reserve = L.track.marker.reserve;
    expect(marker!.x + reserve).toBeLessThanOrEqual(L.track.delta.x);
    expect(marker!.x).toBe(L.track.delta.x - reserve - L.track.marker.gap);
  });
});
