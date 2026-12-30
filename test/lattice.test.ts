import { describe, expect, it } from 'vitest';
import {
  cellsCovered,
  createEngine,
  footprintOpen,
  latticeStep,
} from '../src/core';
import { CODEWARA_MAP } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

describe('half-cell lattice on the undoubled 76×26 grid (footprint = 1 cell)', () => {
  it('the grid stays 76×26 — positions carry the 0.5-cell granularity', () => {
    const grid = CODEWARA_MAP.grid;
    expect(grid.width).toBe(76);
    expect(grid.height).toBe(26);
  });

  it('footprint passability: open corridor yes, wall/decor no', () => {
    const grid = parseAscii([
      '#####',
      '#P..#',
      '#.x.#', // x = decor pocket
      '#####',
    ]);
    // Corridor cell (1,1) home: footprint = exactly that cell → fits.
    expect(footprintOpen(grid, 1, 1)).toBe(true);
    // Wall cell (0,0): blocked.
    expect(footprintOpen(grid, 0, 0)).toBe(false);
    // Decor pocket (2,2): blocked even though it looks "open".
    expect(footprintOpen(grid, 2, 2)).toBe(false);
    // Mid-straddle over two open corridor cells fits.
    expect(footprintOpen(grid, 2.5, 1)).toBe(true);
    // Mid-straddle into the wall at (4,1): blocked.
    expect(footprintOpen(grid, 3.5, 1)).toBe(false);
  });

  it('latticeStep moves half a cell, blocks on walls, wraps on tunnel rows', () => {
    const grid = parseAscii([
      '#######',
      '=P...G=',
      '#######',
    ]);
    // Half-cell steps right from Pac home (1,1).
    expect(latticeStep(grid, { x: 1, y: 1 }, 'right')).toEqual({ x: 1.5, y: 1 });
    expect(latticeStep(grid, { x: 1.5, y: 1 }, 'right')).toEqual({ x: 2, y: 1 });
    // Blocked by the wall row above.
    expect(latticeStep(grid, { x: 1, y: 1 }, 'up')).toBeNull();
    // Wrap left from the tunnel edge: x=-0.5 normalizes to 6.5 (the
    // half-straddle between the right tunnel cell and cell 0).
    const wrapped = latticeStep(grid, { x: 0, y: 1 }, 'left');
    expect(wrapped).toEqual({ x: 6.5, y: 1 });
    expect(latticeStep(grid, wrapped!, 'left')).toEqual({ x: 6, y: 1 }); // cell (6,1) home
    // Non-tunnel row: no wrap.
    const grid2 = parseAscii([
      '#####',
      'P...G',
      '#####',
    ]);
    expect(latticeStep(grid2, { x: 0, y: 1 }, 'left')).toBeNull();
  });

  it('cellsCovered reports the ASCII cells under a footprint', () => {
    const grid = CODEWARA_MAP.grid;
    // At home: exactly one cell.
    expect(cellsCovered(grid, 40, 22)).toEqual([{ x: 40, y: 22 }]);
    // Mid-straddle: two cells.
    expect(cellsCovered(grid, 40.5, 22)).toEqual([
      { x: 40, y: 22 },
      { x: 41, y: 22 },
    ]);
  });

  it('fractional ghost speed: 0.875 → 7 half-steps (3.5 cells) in 8 ticks', () => {
    const engine = createEngine({
      grid: parseAscii([
        '#########',
        '#G....P.#',
        '#########',
      ]),
      ghostSpeed: 0.875,
    });
    engine.setPacDirection('up'); // Pac pinned against the wall
    for (let i = 0; i < 8; i++) engine.step();
    const s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 6, y: 1 }); // never moved (cell (6,1) home)
    // Ghost home (1,1) + 7 half-steps right = (4.5, 1).
    expect(s.ghosts[0]!.pos).toEqual({ x: 4.5, y: 1 });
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