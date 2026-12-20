import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { WORLD_TILE } from '../../src/core/constants';
import {
  DEFAULT_TILESET_MARGIN as MARGIN,
  DEFAULT_TILESET_SPACING as SPACING,
  TILESET_COLUMNS as COLUMNS,
  TILESET_IMAGE_HEIGHT as SHEET_HEIGHT,
  TILESET_IMAGE_WIDTH as SHEET_WIDTH,
  TILESET_ROWS as ROWS,
} from '../../src/core/tilemapConfig';

/**
 * Issue #57 review metric: zero seams between tiles under linear filtering.
 *
 * The painted sheet lays every 256×256 tile on a 2 px gutter (`margin` around
 * the sheet, `spacing` between tiles) filled with duplicated edge pixels.
 * These tests pin the layout, the duplicated-edge invariant and the metric
 * itself: bilinear samples taken at 1/4 px steps across every tile boundary
 * must equal the ideal blend of the two touching edge texels (no foreign or
 * transparent pixels leaking through the filter).
 */

const TILE = WORLD_TILE;
const MAX_LINEAR_ERROR = 0.5;

interface Sheet {
  width: number;
  height: number;
  pixels: Buffer;
}

type Rgba = [number, number, number, number];

async function loadSheet(): Promise<Sheet> {
  const { data, info } = await sharp(path.resolve('public/tilesets/mansion.webp'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, pixels: data };
}

function originX(col: number): number {
  return MARGIN + col * (TILE + SPACING);
}

function originY(row: number): number {
  return MARGIN + row * (TILE + SPACING);
}

function texel(sheet: Sheet, x: number, y: number): Rgba {
  const i = (y * sheet.width + x) * 4;
  return [sheet.pixels[i] ?? 0, sheet.pixels[i + 1] ?? 0, sheet.pixels[i + 2] ?? 0, sheet.pixels[i + 3] ?? 0];
}

/**
 * Bilinear sample of the sheet with GPU CLAMP_TO_EDGE. `x`/`y` are pixel-edge
 * coordinates, so texel `i` has its centre at `i + 0.5`.
 */
function sampleLinear(sheet: Sheet, x: number, y: number): [number, number, number] {
  const fx = x - 0.5;
  const fy = y - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const clampX = (value: number) => Math.min(sheet.width - 1, Math.max(0, value));
  const clampY = (value: number) => Math.min(sheet.height - 1, Math.max(0, value));
  const at = (px: number, py: number, channel: number) =>
    sheet.pixels[(clampY(py) * sheet.width + clampX(px)) * 4 + channel] ?? 0;
  const out: [number, number, number] = [0, 0, 0];
  for (let channel = 0; channel < 3; channel += 1) {
    const top = at(x0, y0, channel) * (1 - tx) + at(x0 + 1, y0, channel) * tx;
    const bottom = at(x0, y0 + 1, channel) * (1 - tx) + at(x0 + 1, y0 + 1, channel) * tx;
    out[channel] = top * (1 - ty) + bottom * ty;
  }
  return out;
}

describe('tileset seams metric (issue #57)', () => {
  it('lays out the committed sheet and every tmj with the same 2 px margin/spacing gutter', async () => {
    expect(MARGIN).toBe(2);
    expect(SPACING).toBe(2);
    expect(SHEET_WIDTH).toBe(MARGIN * 2 + COLUMNS * TILE + (COLUMNS - 1) * SPACING);
    expect(SHEET_HEIGHT).toBe(MARGIN * 2 + ROWS * TILE + (ROWS - 1) * SPACING);
    expect([SHEET_WIDTH, SHEET_HEIGHT]).toEqual([2066, 1034]);
    // WebGL texture limit (the sheet must stay well under 4096 px per axis).
    expect(SHEET_WIDTH).toBeLessThanOrEqual(4096);
    expect(SHEET_HEIGHT).toBeLessThanOrEqual(4096);

    const sheet = await loadSheet();
    expect([sheet.width, sheet.height]).toEqual([SHEET_WIDTH, SHEET_HEIGHT]);

    // Phaser Tileset.updateTileData grid formula slices the sheet into 8x4 tiles.
    const usableW = sheet.width - MARGIN * 2 + SPACING;
    const usableH = sheet.height - MARGIN * 2 + SPACING;
    expect(usableW / (TILE + SPACING)).toBe(COLUMNS);
    expect(usableH / (TILE + SPACING)).toBe(ROWS);

    const mapsDir = path.resolve('public', 'maps');
    const files = readdirSync(mapsDir).filter((file) => file.endsWith('.tmj'));
    expect(files.length).toBe(10);
    for (const file of files) {
      const map = JSON.parse(readFileSync(path.join(mapsDir, file), 'utf8')) as {
        tilesets: Array<Record<string, unknown>>;
      };
      expect(map.tilesets[0], file).toMatchObject({
        name: 'mansion',
        tilewidth: 16,
        tileheight: 16,
        tilecount: COLUMNS * ROWS,
        columns: COLUMNS,
        image: '../tilesets/mansion.webp',
        imagewidth: SHEET_WIDTH,
        imageheight: SHEET_HEIGHT,
        margin: MARGIN,
        spacing: SPACING,
      });
    }
  });

  it('replicates tile edge pixels into the gutter and sheet margins', async () => {
    const sheet = await loadSheet();
    let mismatches = 0;
    let firstMismatch = '';
    const expectEqual = (actual: Rgba, expected: Rgba, label: string) => {
      if (
        actual[0] === expected[0] &&
        actual[1] === expected[1] &&
        actual[2] === expected[2] &&
        actual[3] === expected[3]
      ) {
        return;
      }
      mismatches += 1;
      if (!firstMismatch) firstMismatch = `${label}: got ${actual.join(',')} expected ${expected.join(',')}`;
    };

    // Horizontal gaps: first half duplicates the left tile's last column,
    // second half duplicates the next tile's first column.
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLUMNS - 1; col += 1) {
        for (let y = 0; y < TILE; y += 1) {
          const py = originY(row) + y;
          const left = texel(sheet, originX(col) + TILE - 1, py);
          const right = texel(sheet, originX(col + 1), py);
          for (let k = 0; k < SPACING; k += 1) {
            const expected = k < SPACING / 2 ? left : right;
            expectEqual(texel(sheet, originX(col) + TILE + k, py), expected, `h-gap row ${row} col ${col} k ${k} y ${y}`);
          }
        }
      }
    }

    // Vertical gaps: first half duplicates the top tile's last row, second
    // half duplicates the next tile's first row.
    for (let col = 0; col < COLUMNS; col += 1) {
      for (let row = 0; row < ROWS - 1; row += 1) {
        for (let x = 0; x < TILE; x += 1) {
          const px = originX(col) + x;
          const top = texel(sheet, px, originY(row) + TILE - 1);
          const bottom = texel(sheet, px, originY(row + 1));
          for (let k = 0; k < SPACING; k += 1) {
            const expected = k < SPACING / 2 ? top : bottom;
            expectEqual(texel(sheet, px, originY(row) + TILE + k), expected, `v-gap col ${col} row ${row} k ${k} x ${x}`);
          }
        }
      }
    }

    // Outer sheet margins duplicate the edge columns/rows of the edge tiles.
    for (let y = 0; y < sheet.height; y += 1) {
      const firstRowTexel = texel(sheet, MARGIN, y);
      const lastRowTexel = texel(sheet, sheet.width - MARGIN - 1, y);
      for (let x = 0; x < MARGIN; x += 1) {
        expectEqual(texel(sheet, x, y), firstRowTexel, `left margin x ${x} y ${y}`);
      }
      for (let x = sheet.width - MARGIN; x < sheet.width; x += 1) {
        expectEqual(texel(sheet, x, y), lastRowTexel, `right margin x ${x} y ${y}`);
      }
    }
    for (let x = 0; x < sheet.width; x += 1) {
      const firstColTexel = texel(sheet, x, MARGIN);
      const lastColTexel = texel(sheet, x, sheet.height - MARGIN - 1);
      for (let y = 0; y < MARGIN; y += 1) {
        expectEqual(texel(sheet, x, y), firstColTexel, `top margin x ${x} y ${y}`);
      }
      for (let y = sheet.height - MARGIN; y < sheet.height; y += 1) {
        expectEqual(texel(sheet, x, y), lastColTexel, `bottom margin x ${x} y ${y}`);
      }
    }

    expect(mismatches, firstMismatch).toBe(0);
  });

  it('has zero seams under linear filtering across every tile boundary (issue #57 metric)', async () => {
    const sheet = await loadSheet();
    let maxError = 0;
    let worst = '';

    const check = (actual: [number, number, number], expected: number[], label: string) => {
      for (let channel = 0; channel < 3; channel += 1) {
        const error = Math.abs(actual[channel] - (expected[channel] ?? 0));
        if (error > maxError) {
          maxError = error;
          worst = `${label} channel ${channel}`;
        }
      }
    };

    // Samples per boundary: from the first edge centre to the second edge centre.
    const steps = (SPACING + 1) * 4;
    const step = 0.25;

    // Vertical tile boundaries (left tile | right tile).
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLUMNS - 1; col += 1) {
        const indexA = originX(col) + TILE - 1;
        const indexB = originX(col + 1);
        const centerA = indexA + 0.5;
        const transitionStart = centerA + SPACING / 2;
        const transitionEnd = transitionStart + 1;
        for (let y = 0; y < TILE; y += 1) {
          const a = texel(sheet, indexA, originY(row) + y);
          const b = texel(sheet, indexB, originY(row) + y);
          const sampleY = originY(row) + y + 0.5;
          for (let i = 0; i <= steps; i += 1) {
            const sampleX = centerA + i * step;
            let expected: number[];
            if (sampleX <= transitionStart) {
              expected = [a[0], a[1], a[2]];
            } else if (sampleX >= transitionEnd) {
              expected = [b[0], b[1], b[2]];
            } else {
              const t = sampleX - transitionStart;
              expected = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * t);
            }
            check(
              sampleLinear(sheet, sampleX, sampleY),
              expected,
              `h-boundary row ${row} col ${col} y ${y} sample ${i}`,
            );
          }
        }
      }
    }

    // Horizontal tile boundaries (top tile / bottom tile).
    for (let col = 0; col < COLUMNS; col += 1) {
      for (let row = 0; row < ROWS - 1; row += 1) {
        const indexA = originY(row) + TILE - 1;
        const indexB = originY(row + 1);
        const centerA = indexA + 0.5;
        const transitionStart = centerA + SPACING / 2;
        const transitionEnd = transitionStart + 1;
        for (let x = 0; x < TILE; x += 1) {
          const a = texel(sheet, originX(col) + x, indexA);
          const b = texel(sheet, originX(col) + x, indexB);
          const sampleX = originX(col) + x + 0.5;
          for (let i = 0; i <= steps; i += 1) {
            const sampleY = centerA + i * step;
            let expected: number[];
            if (sampleY <= transitionStart) {
              expected = [a[0], a[1], a[2]];
            } else if (sampleY >= transitionEnd) {
              expected = [b[0], b[1], b[2]];
            } else {
              const t = sampleY - transitionStart;
              expected = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * t);
            }
            check(
              sampleLinear(sheet, sampleX, sampleY),
              expected,
              `v-boundary col ${col} row ${row} x ${x} sample ${i}`,
            );
          }
        }
      }
    }

    // Outer sheet edges: clamped linear samples stay on the edge tile texels.
    for (let row = 0; row < ROWS; row += 1) {
      for (let y = 0; y < TILE; y += 1) {
        const py = originY(row) + y;
        const sampleY = py + 0.5;
        const left = texel(sheet, MARGIN, py);
        const leftCenter = MARGIN + 0.5;
        for (let i = 0; i <= 10; i += 1) {
          check(sampleLinear(sheet, leftCenter - i * 0.25, sampleY), [left[0], left[1], left[2]], 'outer left edge');
        }
        const rightIndex = SHEET_WIDTH - MARGIN - 1;
        const right = texel(sheet, rightIndex, py);
        const rightCenter = rightIndex + 0.5;
        for (let i = 0; i <= 10; i += 1) {
          check(
            sampleLinear(sheet, rightCenter + i * 0.25, sampleY),
            [right[0], right[1], right[2]],
            'outer right edge',
          );
        }
      }
    }
    for (let col = 0; col < COLUMNS; col += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const px = originX(col) + x;
        const sampleX = px + 0.5;
        const top = texel(sheet, px, MARGIN);
        const topCenter = MARGIN + 0.5;
        for (let i = 0; i <= 10; i += 1) {
          check(sampleLinear(sheet, sampleX, topCenter - i * 0.25), [top[0], top[1], top[2]], 'outer top edge');
        }
        const bottomIndex = SHEET_HEIGHT - MARGIN - 1;
        const bottom = texel(sheet, px, bottomIndex);
        const bottomCenter = bottomIndex + 0.5;
        for (let i = 0; i <= 10; i += 1) {
          check(
            sampleLinear(sheet, sampleX, bottomCenter + i * 0.25),
            [bottom[0], bottom[1], bottom[2]],
            'outer bottom edge',
          );
        }
      }
    }

    expect(maxError, `worst linear-filter seam: ${worst}`).toBeLessThanOrEqual(MAX_LINEAR_ERROR);
  });
});
