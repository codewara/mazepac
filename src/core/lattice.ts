import { DIRS, isWalkable, tileAt, type Direction, type Grid, type Position } from './types';

/**
 * Half-cell lattice: entity positions on the 76×26 ASCII grid at 0.5-cell
 * granularity ("half-tick" movement). A position is the top-left anchor of
 * the entity's 2×2 half-cell sprite footprint = exactly one ASCII cell at
 * integer coordinates, straddling two cells at half-integer coordinates.
 * The grid itself stays 76×26 — sub-cell precision is a property of
 * positions, not of the grid.
 */
export interface LatticePos {
  x: number;
  y: number;
}

/** ASCII cell containing a lattice position's anchor (floor). */
export function cellOf(p: LatticePos): Position {
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

/** Lattice position at an ASCII cell's home (integer coordinates). */
export function homeOf(c: Position): LatticePos {
  return { x: c.x, y: c.y };
}

/** True when a lattice position sits at a cell home (both coords integer). */
export function isHome(p: LatticePos): boolean {
  return Number.isInteger(p.x) && Number.isInteger(p.y);
}

/**
 * ASCII cells overlapped by the 2×2 half-cell footprint anchored at (x, y).
 * Wrap-aware: out-of-bounds horizontal coordinates are only legal on tunnel
 * rows (strict, verdict #1). Null when the footprint is off-grid vertically
 * or crosses a non-tunnel edge.
 */
function footprintCells(grid: Grid, x: number, y: number): Position[] | null {
  const w = grid.width;
  const h = grid.height;
  const row = Math.floor(y);
  const xs = Number.isInteger(x) ? [x] : [Math.floor(x), Math.floor(x) + 1];
  const ys = Number.isInteger(y) ? [y] : [Math.floor(y), Math.floor(y) + 1];
  const out: Position[] = [];
  for (const cy of ys) {
    if (cy < 0 || cy >= h) return null; // vertical movement never wraps
    for (let cx of xs) {
      if (cx < 0 || cx >= w) {
        const edge = cx < 0 ? 0 : w - 1;
        if (tileAt(grid, edge, row) !== 'tunnel') return null;
        cx = (cx + w) % w;
      }
      out.push({ x: cx, y: cy });
    }
  }
  return out;
}

/** True when every cell under the footprint is walkable (walls/decor block). */
export function footprintOpen(grid: Grid, x: number, y: number): boolean {
  const cells = footprintCells(grid, x, y);
  return cells !== null && cells.every((c) => isWalkable(grid, c));
}

/** Do two 1-cell (2×2 half-cell) footprints share area? */
export function footprintsOverlap(a: LatticePos, b: LatticePos): boolean {
  return Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
}

/**
 * Advance half a cell from `pos` in `dir` (footprint-aware, tunnel-row wrap
 * included). Null when blocked by a wall/decor footprint, a non-tunnel edge,
 * or off-grid vertically.
 */
export function latticeStep(grid: Grid, pos: LatticePos, dir: Direction): LatticePos | null {
  const d = DIRS[dir];
  let x = pos.x + d.x * 0.5;
  const y = pos.y + d.y * 0.5;
  if (y < 0 || y >= grid.height) return null;
  if (d.x !== 0) {
    const row = Math.floor(pos.y);
    if (x < 0) {
      if (tileAt(grid, 0, row) !== 'tunnel') return null;
      x += grid.width;
    } else if (x >= grid.width) {
      if (tileAt(grid, grid.width - 1, row) !== 'tunnel') return null;
      x -= grid.width;
    }
  }
  if (!footprintOpen(grid, x, y)) return null;
  return { x, y };
}

/** A pellet on the half-cell lattice. `power` = one of the 4 corner power pellets. */
export interface LatticePellet {
  x: number;
  y: number;
  power: boolean;
}

/** Stable map key for a lattice position. */
export const pelletKey = (p: LatticePos): string => `${p.x},${p.y}`;

/**
 * Build the pellet lattice: power pellets at the full-cell positions of the
 * `powerPellet` tiles (not lattice-shifted), regular pellets on EVERY
 * half-cell lattice position whose footprint fits entirely inside `pellet`
 * cells — the logo's dense dot spacing, aligned with half-tick movement.
 * Positions straddling walls, decor pockets, dead ends / empty tiles,
 * spawns, tunnel markers or power cells get none (pocket & dead-end rules
 * unchanged).
 */
export function buildPellets(grid: Grid): LatticePellet[] {
  const out: LatticePellet[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (tileAt(grid, x, y) === 'powerPellet') out.push({ x, y, power: true });
    }
  }
  for (let hy = 0; hy < grid.height * 2; hy++) {
    for (let hx = 0; hx < grid.width * 2; hx++) {
      const x = hx / 2;
      const y = hy / 2;
      const cells = footprintCells(grid, x, y);
      if (cells !== null && cells.every((c) => tileAt(grid, c.x, c.y) === 'pellet')) {
        out.push({ x, y, power: false });
      }
    }
  }
  return out;
}