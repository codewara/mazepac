/** Tile kinds a grid cell can hold. */
export type TileType =
  | 'wall'
  | 'pellet'
  | 'powerPellet'
  | 'empty'
  | 'tunnel'
  | 'spawnPac'
  | 'spawnGhost';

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
  return tileAt(grid, pos.x, pos.y) !== 'wall';
}

/**
 * Advance one tile from `pos` in `dir`. Horizontal movement wraps around the
 * grid edges (warp tunnels); vertical movement never wraps. Returns null when
 * the target tile is a wall (or off-grid vertically).
 */
export function wrapStep(grid: Grid, pos: Position, dir: Direction): Position | null {
  const d = DIRS[dir];
  let x = pos.x + d.x;
  let y = pos.y + d.y;
  if (d.x !== 0) {
    if (x < 0) x = grid.width - 1;
    else if (x >= grid.width) x = 0;
  }
  if (y < 0 || y >= grid.height) return null;
  if (!isWalkable(grid, { x, y })) return null;
  return { x, y };
}

/** Direction of a single-step move from→to (wrap-aware). Null if not adjacent. */
export function stepDirection(from: Position, to: Position, width: number): Direction | null {
  let dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dy === 0) {
    if (dx === 1) return 'right';
    if (dx === -1) return 'left';
    // wrap: one tile apart across the edge
    if (dx === 1 - width) return 'left';
    if (dx === width - 1) return 'right';
    return null;
  }
  if (dx === 0) {
    if (dy === 1) return 'down';
    if (dy === -1) return 'up';
  }
  return null;
}