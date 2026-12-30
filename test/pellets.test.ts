import { describe, expect, it } from 'vitest';
import { createEngine, tileAt, type Grid } from '../src/core';
import { CODEWARA_MAP, CODEWARA_POWER_CELLS, generateMaze } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

/**
 * Independent re-derivation of the addendum-3 pellet rule: exactly ONE
 * pellet per open corridor tile ('pellet') + one power pellet per
 * 'powerPellet' tile, each at the tile's home (center) position — a line
 * along the corridor, never a 2D lattice.
 */
function expectedPelletCount(grid: Grid): number {
  let n = 0;
  for (const t of grid.tiles) if (t === 'pellet' || t === 'powerPellet') n++;
  return n;
}

const CORRIDOR = (): Grid =>
  parseAscii([
    '#######',
    '#P....#',
    '#G....#',
    '#######',
  ]);

describe('one pellet per open corridor tile (addendum 3)', () => {
  it('Codewara: total = open corridor tiles = 1006 (1002 regular + 4 power), NOT the 9-per-tile lattice', () => {
    // Map source ROWS: 1002 '.' + 4 'o' tiles (unchanged since b8d564f);
    // same tile set as the approved Phase 2 build (its engine counted
    // totalPellets = pellet + powerPellet tiles = 1006).
    expect(expectedPelletCount(CODEWARA_MAP.grid)).toBe(1006);
    const engine = createEngine({ grid: CODEWARA_MAP.grid });
    expect(engine.snapshot.totalPellets).toBe(1006);
    expect(engine.pellets).toHaveLength(1006);
  });

  it('exactly 1 pellet per tile at its home — never 9, never half-cell offsets', () => {
    const grid = CODEWARA_MAP.grid;
    const engine = createEngine({ grid });
    const keys = new Set<string>();
    for (const p of engine.pellets) {
      // integer anchor = footprint covers exactly one ASCII cell (tile center)
      expect(Number.isInteger(p.x), `x ${p.x}`).toBe(true);
      expect(Number.isInteger(p.y), `y ${p.y}`).toBe(true);
      const key = `${p.x},${p.y}`;
      expect(keys.has(key), `duplicate pellet at ${key} (the 9-per-tile bug)`).toBe(false);
      keys.add(key);
      const t = tileAt(grid, p.x, p.y);
      expect(t).toBe(p.power ? 'powerPellet' : 'pellet');
    }
    // every open corridor tile (and power tile) hosts exactly one pellet
    expect(keys.size).toBe(expectedPelletCount(grid));
  });

  it('pellets line up along the corridor: consecutive homes, no 2D spreading', () => {
    const grid = CORRIDOR();
    const engine = createEngine({ grid, ghostSpeed: 0.01 });
    // Row 1 corridor tiles x=2..5 → one pellet each, consecutive integers.
    expect(
      engine.pellets.filter((p) => p.y === 1).map((p) => p.x).sort((a, b) => a - b),
    ).toEqual([2, 3, 4, 5]);
    expect(
      engine.pellets.filter((p) => p.y === 2).map((p) => p.x).sort((a, b) => a - b),
    ).toEqual([2, 3, 4, 5]);
    // spawn tiles host none; nothing at half-cell offsets
    for (const p of engine.pellets) {
      expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
      expect(tileAt(grid, p.x, p.y)).not.toBe('spawnPac');
    }
  });

  it('eat on center pass: landing on each tile home eats that tile\'s pellet once', () => {
    const engine = createEngine({ grid: CORRIDOR(), ghostSpeed: 0.01 });
    engine.setPacDirection('right');
    engine.step(); // (1.5, 1): mid-corridor — no pellet at half-cell offsets
    expect(engine.snapshot.pelletsEaten).toBe(0);
    for (let i = 0; i < 7; i++) engine.step(); // homes (2,1) … (5,1), then wall-blocked
    const s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 5, y: 1 });
    expect(s.pelletsEaten).toBe(4); // one per corridor tile passed
    expect(s.score).toBe(40);
    engine.step(); // blocked by the wall — no eat, no halt-crash
    expect(engine.snapshot.pelletsEaten).toBe(4);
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

  it('generated mazes get the same one-per-tile treatment', () => {
    const grid = generateMaze(7);
    const engine = createEngine({ grid });
    expect(engine.snapshot.totalPellets).toBe(expectedPelletCount(grid));
  });
});