import { describe, expect, it } from 'vitest';
import { RHYTHM_PUMP_PATTERN_MS, RHYTHM_PUMP_TOLERANCE_MS } from '../../src/core/rhythmConfig';
import { SCREEN_H, SCREEN_SCALE, SCREEN_W } from '../../src/core/constants';
import {
  RHYTHM_LAYOUT as L,
  TRACK_HIT_MARK,
  TRACK_MISS_MARK,
  TRACK_OVERFLOW_MARK,
} from '../../src/ui/rhythmLayout';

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

    // Sample marks 760/760/1160 with ±80 ms tolerance bands inside the rail.
    const marks = RHYTHM_PUMP_PATTERN_MS.map((ms) => t.railX + ms);
    expect(marks).toEqual([760, 760, 1160]);
    RHYTHM_PUMP_PATTERN_MS.forEach((ms) => {
      const target = t.railX + ms;
      expect(target - RHYTHM_PUMP_TOLERANCE_MS).toBeGreaterThanOrEqual(t.railX);
      expect(target + RHYTHM_PUMP_TOLERANCE_MS).toBeLessThanOrEqual(t.railX + t.railW);
    });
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
