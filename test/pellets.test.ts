import { describe, expect, it } from 'vitest';
import { SUBCELLS_PER_TILE, createEngine, tileAt, type Grid } from '../src/core';
import { CODEWARA_MAP, generateMaze } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

/**
 * Independent re-derivation of the addendum-3 pellet rule: exactly ONE
 * pellet per open corridor tile ('pellet') + one power pellet per
 * 'powerPellet' tile, each at the tile's home — the tile top-left in
 * sub-cell units (even/even; the renderer draws it at the sub-grid meeting
 * point = tile center) — a line along the corridor, never a 2D lattice.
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
  it('Codewara (user\'s actual map): total = the map\'s own pellet chars = 491 (486 regular + 5 power), NOT the 9-per-tile lattice', () => {
    // Map source ROWS (byte-exact transcription): 486 '.' + 5 'o' tiles.
    // totalPellets = pellet + powerPellet tiles — the map's chars ARE the
    // pellet placement (no derivation).
    expect(expectedPelletCount(CODEWARA_MAP.grid)).toBe(491);
    const engine = createEngine({ grid: CODEWARA_MAP.grid });
    expect(engine.snapshot.totalPellets).toBe(491);
    expect(engine.pellets).toHaveLength(491);
  });

  it('exactly 1 pellet per tile at its home — never 9, never odd sub-cell offsets', () => {
    const grid = CODEWARA_MAP.grid;
    const engine = createEngine({ grid });
    const keys = new Set<string>();
    for (const p of engine.pellets) {
      // even sub-cell anchor = tile home (footprint covers exactly one
      // logical tile); the renderer draws it at the sub-grid meeting point.
      expect(Number.isInteger(p.x), `x ${p.x}`).toBe(true);
      expect(Number.isInteger(p.y), `y ${p.y}`).toBe(true);
      expect(p.x % SUBCELLS_PER_TILE, `x ${p.x} odd`).toBe(0);
      expect(p.y % SUBCELLS_PER_TILE, `y ${p.y} odd`).toBe(0);
      const key = `${p.x},${p.y}`;
      expect(keys.has(key), `duplicate pellet at ${key} (the 9-per-tile bug)`).toBe(false);
      keys.add(key);
      const t = tileAt(grid, p.x / SUBCELLS_PER_TILE, p.y / SUBCELLS_PER_TILE);
      expect(t).toBe(p.power ? 'powerPellet' : 'pellet');
    }
    // every open corridor tile (and power tile) hosts exactly one pellet
    expect(keys.size).toBe(expectedPelletCount(grid));
  });

  it('pellets line up along the corridor: consecutive homes, no 2D spreading', () => {
    const grid = CORRIDOR();
    const engine = createEngine({ grid, ghostSpeed: 0.01 });
    // Row 1 corridor tiles x=2..5 → one pellet each at homes (4,2),(6,2),(8,2),(10,2).
    expect(
      engine.pellets.filter((p) => p.y === 2).map((p) => p.x).sort((a, b) => a - b),
    ).toEqual([4, 6, 8, 10]);
    expect(
      engine.pellets.filter((p) => p.y === 4).map((p) => p.x).sort((a, b) => a - b),
    ).toEqual([4, 6, 8, 10]);
    // spawn tiles host none; nothing off the tile homes
    for (const p of engine.pellets) {
      expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
      expect(p.x % SUBCELLS_PER_TILE).toBe(0);
      expect(p.y % SUBCELLS_PER_TILE).toBe(0);
      expect(tileAt(grid, p.x / SUBCELLS_PER_TILE, p.y / SUBCELLS_PER_TILE)).not.toBe('spawnPac');
    }
  });

  it('eat on center pass: landing on each tile home eats that tile\'s pellet once', () => {
    const engine = createEngine({ grid: CORRIDOR(), ghostSpeed: 0.01 });
    engine.setPacDirection('right');
    engine.step(); // (3, 2): mid-corridor — no pellet at odd (meeting-point) sub-cells
    expect(engine.snapshot.pelletsEaten).toBe(0);
    for (let i = 0; i < 7; i++) engine.step(); // homes (4,2) … (10,2), then wall-blocked
    const s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 10, y: 2 });
    expect(s.pelletsEaten).toBe(4); // one per corridor tile passed
    expect(s.score).toBe(40);
    engine.step(); // blocked by the wall — no eat, no halt-crash
    expect(engine.snapshot.pelletsEaten).toBe(4);
  });

  it('the 5 power pellets sit exactly on the map\'s own `o` cells', () => {
    const grid = CODEWARA_MAP.grid;
    const engine = createEngine({ grid });
    const powers = engine.pellets.filter((p) => p.power);
    expect(powers).toHaveLength(5);
    const mapPowerCells: string[] = [];
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (tileAt(grid, x, y) === 'powerPellet') mapPowerCells.push(`${x},${y}`);
      }
    }
    expect(
      powers.map((p) => `${p.x / SUBCELLS_PER_TILE},${p.y / SUBCELLS_PER_TILE}`).sort(),
    ).toEqual(mapPowerCells.sort());
    for (const p of powers) {
      expect(Number.isInteger(p.x)).toBe(true);
      expect(Number.isInteger(p.y)).toBe(true);
      expect(p.x % SUBCELLS_PER_TILE).toBe(0);
      expect(p.y % SUBCELLS_PER_TILE).toBe(0);
    }
  });

  it('generated mazes get the same one-per-tile treatment', () => {
    const grid = generateMaze(7);
    const engine = createEngine({ grid });
    expect(engine.snapshot.totalPellets).toBe(expectedPelletCount(grid));
  });
});