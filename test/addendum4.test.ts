import { describe, expect, it } from 'vitest';
import { COLLISION_BOX, SUBCELLS_PER_TILE, createEngine, detectCollision } from '../src/core';
import { SPRITE_RATIOS, TILE_PX } from '../src/ui';
import { parseAscii } from '../src/maps/loader';

/**
 * Addendum 4 (design dimensions): collision box = 34×34 on a 40×40 cell
 * (= 0.85·S; on the 48px render tile = 40.8px = 1.7 sub-cells) for BOTH
 * sprites, and direction changes gated to grid transitions — sprites never
 * turn WITHIN one grid cell. Positions are in sub-cell units (150×46 render
 * grid): a tile home = even coordinates; turns apply at tile homes only.
 */

const MAP = (): ReturnType<typeof parseAscii> =>
  parseAscii([
    '######',
    '#P...#',
    '#...G#',
    '######',
  ]);

describe('addendum 4: collision box = 0.85·tile (both sprites)', () => {
  it('COLLISION_BOX is 34/40 of the tile — 40.8px on the 48px render tile', () => {
    expect(COLLISION_BOX).toBe(0.85);
    expect(COLLISION_BOX * 40).toBe(34); // design px on a 40×40 cell
    expect(COLLISION_BOX * SUBCELLS_PER_TILE).toBeCloseTo(1.7); // sub-cell units
    expect(COLLISION_BOX * TILE_PX).toBeCloseTo(40.8); // render px (48px tile)
  });

  it("'landed' fires for box deltas < 1.7 sub-cells and not at exactly the box (both axes)", () => {
    // Boxes of side 1.7 sub-cells overlap iff both |Δ| < 1.7 (half-open boxes).
    const box = COLLISION_BOX * SUBCELLS_PER_TILE;
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: box - 0.01, y: 0 }),
    ).toBe('landed');
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: box, y: 0 }),
    ).toBe(null);
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: box - 0.01 }),
    ).toBe('landed');
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: box }),
    ).toBe(null);
    // The 3-case structure is unchanged: head-on swap still registers.
    expect(
      detectCollision({ x: 151, y: 24 }, { x: 0, y: 24 }, { x: 0, y: 24 }, { x: 151, y: 24 }),
    ).toBe('swapped');
  });
});

describe('addendum 4: sprite visual sizes = design ratios of the tile', () => {
  it('Pac 28×30 and ghost 32×34 on a 40×40 cell (renderer draws ratio × TILE_PX = 48)', () => {
    // Design units: cell 40×40; Pac 28×30; ghost 32×34; collision 34×34.
    expect(SPRITE_RATIOS.pac.w * 40).toBe(28);
    expect(SPRITE_RATIOS.pac.h * 40).toBe(30);
    expect(SPRITE_RATIOS.ghost.w * 40).toBe(32);
    expect(SPRITE_RATIOS.ghost.h * 40).toBe(34);
    expect(COLLISION_BOX * 40).toBe(34);
    // Rendered size = ratio × TILE_PX (48 canvas px; SUBCELL_PX = 24).
    expect(TILE_PX).toBe(48);
    expect(SPRITE_RATIOS.pac.w * TILE_PX).toBeCloseTo(33.6);
    expect(SPRITE_RATIOS.pac.h * TILE_PX).toBeCloseTo(36);
    expect(SPRITE_RATIOS.ghost.w * TILE_PX).toBeCloseTo(38.4);
    expect(SPRITE_RATIOS.ghost.h * TILE_PX).toBeCloseTo(40.8);
  });
});

describe('addendum 4: no turns within one grid cell', () => {
  it('mid-cell perpendicular input is buffered: motion continues on the current axis, turn fires at the next home', () => {
    const engine = createEngine({ grid: MAP(), ghostSpeed: 0.01 });
    engine.setPacDirection('right'); // home (2,2) → applies immediately
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 3, y: 2 });
    // Mid-cell (3,2): 'down' is footprint-legal RIGHT HERE (cells (1,1),(2,1),
    // (1,2),(2,2) all open) — the old model would turn mid-cell. It must not:
    engine.setPacDirection('down');
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 4, y: 2 }); // no mid-cell turn
    // At home (4,2) the buffered turn is legal → applies at the transition.
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 4, y: 3 });
  });

  it('mid-cell input that is illegal at the next home is dropped — trajectory continues (addendum 2 intact)', () => {
    const engine = createEngine({ grid: MAP(), ghostSpeed: 0.01 });
    engine.setPacDirection('right');
    engine.step(); // (3,2)
    engine.setPacDirection('up'); // wall above → illegal at every home here
    engine.step(); // (4,2): buffered 'up' validated → dropped
    engine.step(); // (5,2): still on the current axis
    expect(engine.snapshot.pac.pos).toEqual({ x: 5, y: 2 });
    expect(engine.snapshot.caught).toBe(false);
  });

  it('a latest mid-cell input replaces an earlier buffered one (no dead-input queue)', () => {
    const engine = createEngine({ grid: MAP(), ghostSpeed: 0.01 });
    engine.setPacDirection('right');
    engine.step(); // (3,2)
    engine.setPacDirection('down'); // buffered (would turn at (4,2))
    engine.setPacDirection('left'); // replaces the buffer
    engine.step(); // (4,2) — current axis unaffected by the buffer
    engine.step(); // buffered 'left' fires at the home → (3,2), NOT (4,3)
    expect(engine.snapshot.pac.pos).toEqual({ x: 3, y: 2 });
  });
});