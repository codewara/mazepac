import { DIRS, isWalkable, tileAt, type Direction, type Grid, type Position } from './types';

/**
 * Sub-cell lattice: entity positions on the 75×23 ASCII grid in SUB-CELL
 * units — each logical tile renders as a 2×2 SUB-GRID (4 sub-cells), so the
 * render grid is 150×46 sub-cells ("half-tick" movement = 1 sub-cell step =
 * 0.5 logical tile). A position is the top-left anchor of the entity's 2×2
 * sub-cell sprite footprint = exactly one logical tile at even coordinates,
 * straddling four tiles at odd coordinates. The logical grid itself stays
 * 75×23 — sub-cell resolution is a property of positions and rendering.
 */
export interface LatticePos {
  x: number;
  y: number;
}

/** Sub-cells per logical tile (each tile is a 2×2 sub-grid). */
export const SUBCELLS_PER_TILE = 2;

/** Logical cell containing a lattice position's anchor (sub-cell → tile). */
export function cellOf(p: LatticePos): Position {
  return {
    x: Math.floor(p.x / SUBCELLS_PER_TILE),
    y: Math.floor(p.y / SUBCELLS_PER_TILE),
  };
}

/** Lattice position at an ASCII cell's home (tile top-left, even sub-cells). */
export function homeOf(c: Position): LatticePos {
  return { x: c.x * SUBCELLS_PER_TILE, y: c.y * SUBCELLS_PER_TILE };
}

/** True when a lattice position sits at a tile home (both coords even). */
export function isHome(p: LatticePos): boolean {
  return (
    Number.isInteger(p.x) &&
    Number.isInteger(p.y) &&
    p.x % SUBCELLS_PER_TILE === 0 &&
    p.y % SUBCELLS_PER_TILE === 0
  );
}

/**
 * Logical cells overlapped by the 2×2 sub-cell footprint anchored at (x, y).
 * Wrap-aware: out-of-bounds horizontal coordinates are only legal on tunnel
 * rows (strict, verdict #1). Null when the footprint is off-grid vertically
 * or crosses a non-tunnel edge.
 */
function footprintCells(grid: Grid, x: number, y: number): Position[] | null {
  const w = grid.width;
  const h = grid.height;
  const row = Math.floor(y / SUBCELLS_PER_TILE);
  const xs =
    x % SUBCELLS_PER_TILE === 0
      ? [x / SUBCELLS_PER_TILE]
      : [Math.floor(x / SUBCELLS_PER_TILE), Math.floor(x / SUBCELLS_PER_TILE) + 1];
  const ys =
    y % SUBCELLS_PER_TILE === 0
      ? [y / SUBCELLS_PER_TILE]
      : [Math.floor(y / SUBCELLS_PER_TILE), Math.floor(y / SUBCELLS_PER_TILE) + 1];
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

/**
 * Collision-box side as a fraction of a TILE (addendum 4): 34×34 design px on
 * a 40×40 cell → 0.85·S, for BOTH sprites (= 40.8px on the 48px render tile,
 * i.e. 1.7 sub-cells). Positions are in sub-cell units, so collision callers
 * pass `COLLISION_BOX * SUBCELLS_PER_TILE`. Visual sprite sizes are the ui
 * layer's business (SPRITE_RATIOS); passability stays full-grid
 * (footprintOpen) — the box only sizes collision detection.
 */
export const COLLISION_BOX = 0.85;

/** Do two sprite boxes of side `box` (cell units, top-left anchors) overlap? */
export function boxesOverlap(a: LatticePos, b: LatticePos, box: number): boolean {
  return Math.abs(a.x - b.x) < box && Math.abs(a.y - b.y) < box;
}

/**
 * Advance ONE SUB-CELL from `pos` in `dir` (= half a logical tile;
 * footprint-aware, tunnel-row wrap included). Null when blocked by a
 * wall/decor footprint, a non-tunnel edge, or off-grid vertically.
 */
export function latticeStep(grid: Grid, pos: LatticePos, dir: Direction): LatticePos | null {
  const d = DIRS[dir];
  let x = pos.x + d.x;
  const y = pos.y + d.y;
  if (y < 0 || y >= grid.height * SUBCELLS_PER_TILE) return null;
  if (d.x !== 0) {
    const row = Math.floor(pos.y / SUBCELLS_PER_TILE);
    if (x < 0) {
      if (tileAt(grid, 0, row) !== 'tunnel') return null;
      x += grid.width * SUBCELLS_PER_TILE;
    } else if (x >= grid.width * SUBCELLS_PER_TILE) {
      if (tileAt(grid, grid.width - 1, row) !== 'tunnel') return null;
      x -= grid.width * SUBCELLS_PER_TILE;
    }
  }
  if (!footprintOpen(grid, x, y)) return null;
  return { x, y };
}

/** A pellet at a tile home position. `power` = one of the 4 corner power pellets. */
export interface LatticePellet {
  x: number;
  y: number;
  power: boolean;
}

/** Stable map key for a lattice position. */
export const pelletKey = (p: LatticePos): string => `${p.x},${p.y}`;

/**
 * Build the pellet set (addendum 3): exactly ONE pellet per open corridor
 * tile, at the tile's home — the tile top-left in sub-cell units (even/even;
 * an even anchor = the 2×2 sub-cell footprint exactly covers one logical
 * tile). The renderer draws each pellet at the OLD TILE CENTER = the 4
 * sub-cells' meeting point (sub-grid intersection = corridor centerline, at
 * 2× scale). Pellets therefore form a LINE along each corridor (one across
 * the corridor width), never a 2D lattice. Power pellets stay at the map's
 * own `powerPellet` cells. Pockets (decor), dead ends / empty tiles, spawns,
 * tunnel markers, walls and power cells host none (exclusion rules
 * unchanged).
 */
export function buildPellets(grid: Grid): LatticePellet[] {
  const out: LatticePellet[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = tileAt(grid, x, y);
      if (t === 'powerPellet') out.push({ x: x * SUBCELLS_PER_TILE, y: y * SUBCELLS_PER_TILE, power: true });
      else if (t === 'pellet') out.push({ x: x * SUBCELLS_PER_TILE, y: y * SUBCELLS_PER_TILE, power: false });
    }
  }
  return out;
}