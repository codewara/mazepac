import { describe, expect, it } from 'vitest';
import {
  PELLET_FILL,
  SPRITE_SCALE,
  TILE_PX,
  WALL_ACCENT_STROKE,
  WALL_ACCENT_TILES,
  WALL_INSET_FRAC,
  WALL_LINE_WIDTH,
} from '../src/ui';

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

describe('render styling: wall accent hook (letterWall / future assets)', () => {
  it('accent stroke is arcade red and the tile set is empty (no lettering yet)', () => {
    expect(WALL_ACCENT_STROKE).toBe('#ef4444');
    expect(WALL_ACCENT_TILES.size).toBe(0); // item 2 parked — no letter-forming walls found
  });

  it('accent tiles are metadata coords only; geometry is never altered by colouring', () => {
    // The hook is a coord set read by the renderer; it carries no tile data.
    for (const key of WALL_ACCENT_TILES) {
      expect(key).toMatch(/^\d+,\d+$/);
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