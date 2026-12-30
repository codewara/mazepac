/** Tile kinds a grid cell can hold. */
export type TileType =
  | 'wall'
  | 'pellet'
  | 'powerPellet'
  | 'empty'
  | 'tunnel'
  | 'spawnPac'
  | 'spawnGhost'
  /** Decorative interior (e.g. hollow-letter pockets): non-playable, never a validator error. */
  | 'decor';

/** Row-major grid. `tiles[y * width + x]`. */
export interface Grid {
  width: number;
  height: number;
  tiles: TileType[];
}

export interface Position {
  x: number;
  y: number;
}

export type Direction = 'up' | 'right' | 'down' | 'left';

/** Fixed tie-breaker order required by the pathfinder spec. */
export const DIR_ORDER: readonly Direction[] = ['up', 'right', 'down', 'left'];

export const DIRS: Record<Direction, Position> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

export const DIR_INDEX: Record<Direction, number> = {
  up: 0,
  right: 1,
  down: 2,
  left: 3,
};

export function tileAt(grid: Grid, x: number, y: number): TileType {
  return grid.tiles[y * grid.width + x] ?? 'wall';
}

export function isWalkable(grid: Grid, pos: Position): boolean {
  const t = tileAt(grid, pos.x, pos.y);
  return t !== 'wall' && t !== 'decor';
}

/** True when horizontal movement may wrap on this row (exit-edge cell is a tunnel tile). */
export function isTunnelRow(grid: Grid, y: number): boolean {
  return tileAt(grid, 0, y) === 'tunnel' || tileAt(grid, grid.width - 1, y) === 'tunnel';
}

/**
 * Advance one tile from `pos` in `dir`. STRICT tunnel-only wrap: horizontal
 * movement wraps around the grid edges only when the exit-edge cell is a
 * `tunnel` tile (verdict #1). Vertical movement never wraps. Returns null when
 * the target tile is a wall/decor (or off-grid vertically).
 */
export function wrapStep(grid: Grid, pos: Position, dir: Direction): Position | null {
  const d = DIRS[dir];
  let x = pos.x + d.x;
  const y = pos.y + d.y;
  if (y < 0 || y >= grid.height) return null;
  if (d.x !== 0) {
    if (x < 0) {
      if (tileAt(grid, 0, y) !== 'tunnel') return null;
      x = grid.width - 1;
    } else if (x >= grid.width) {
      if (tileAt(grid, grid.width - 1, y) !== 'tunnel') return null;
      x = 0;
    }
  }
  if (!isWalkable(grid, { x, y })) return null;
  return { x, y };
}

/**
 * Direction of a single half-cell/cell step from→to (wrap-aware). Null when
 * the delta is not exactly one 0.5-cell lattice step (or one cell).
 */
export function stepDirection(from: Position, to: Position, width: number): Direction | null {
  let dx = to.x - from.x;
  let dy = to.y - from.y;
  // Wrap-aware: take the shortest horizontal delta (lattice or cell units).
  if (dx > width / 2) dx -= width;
  else if (dx < -width / 2) dx += width;
  if (dy === 0) {
    if (dx === 0.5 || dx === 1) return 'right';
    if (dx === -0.5 || dx === -1) return 'left';
    return null;
  }
  if (dx === 0) {
    if (dy === 0.5 || dy === 1) return 'down';
    if (dy === -0.5 || dy === -1) return 'up';
  }
  return null;
}