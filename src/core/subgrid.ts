import { DIRS, tileAt, type Direction, type Grid, type Position } from './types';

/**
 * Sub-cell grid: every ASCII cell is 2×2 sub-cells (the user's doubled-grid
 * model). Entities step 1 sub-cell per tick and their sprite occupies a 2×2
 * sub-cell block (= one ASCII cell footprint) anchored at `pos` (top-left).
 */
export interface SubPos {
  x: number;
  y: number;
}

export interface SubGrid {
  /** Sub-cell width/height (2× the ASCII grid). */
  width: number;
  height: number;
  /** Row-major; 1 = the underlying ASCII cell is open (spawn, pellet, empty, tunnel…). */
  open: Uint8Array;
}

export function buildSubGrid(grid: Grid): SubGrid {
  const width = grid.width * 2;
  const height = grid.height * 2;
  const open = new Uint8Array(width * height);
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = tileAt(grid, x, y);
      if (t === 'wall' || t === 'decor') continue;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          open[(y * 2 + dy) * width + (x * 2 + dx)] = 1;
        }
      }
    }
  }
  return { width, height, open };
}

/** Sub-cell → ASCII cell. */
export function cellOf(p: SubPos): Position {
  return { x: p.x >> 1, y: p.y >> 1 };
}

/** ASCII cell → the sub-cell its 2×2 footprint rests on at rest ("home"). */
export function homeOf(c: Position): SubPos {
  return { x: c.x * 2, y: c.y * 2 };
}

function subOpenWrapped(sub: SubGrid, grid: Grid, x: number, y: number): boolean {
  if (y < 0 || y >= sub.height) return false;
  if (x < 0 || x >= sub.width) {
    // Horizontal wrap is only legal on tunnel rows (strict, verdict #1).
    const edgeCell = x < 0 ? 0 : grid.width - 1;
    if (tileAt(grid, edgeCell, y >> 1) !== 'tunnel') return false;
    x = (x + sub.width) % sub.width;
  }
  return sub.open[y * sub.width + x] === 1;
}

/** True when the entity's 2×2 sub-cell footprint anchored at (x, y) fits in open space. */
export function footprintOpen(sub: SubGrid, grid: Grid, x: number, y: number): boolean {
  return (
    subOpenWrapped(sub, grid, x, y) &&
    subOpenWrapped(sub, grid, x + 1, y) &&
    subOpenWrapped(sub, grid, x, y + 1) &&
    subOpenWrapped(sub, grid, x + 1, y + 1)
  );
}

/** Do two 2×2 footprints share at least one sub-cell? */
export function footprintsOverlap(a: SubPos, b: SubPos): boolean {
  return Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
}

/**
 * Advance one sub-cell from `pos` in `dir` (tunnel-row wrap included).
 * Null when blocked by a wall/decor footprint or off-grid vertically.
 */
export function subStep(grid: Grid, sub: SubGrid, pos: SubPos, dir: Direction): SubPos | null {
  const d = DIRS[dir];
  let x = pos.x + d.x;
  const y = pos.y + d.y;
  if (y < 0 || y >= sub.height) return null;
  if (!footprintOpen(sub, grid, x, y)) return null;
  if (x < 0) x += sub.width;
  else if (x >= sub.width) x -= sub.width;
  return { x, y };
}

/** ASCII cells covered by a 2×2 footprint (deduped; wrap-aware on tunnel rows). */
export function cellsCovered(grid: Grid, sub: SubGrid, pos: SubPos): Position[] {
  const seen = new Set<number>();
  const out: Position[] = [];
  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 2; dx++) {
      let x = pos.x + dx;
      const y = pos.y + dy;
      if (y < 0 || y >= sub.height) continue;
      if (x < 0 || x >= sub.width) {
        const edgeCell = x < 0 ? 0 : grid.width - 1;
        if (tileAt(grid, edgeCell, y >> 1) !== 'tunnel') continue;
        x = (x + sub.width) % sub.width;
      }
      const c = cellOf({ x, y });
      const key = c.y * grid.width + c.x;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
  }
  return out;
}