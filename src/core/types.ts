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
 * Direction of a single sub-cell/tile step from→to (wrap-aware). Positions
 * are in SUB-CELL units (2 sub-cells = 1 logical tile); `width` is the
 * logical grid width. Null when the delta is not exactly one 1-sub-cell
 * (= 0.5-tile) or one-tile (2-subcell) step.
 */
export function stepDirection(from: Position, to: Position, width: number): Direction | null {
  let dx = to.x - from.x;
  let dy = to.y - from.y;
  // Wrap-aware: take the shortest horizontal delta (the sub-grid is
  // 2·width sub-cells wide, so the wrap threshold is `width` sub-cells).
  if (dx > width) dx -= 2 * width;
  else if (dx < -width) dx += 2 * width;
  if (dy === 0) {
    if (dx === 1 || dx === 2) return 'right';
    if (dx === -1 || dx === -2) return 'left';
    return null;
  }
  if (dx === 0) {
    if (dy === 1 || dy === 2) return 'down';
    if (dy === -1 || dy === -2) return 'up';
  }
  return null;
}