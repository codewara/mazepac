import { describe, expect, it } from 'vitest';
import { createEngine, footprintOpen, tileAt, type Grid } from '../src/core';
import { CODEWARA_MAP, CODEWARA_POWER_CELLS, generateMaze } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

/**
 * Independent re-derivation of the lattice pellet rule (spec conformance):
 * power pellets at powerPellet-tile cells + one regular pellet per half-cell
 * lattice position whose footprint fits entirely inside 'pellet' cells.
 */
function expectedLatticePelletCount(grid: Grid): number {
  let n = 0;
  for (const t of grid.tiles) if (t === 'powerPellet') n++;
  for (let hy = 0; hy < grid.height * 2; hy++) {
    for (let hx = 0; hx < grid.width * 2; hx++) {
      const x = hx / 2;
      const y = hy / 2;
      const xs = Number.isInteger(x) ? [x] : [Math.floor(x), Math.floor(x) + 1];
      const ys = Number.isInteger(y) ? [y] : [Math.floor(y), Math.floor(y) + 1];
      let ok = true;
      for (const cy of ys) {
        if (cy < 0 || cy >= grid.height) {
          ok = false;
          break;
        }
        for (const cx0 of xs) {
          let cx = cx0;
          if (cx < 0 || cx >= grid.width) {
            const edge = cx < 0 ? 0 : grid.width - 1;
            if (tileAt(grid, edge, Math.floor(y)) !== 'tunnel') {
              ok = false;
              break;
            }
            cx = (cx + grid.width) % grid.width;
          }
          if (tileAt(grid, cx, cy) !== 'pellet') {
            ok = false;
            break;
          }
        }
        if (!ok) break;
      }
      if (ok) n++;
    }
  }
  return n;
}

describe('half-cell pellet lattice (addendum)', () => {
  it('Codewara: pellet total = lattice derivation, denser than one-per-cell', () => {
    const expected = expectedLatticePelletCount(CODEWARA_MAP.grid);
    expect(expected).toBeGreaterThan(1002); // the old one-per-cell total
    const engine = createEngine({ grid: CODEWARA_MAP.grid });
    expect(engine.snapshot.totalPellets).toBe(expected);
    expect(engine.pellets).toHaveLength(expected);
  });

  it('every pellet sits on the lattice, footprint-open, over pure "." cells', () => {
    const grid = CODEWARA_MAP.grid;
    const engine = createEngine({ grid });
    for (const p of engine.pellets) {
      expect(Number.isInteger(p.x * 2), `x ${p.x}`).toBe(true);
      expect(Number.isInteger(p.y * 2), `y ${p.y}`).toBe(true);
      expect(footprintOpen(grid, p.x, p.y)).toBe(true);
      if (p.power) continue; // power pellets sit on their powerPellet cell by design
      // Covered cells are all 'pellet' tiles → no pockets, dead ends, spawns,
      // tunnel markers or power cells ever host a lattice pellet.
      const xs = Number.isInteger(p.x) ? [p.x] : [Math.floor(p.x), Math.floor(p.x) + 1];
      const ys = Number.isInteger(p.y) ? [p.y] : [Math.floor(p.y), Math.floor(p.y) + 1];
      for (const cy of ys) {
        for (const cx0 of xs) {
          const cx = ((cx0 % grid.width) + grid.width) % grid.width;
          expect(tileAt(grid, cx, cy), `(${cx0},${cy}) under (${p.x},${p.y})`).toBe('pellet');
        }
      }
    }
  });

  it('the 4 power pellets stay at their balanced-corner full-cell positions', () => {
    const engine = createEngine({ grid: CODEWARA_MAP.grid });
    const powers = engine.pellets.filter((p) => p.power);
    expect(powers).toHaveLength(4);
    expect(powers.map((p) => `${p.x},${p.y}`).sort()).toEqual(
      CODEWARA_POWER_CELLS.map(([x, y]) => `${x},${y}`).sort(),
    );
    for (const p of powers) {
      expect(Number.isInteger(p.x)).toBe(true);
      expect(Number.isInteger(p.y)).toBe(true);
    }
  });

  it('half-step movement lands on lattice positions and eats register', () => {
    const engine = createEngine({
      grid: parseAscii([
        '#######',
        '#P....#',
        '#G....#',
        '#######',
      ]),
      ghostSpeed: 0.01, // ghosts stay parked; this test is about Pac eating
    });
    engine.setPacDirection('right');
    // Row 1 lattice pellets at x = 2, 2.5, 3, 3.5, 4, 4.5, 5 (spawn straddles
    // and the wall edge get none). Pac walks them one half-step at a time.
    for (let i = 0; i < 8; i++) engine.step();
    let s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 5, y: 1 });
    expect(s.pelletsEaten).toBe(7);
    expect(s.score).toBe(70);
    // One more step is blocked by the wall — no eat, no halt-crash.
    engine.step();
    s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 5, y: 1 });
    expect(s.pelletsEaten).toBe(7);
  });

  it('generated mazes get the same lattice treatment', () => {
    // (generator places pellets on open cells except the tunnel row)
    const grid = generateMaze(7);
    const engine = createEngine({ grid });
    expect(engine.snapshot.totalPellets).toBe(expectedLatticePelletCount(grid));
  });
});