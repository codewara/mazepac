import { describe, expect, it } from 'vitest';
import {
  PELLET_FILL,
  SPRITE_SCALE,
  TILE_PX,
  WALL_ACCENT_STROKE,
  WALL_ACCENT_TILES,
  WALL_DUAL_CORNERS,
  WALL_INSET_FRAC,
  WALL_LINE_WIDTH,
  WALL_STROKE,
} from '../src/ui';
import { CODEWARA_MAP } from '../src/maps';

/**
 * Render styling (reviewer directive): walls are inset rounded OUTLINE strokes
 * (inset 0.25–0.35×cell), sprites are aspect-square 1.35–1.55×cell. Purely
 * visual — map geometry/pellets are asserted untouched by the map census tests.
 */

describe('render styling: wall outline strokes', () => {
  it('stroke inset is within 0.25–0.35 × cell and lineWidth within 4–5px', () => {
    expect(WALL_INSET_FRAC).toBeGreaterThanOrEqual(0.25);
    expect(WALL_INSET_FRAC).toBeLessThanOrEqual(0.35);
    expect(WALL_INSET_FRAC * TILE_PX).toBeCloseTo(14.4); // 0.30 × 48
    // 3600×1104 canvas CSS-scaled to ~1100px (≈0.3×): the old 2px was a
    // ~0.6px hairline; 4–5 canvas px ≈ 1.2–1.5px on screen (reviewer).
    expect(WALL_LINE_WIDTH).toBeGreaterThanOrEqual(4);
    expect(WALL_LINE_WIDTH).toBeLessThanOrEqual(5);
  });
});

describe('render styling: Codewara lettering accent split', () => {
  const WALL_GLYPHS = new Set(['─', '│', '┌', '┐', '└', '┘', '┼']);
  const vis = CODEWARA_MAP.visualLines!;
  const glyphAt = (key: string): string => {
    const comma = key.indexOf(',');
    const x = Number(key.slice(0, comma));
    const y = Number(key.slice(comma + 1));
    return vis[y]![x]!;
  };

  it('base walls #ffffff, lettering accent #ff0000 (user directive)', () => {
    expect(WALL_STROKE).toBe('#ffffff');
    expect(WALL_ACCENT_STROKE).toBe('#ff0000');
  });

  it('accent set non-empty; every coord is a visualLines wall tile', () => {
    expect(WALL_ACCENT_TILES.size).toBe(322);
    for (const key of WALL_ACCENT_TILES) {
      expect(key).toMatch(/^\d+,\d+$/);
      expect(WALL_GLYPHS.has(glyphAt(key))).toBe(true);
    }
  });

  it('every letter region carries accent tiles; the r island stays white', () => {
    const regions: [number, number, number, number][] = [
      [4, 12, 6, 16], // C
      [14, 20, 10, 16], // o
      [22, 28, 10, 16], // d bowl
      [26, 28, 6, 9], // d stem
      [30, 36, 10, 16], // e
      [38, 46, 10, 16], // w
      [48, 54, 10, 16], // a 1st
      [56, 62, 10, 16], // r
      [64, 70, 10, 16], // a 2nd
    ];
    for (const [x0, x1, y0, y1] of regions) {
      let n = 0;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) if (WALL_ACCENT_TILES.has(`${x},${y}`)) n++;
      expect(n).toBeGreaterThan(0);
    }
    // The separate white maze island under r's overhang stays base-coloured.
    for (let y = 14; y <= 16; y++)
      for (let x = 60; x <= 62; x++)
        expect(WALL_ACCENT_TILES.has(`${x},${y}`)).toBe(false);
  });

  it('the 3 dual-corner ┼ cells split into two distinct rounded curves', () => {
    const ARMS: Record<string, [string, string]> = {
      '┌': ['down', 'right'],
      '┐': ['down', 'left'],
      '└': ['up', 'right'],
      '┘': ['up', 'left'],
    };
    const keys = Object.keys(WALL_DUAL_CORNERS).sort();
    expect(keys).toEqual(['30,16', '4,6', '70,16']);
    for (const key of keys) {
      const { red, white } = WALL_DUAL_CORNERS[key]!;
      expect(glyphAt(key)).toBe('┼');
      expect(WALL_ACCENT_TILES.has(key)).toBe(true);
      expect(red).not.toBe(white);
      const a = ARMS[red]!;
      const b = ARMS[white]!;
      // Two back-to-back corners: disjoint arms covering all four directions.
      expect(new Set([...a, ...b]).size).toBe(4);
    }
  });
});

describe('render styling: pellet fill', () => {
  it('pellets and power pellets are #ffff00 yellow (user addendum)', () => {
    // One fill for both `.` and `o`; power pellets stay distinct by SIZE
    // (0.31 vs 0.14 × tile radius), not colour.
    expect(PELLET_FILL).toBe('#ffff00');
  });
});

describe('render styling: sprite scale band', () => {
  it('sprite is 1.35–1.55 × cell, aspect-square', () => {
    expect(SPRITE_SCALE).toBeGreaterThanOrEqual(1.35);
    expect(SPRITE_SCALE).toBeLessThanOrEqual(1.55);
  });

  it('sprite centered on a 1-tile corridor clears the inset wall strokes', () => {
    // Half-sprite must stay inside half-corridor + inset (stroke position).
    const halfSprite = (SPRITE_SCALE * TILE_PX) / 2;
    const clearance = TILE_PX / 2 + WALL_INSET_FRAC * TILE_PX - halfSprite;
    expect(clearance).toBeGreaterThan(0); // 38.4 - 34.8 = 3.6px each side
  });
});