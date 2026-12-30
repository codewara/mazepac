import { describe, expect, it } from 'vitest';
import {
  buildSubGrid,
  cellsCovered,
  createEngine,
  footprintOpen,
  homeOf,
  subStep,
  type SubPos,
} from '../src/core';
import { CODEWARA_MAP } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

describe('sub-cell doubled grid (152×52) + 2×2 footprints', () => {
  it('Codewara doubles to 152×52 sub-cells', () => {
    const sub = buildSubGrid(CODEWARA_MAP.grid);
    expect(sub.width).toBe(152);
    expect(sub.height).toBe(52);
    // Open sub-cells = 4 per open ASCII cell (walls/decor excluded).
    const grid = CODEWARA_MAP.grid;
    let openCells = 0;
    for (const t of grid.tiles) if (t !== 'wall' && t !== 'decor') openCells++;
    expect(sub.open.reduce((a, b) => a + b, 0)).toBe(openCells * 4);
  });

  it('footprint passability: open corridor yes, wall/decor no', () => {
    const grid = parseAscii([
      '#####',
      '#P..#',
      '#.x.#', // x = decor pocket
      '#####',
    ]);
    const sub = buildSubGrid(grid);
    // Corridor cell (1,1): footprint at home fits.
    expect(footprintOpen(sub, grid, 2, 2)).toBe(true);
    // Wall cell (0,0): blocked.
    expect(footprintOpen(sub, grid, 0, 0)).toBe(false);
    // Decor pocket (2,2): blocked even though it looks "open".
    expect(footprintOpen(sub, grid, 4, 4)).toBe(false);
    // Mid-straddle over two open corridor cells fits.
    expect(footprintOpen(sub, grid, 3, 2)).toBe(true);
  });

  it('subStep moves 1 sub-cell, blocks on walls, wraps on tunnel rows', () => {
    const grid = parseAscii([
      '#######',
      '=P...G=',
      '#######',
    ]);
    const sub = buildSubGrid(grid);
    // 1 sub-cell right per step (half an ASCII cell).
    expect(subStep(grid, sub, { x: 2, y: 2 }, 'right')).toEqual({ x: 3, y: 2 });
    expect(subStep(grid, sub, { x: 3, y: 2 }, 'right')).toEqual({ x: 4, y: 2 });
    // Blocked by the wall row above.
    expect(subStep(grid, sub, { x: 2, y: 2 }, 'up')).toBeNull();
    // Wrap left from the tunnel edge: x=-1 normalizes to sub-cell 13 (the
    // mid-straddle between the right tunnel cell and cell 0).
    const wrapped = subStep(grid, sub, { x: 0, y: 2 }, 'left');
    expect(wrapped).toEqual({ x: 13, y: 2 });
    expect(subStep(grid, sub, wrapped!, 'left')).toEqual({ x: 12, y: 2 }); // cell (6,1) home
    // Non-tunnel row: no wrap.
    const grid2 = parseAscii([
      '#####',
      'P...G',
      '#####',
    ]);
    const sub2 = buildSubGrid(grid2);
    expect(subStep(grid2, sub2, { x: 0, y: 2 }, 'left')).toBeNull();
  });

  it('cellsCovered reports the ASCII cells under a footprint', () => {
    const grid = CODEWARA_MAP.grid;
    const sub = buildSubGrid(grid);
    // At home: exactly one cell.
    expect(cellsCovered(grid, sub, homeOf({ x: 40, y: 22 }))).toEqual([{ x: 40, y: 22 }]);
    // Mid-straddle: two cells.
    const mid: SubPos = { x: 81, y: 44 };
    expect(cellsCovered(grid, sub, mid)).toEqual([
      { x: 40, y: 22 },
      { x: 41, y: 22 },
    ]);
  });

  it('fractional ghost speed: 0.875 → 7 sub-cells in 8 ticks', () => {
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
    expect(s.pac.pos).toEqual({ x: 12, y: 2 }); // never moved
    // Ghost home (2,2) + 7 sub-cells right = 9.
    expect(s.ghosts[0]!.pos).toEqual({ x: 9, y: 2 });
  });

  it('sub-cell determinism: identical configs + inputs → identical states', () => {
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