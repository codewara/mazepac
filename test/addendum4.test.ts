import { describe, expect, it } from 'vitest';
import { COLLISION_BOX, createEngine, detectCollision } from '../src/core';
import { SPRITE_RATIOS } from '../src/ui';
import { parseAscii } from '../src/maps/loader';

/**
 * Addendum 4 (design dimensions): collision box = 34×34 on a 40×40 cell
 * (= 0.85·S) for BOTH sprites, and direction changes gated to grid
 * transitions — sprites never turn WITHIN one grid cell.
 */

const MAP = (): ReturnType<typeof parseAscii> =>
  parseAscii([
    '######',
    '#P...#',
    '#...G#',
    '######',
  ]);

describe('addendum 4: collision box = 0.85·cell (both sprites)', () => {
  it('COLLISION_BOX is 34/40 of the cell', () => {
    expect(COLLISION_BOX).toBe(0.85);
    expect(COLLISION_BOX * 40).toBe(34); // design px on a 40×40 cell
  });

  it("'landed' fires for box deltas < 0.85 and not at exactly 0.85 (both axes)", () => {
    // Boxes of side 0.85 overlap iff both |Δ| < 0.85 (half-open boxes).
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0.84, y: 0 }),
    ).toBe('landed');
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0.85, y: 0 }),
    ).toBe(null);
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0.84 }),
    ).toBe('landed');
    expect(
      detectCollision({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0.85 }),
    ).toBe(null);
    // The 3-case structure is unchanged: head-on swap still registers.
    expect(
      detectCollision({ x: 75.5, y: 12 }, { x: 0, y: 12 }, { x: 0, y: 12 }, { x: 75.5, y: 12 }),
    ).toBe('swapped');
  });
});

describe('addendum 4: sprite visual sizes = design ratios of the cell', () => {
  it('Pac 28×30 and ghost 32×34 on a 40×40 cell (renderer draws ratio × CELL)', () => {
    // Design units: cell 40×40; Pac 28×30; ghost 32×34; collision 34×34.
    expect(SPRITE_RATIOS.pac.w * 40).toBe(28);
    expect(SPRITE_RATIOS.pac.h * 40).toBe(30);
    expect(SPRITE_RATIOS.ghost.w * 40).toBe(32);
    expect(SPRITE_RATIOS.ghost.h * 40).toBe(34);
    expect(COLLISION_BOX * 40).toBe(34);
    // Rendered size = ratio × cell (CELL = 24 canvas px in the renderer).
    const CELL = 24;
    expect(SPRITE_RATIOS.pac.w * CELL).toBeCloseTo(16.8);
    expect(SPRITE_RATIOS.pac.h * CELL).toBeCloseTo(18);
    expect(SPRITE_RATIOS.ghost.w * CELL).toBeCloseTo(19.2);
    expect(SPRITE_RATIOS.ghost.h * CELL).toBeCloseTo(20.4);
  });
});

describe('addendum 4: no turns within one grid cell', () => {
  it('mid-cell perpendicular input is buffered: motion continues on the current axis, turn fires at the next home', () => {
    const engine = createEngine({ grid: MAP(), ghostSpeed: 0.01 });
    engine.setPacDirection('right'); // home (1,1) → applies immediately
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 1.5, y: 1 });
    // Mid-cell (1.5,1): 'down' is footprint-legal RIGHT HERE (cells (1,1),(2,1),
    // (1,2),(2,2) all open) — the old model would turn mid-cell. It must not:
    engine.setPacDirection('down');
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 2, y: 1 }); // no mid-cell turn
    // At home (2,1) the buffered turn is legal → applies at the transition.
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 2, y: 1.5 });
  });

  it('mid-cell input that is illegal at the next home is dropped — trajectory continues (addendum 2 intact)', () => {
    const engine = createEngine({ grid: MAP(), ghostSpeed: 0.01 });
    engine.setPacDirection('right');
    engine.step(); // (1.5,1)
    engine.setPacDirection('up'); // wall above → illegal at every home here
    engine.step(); // (2,1): buffered 'up' validated → dropped
    engine.step(); // (2.5,1): still on the current axis
    expect(engine.snapshot.pac.pos).toEqual({ x: 2.5, y: 1 });
    expect(engine.snapshot.caught).toBe(false);
  });

  it('a latest mid-cell input replaces an earlier buffered one (no dead-input queue)', () => {
    const engine = createEngine({ grid: MAP(), ghostSpeed: 0.01 });
    engine.setPacDirection('right');
    engine.step(); // (1.5,1)
    engine.setPacDirection('down'); // buffered (would turn at (2,1))
    engine.setPacDirection('left'); // replaces the buffer
    engine.step(); // (2,1) — current axis unaffected by the buffer
    engine.step(); // buffered 'left' fires at the home → (1.5,1), NOT (2,1.5)
    expect(engine.snapshot.pac.pos).toEqual({ x: 1.5, y: 1 });
  });
});