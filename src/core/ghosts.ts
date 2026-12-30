import { findPath, type PathOptions } from './pathfind';
import { wrapStep, type Direction, type Grid, type Position } from './types';

export const DEFAULT_LOOKAHEAD = 5;
export const DEFAULT_PENALTY_COST = 8;

export interface FlankConfig {
  /** How many tiles ahead of Pac-Man to aim for. Spec range 4–6. Default 5. */
  lookahead?: number;
  /** Extra path cost on tiles claimed by Blinky #1's path. Default 8. */
  penaltyCost?: number;
}

const posKey = (p: Position) => `${p.x},${p.y}`;

/**
 * Blinky #1 (Direct Pursuer): pure shortest path to Pac-Man's current tile.
 * Wrap-aware, no penalties.
 */
export function pursuerPath(grid: Grid, ghostPos: Position, pacPos: Position): Position[] | null {
  return findPath(grid, ghostPos, pacPos);
}

/**
 * Target tile for Blinky #2: walk `lookahead` tiles ahead of Pac-Man's facing
 * direction, stopping at walls (wrap-aware). Returns the tile actually reached.
 */
export function lookaheadTarget(
  grid: Grid,
  pacPos: Position,
  pacDir: Direction,
  lookahead: number = DEFAULT_LOOKAHEAD,
): Position {
  let pos: Position = { ...pacPos };
  for (let i = 0; i < lookahead; i++) {
    const next = wrapStep(grid, pos, pacDir);
    if (!next) break;
    pos = next;
  }
  return pos;
}

/**
 * Blinky #2 (Predictive Flanker): weighted A* toward the lookahead tile,
 * with a configurable cost penalty on every tile claimed by Blinky #1's path.
 * The two ghosts naturally pinch instead of stacking.
 */
export function flankerPath(
  grid: Grid,
  ghostPos: Position,
  target: Position,
  pursuerTiles: ReadonlySet<string>,
  config: FlankConfig = {},
): Position[] | null {
  const penaltyCost = config.penaltyCost ?? DEFAULT_PENALTY_COST;
  const opts: PathOptions = {
    tilePenalty: (p) => (pursuerTiles.has(posKey(p)) ? penaltyCost : 0),
  };
  return findPath(grid, ghostPos, target, opts);
}

/** Set of "x,y" keys for a path (excluding nothing — endpoints included). */
export function pathTiles(path: readonly Position[]): Set<string> {
  return new Set(path.map(posKey));
}