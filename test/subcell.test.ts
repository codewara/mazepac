import { describe, expect, it } from 'vitest';
import {
  COLLISION_BOX,
  SUBCELLS_PER_TILE,
  createEngine,
  latticeStep,
} from '../src/core';
import { SUBCELL_PX, SPRITE_RATIOS, TILE_PX } from '../src/ui';
import { CODEWARA_MAP } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

/**
 * Sub-cell render geometry: the user's 75×23 map stays the LOGICAL grid;
 * each logical tile renders as a 2×2 sub-grid → 150×46 sub-cells at 24px =
 * a 3600×1104px canvas (exactly 2× the old CELL-24 board). The old tile
 * boundary runs through the middle of each 2-sub-cell corridor; pellets
 * render at the old tile center = the 4 sub-cells' meeting point.
 */

describe('sub-cell render geometry', () => {
  it('sub-grid dims: 75×23 logical → 150×46 sub-cells → 3600×1104px canvas', () => {
    const grid = CODEWARA_MAP.grid;
    expect(grid.width * SUBCELLS_PER_TILE).toBe(150);
    expect(grid.height * SUBCELLS_PER_TILE).toBe(46);
    expect(150 * SUBCELL_PX).toBe(3600);
    expect(46 * SUBCELL_PX).toBe(1104);
    expect(TILE_PX).toBe(48); // 2×2 sub-cells = exactly 2× the old CELL-24 tile
  });

  it('pellet render position == old-tile center == the 4 sub-cells meeting point', () => {
    const engine = createEngine({ grid: CODEWARA_MAP.grid });
    expect(engine.pellets).toHaveLength(491); // authority unchanged: 486 + 5
    for (const p of engine.pellets) {
      // Authority: tile home — even sub-cells (tile top-left).
      expect(p.x % SUBCELLS_PER_TILE).toBe(0);
      expect(p.y % SUBCELLS_PER_TILE).toBe(0);
      // Render: anchor + 1 sub-cell = an ODD (meeting-point) sub-cell —
      // the intersection of the tile's 4 sub-cells = corridor centerline.
      expect((p.x + 1) % SUBCELLS_PER_TILE).toBe(1);
      expect((p.y + 1) % SUBCELLS_PER_TILE).toBe(1);
      // == old-tile center at 2× scale: (tile + 0.5) × TILE_PX.
      expect((p.x + 1) * SUBCELL_PX).toBe((p.x / SUBCELLS_PER_TILE + 0.5) * TILE_PX);
      expect((p.y + 1) * SUBCELL_PX).toBe((p.y / SUBCELLS_PER_TILE + 0.5) * TILE_PX);
    }
  });

  it('sprite rendered size == ratio × 48px (2× the old physical sizes)', () => {
    expect(SPRITE_RATIOS.pac.w * TILE_PX).toBeCloseTo(33.6); // Pac 33.6×36
    expect(SPRITE_RATIOS.pac.h * TILE_PX).toBeCloseTo(36);
    expect(SPRITE_RATIOS.ghost.w * TILE_PX).toBeCloseTo(38.4); // Blinky 38.4×40.8
    expect(SPRITE_RATIOS.ghost.h * TILE_PX).toBeCloseTo(40.8);
  });

  it('collision box == 40.8px (0.85 tile = 1.7 sub-cells)', () => {
    expect(COLLISION_BOX * SUBCELLS_PER_TILE).toBeCloseTo(1.7);
    expect(COLLISION_BOX * TILE_PX).toBeCloseTo(40.8);
  });

  it('strict tunnel wrap row 11 (logical) at sub-cell granularity', () => {
    const grid = CODEWARA_MAP.grid;
    const y = 11 * SUBCELLS_PER_TILE; // logical row 11 → sub-cell row 22
    // Walk the tunnel edges in sub-cell units (sub-grid width 150).
    expect(latticeStep(grid, { x: 0, y }, 'left')).toEqual({ x: 149, y });
    expect(latticeStep(grid, { x: 149, y }, 'right')).toEqual({ x: 0, y });
    // Adjacent logical rows: edges are not tunnel tiles → no wrap.
    expect(latticeStep(grid, { x: 0, y: y - 2 }, 'left')).toBeNull();
    expect(latticeStep(grid, { x: 0, y: y + 2 }, 'left')).toBeNull();
  });

  it('half-tick = 1 sub-cell step (= 0.5 logical tile)', () => {
    const grid = parseAscii([
      '######',
      '#P..G#',
      '######',
    ]);
    // latticeStep itself is a 1-sub-cell step.
    expect(latticeStep(grid, { x: 2, y: 2 }, 'right')).toEqual({ x: 3, y: 2 });
    // One engine tick = one half-tick = exactly 1 sub-cell.
    const engine = createEngine({ grid, ghostSpeed: 0.01 });
    engine.setPacDirection('right'); // home (2,2)
    const before = engine.snapshot.pac.pos;
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: before.x + 1, y: before.y });
  });
});