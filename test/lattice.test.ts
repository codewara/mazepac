import { describe, expect, it } from 'vitest';
import {
  createEngine,
  footprintOpen,
  latticeStep,
} from '../src/core';
import { CODEWARA_MAP } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

describe('sub-cell lattice on the 75×23 grid (2×2 sub-cells per tile, footprint = 1 tile)', () => {
  it('the grid stays 75×23 — positions carry the sub-cell granularity (150×46)', () => {
    const grid = CODEWARA_MAP.grid;
    expect(grid.width).toBe(75);
    expect(grid.height).toBe(23);
  });

  it('footprint passability: open corridor yes, wall/decor no', () => {
    const grid = parseAscii([
      '#####',
      '#P..#',
      '#.x.#', // x = decor pocket
      '#####',
    ]);
    // Corridor cell (1,1) home (even sub-cells): footprint = exactly that
    // tile → fits.
    expect(footprintOpen(grid, 2, 2)).toBe(true);
    // Wall cell (0,0): blocked.
    expect(footprintOpen(grid, 0, 0)).toBe(false);
    // Decor pocket (2,2) → sub-cell home (4,4): blocked even though it looks "open".
    expect(footprintOpen(grid, 4, 4)).toBe(false);
    // Mid-straddle over two open corridor cells fits (cell x=2.5 → sub-cell 5).
    expect(footprintOpen(grid, 5, 2)).toBe(true);
    // Mid-straddle into the wall at (4,1) (sub-cell 7,2): blocked.
    expect(footprintOpen(grid, 7, 2)).toBe(false);
  });

  it('latticeStep moves one sub-cell, blocks on walls, wraps on tunnel rows', () => {
    const grid = parseAscii([
      '#######',
      '=P...G=',
      '#######',
    ]);
    // Sub-cell steps right from the Pac home (1,1) → (2,2).
    expect(latticeStep(grid, { x: 2, y: 2 }, 'right')).toEqual({ x: 3, y: 2 });
    expect(latticeStep(grid, { x: 3, y: 2 }, 'right')).toEqual({ x: 4, y: 2 });
    // Blocked by the wall row above.
    expect(latticeStep(grid, { x: 2, y: 2 }, 'up')).toBeNull();
    // Wrap left from the tunnel edge: x=-1 normalizes to 13 (the
    // half-tile straddle between the right tunnel cell and cell 0).
    const wrapped = latticeStep(grid, { x: 0, y: 2 }, 'left');
    expect(wrapped).toEqual({ x: 13, y: 2 });
    expect(latticeStep(grid, wrapped!, 'left')).toEqual({ x: 12, y: 2 }); // cell (6,1) home
    // Non-tunnel row: no wrap.
    const grid2 = parseAscii([
      '#####',
      'P...G',
      '#####',
    ]);
    expect(latticeStep(grid2, { x: 0, y: 2 }, 'left')).toBeNull();
  });

  it('fractional ghost speed: 0.875 → 7 sub-cell steps (3.5 tiles) in 8 ticks', () => {
    const engine = createEngine({
      grid: parseAscii([
        '##########',
        '#G.......#',
        '#####.####',
        '#####P####',
      ]),
      ghostSpeed: 0.875,
    });
    // Pac's home has a wall to its left → default direction blocked → pinned.
    for (let i = 0; i < 8; i++) engine.step();
    const s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 10, y: 6 }); // never moved (spawn (5,3) home)
    // Ghost home (2,2) + 7 sub-cell steps right (straight corridor) = (9, 2).
    expect(s.ghosts[0]!.pos).toEqual({ x: 9, y: 2 });
  });

  it('lattice determinism: identical configs + inputs → identical states', () => {
    const script = ['right', 'right', 'down', 'left', 'up', 'right'] as const;
    const run = () => {
      const engine = createEngine({ grid: CODEWARA_MAP.grid });
      const states: unknown[] = [];
      for (let i = 0; i < 200; i++) {
        engine.setPacDirection(script[i % script.length]!);
        engine.step();
        states.push(engine.snapshot);
        if (engine.snapshot.caught || engine.snapshot.cleared) break;
      }
      return JSON.stringify(states);
    };
    const a = run();
    const b = run();
    expect(a).toBe(b);
    const parsed = JSON.parse(a) as { tick: number }[];
    expect(parsed.length).toBeGreaterThan(10);
  });
});