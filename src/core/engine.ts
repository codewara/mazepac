import {
  DEFAULT_LOOKAHEAD,
  DEFAULT_PENALTY_COST,
  flankerPath,
  lookaheadTarget,
  pathTiles,
  pursuerPath,
} from './ghosts';
import { findPath } from './pathfind';
import {
  COLLISION_BOX,
  SUBCELLS_PER_TILE,
  boxesOverlap,
  buildPellets,
  cellOf,
  homeOf,
  isHome,
  latticeStep,
  pelletKey,
  type LatticePellet,
  type LatticePos,
} from './lattice';
import {
  DIRS,
  stepDirection,
  tileAt,
  wrapStep,
  type Direction,
  type Grid,
  type Position,
} from './types';

export type GhostKind = 'pursuer' | 'flanker';

/** Score values (classic-style, kept minimal). */
export const PELLET_SCORE = 10;
export const POWER_PELLET_SCORE = 50;
export const GHOST_SCORE = 200;
/** Power-pellet duration in engine ticks. */
export const POWER_TICKS = 60;
/**
 * Ghost speed as a fraction of Pac's speed (Pac = 0.5 cells per tick).
 * Verdict range 0.85–0.90 so ghosts are slightly slower than Pac.
 */
export const DEFAULT_GHOST_SPEED = 0.875;

export interface GhostState {
  id: string;
  kind: GhostKind;
  /** Lattice position (top-left of the 2×2 sub-cell = 1 logical-tile sprite footprint). */
  pos: LatticePos;
  dir: Direction;
  /** Current planned tile path (recomputed at every cell boundary). */
  path: Position[];
  /** Spawn home lattice position (used to respawn after being eaten). */
  spawn: LatticePos;
}

export interface EngineConfig {
  grid: Grid;
  /** Flanker lookahead tiles (4–6). Default 5. */
  lookahead?: number;
  /** Penalty cost on pursuer-claimed tiles for the flanker. Default 8. */
  penaltyCost?: number;
  /**
   * Ghost speed as a fraction of Pac's cells-per-tick (Pac = 0.5). Fractional
   * multipliers are allowed (verdict: 0.85–0.90). Clamped to (0, 1].
   * Default 0.875.
   */
  ghostSpeed?: number;
}

export interface EngineState {
  tick: number;
  pac: { pos: LatticePos; dir: Direction };
  ghosts: GhostState[];
  score: number;
  pelletsEaten: number;
  totalPellets: number;
  /** Ticks of power-pellet vulnerability remaining (0 = ghosts hunting). */
  powerTicksLeft: number;
  caught: boolean;
  /** True when every pellet is gone. */
  cleared: boolean;
}

function cloneState(s: EngineState): EngineState {
  return {
    tick: s.tick,
    pac: { pos: { ...s.pac.pos }, dir: s.pac.dir },
    ghosts: s.ghosts.map((g) => ({ ...g, pos: { ...g.pos }, spawn: { ...g.spawn }, path: g.path.map((p) => ({ ...p })) })),
    score: s.score,
    pelletsEaten: s.pelletsEaten,
    totalPellets: s.totalPellets,
    powerTicksLeft: s.powerTicksLeft,
    caught: s.caught,
    cleared: s.cleared,
  };
}

/**
 * Collision detection — all 3 cases from verdict #3, with the addendum-4
 * collision box (0.85·tile = 1.7 sub-cells = 40.8px, both sprites):
 *  - 'landed': collision boxes overlap after movement (covers (a) ghost moved
 *    onto Pac and (b) Pac moved onto ghost),
 *  - 'swapped': head-on tile swap in the same tick — Pac's previous position
 *    is the ghost's new position and vice versa (case (c); reachable via
 *    tunnel wrap where boxes never overlap).
 */
export function detectCollision(
  pacPrev: LatticePos,
  pacNow: LatticePos,
  ghostPrev: LatticePos,
  ghostNow: LatticePos,
): 'landed' | 'swapped' | null {
  if (boxesOverlap(pacNow, ghostNow, COLLISION_BOX * SUBCELLS_PER_TILE)) return 'landed';
  const same = (a: LatticePos, b: LatticePos) => a.x === b.x && a.y === b.y;
  if (same(pacPrev, ghostNow) && same(ghostPrev, pacNow)) return 'swapped';
  return null;
}

/**
 * Deterministic tick model on the 75×23 ASCII grid with sub-cell lattice
 * positions: entities step 1 sub-cell (0.5 logical tiles) per tick and every
 * sprite occupies a 2×2 sub-cell footprint (= one logical tile). No
 * rendering, no DOM, no RNG: identical configs + identical
 * `setPacDirection` call sequence → identical state sequence.
 *
 * Per tick:
 *  0. A buffered mid-cell turn applies only here, at a tile home (even
 *     sub-cell coordinates — a logical-grid transition; addendum 4: sprites
 *     never turn within one grid cell).
 *  1. Pac moves one sub-cell in its current direction (footprint-aware,
 *     strict tunnel-only wrap) and eats the pellet on the lattice position
 *     he lands on.
 *  2. Each ghost accumulates `ghostSpeed` half-steps and walks its planned
 *     path (recomputed at cell boundaries). Vulnerable ghosts flee Pac.
 *  3. Collisions — all 3 cases: (a) ghost onto Pac, (b) Pac onto ghost,
 *     (c) head-on swap in the same tick. Vulnerable ghosts are eaten instead.
 */
export class Engine {
  private grid: Grid;
  private lookahead: number;
  private penaltyCost: number;
  private ghostSpeed: number;
  private state: EngineState;
  private desiredDir: Direction;
  /**
   * Buffered turn (addendum 4): direction changes never happen WITHIN one
   * grid cell — an input given mid-cell is held here and applied at the next
   * home position (a full-grid transition) if legal there, dropped if not.
   */
  private pendingDir: Direction | null;
  /** Remaining pellets (keyed by lattice position; regular pellets sit at tile homes). */
  private pelletMap: Map<string, LatticePellet>;
  /** Per-ghost lattice waypoint queues (internal; not part of the snapshot). */
  private queues: LatticePos[][];
  private ghostAcc: number[];
  /** Per-ghost position before this tick's movement (collision case (c)). */
  private ghostPrev: LatticePos[];

  constructor(config: EngineConfig) {
    this.grid = {
      width: config.grid.width,
      height: config.grid.height,
      tiles: [...config.grid.tiles],
    };
    this.lookahead = config.lookahead ?? DEFAULT_LOOKAHEAD;
    this.penaltyCost = config.penaltyCost ?? DEFAULT_PENALTY_COST;
    this.ghostSpeed = Math.min(1, Math.max(0.01, config.ghostSpeed ?? DEFAULT_GHOST_SPEED));

    const spawns = findSpawns(this.grid);
    if (!spawns.pac) throw new Error('Engine: grid has no spawnPac tile');
    const ghostSpawns = spawns.ghosts;
    if (ghostSpawns.length === 0) throw new Error('Engine: grid has no spawnGhost tile');

    this.pelletMap = new Map(buildPellets(this.grid).map((p) => [pelletKey(p), p]));

    this.state = {
      tick: 0,
      pac: { pos: homeOf(spawns.pac), dir: 'left' },
      ghosts: [
        {
          id: 'blinky-1',
          kind: 'pursuer',
          pos: homeOf(ghostSpawns[0]!),
          dir: 'down',
          path: [],
          spawn: homeOf(ghostSpawns[0]!),
        },
        {
          id: 'blinky-2',
          kind: 'flanker',
          pos: homeOf(ghostSpawns[1] ?? ghostSpawns[0]!),
          dir: 'down',
          path: [],
          spawn: homeOf(ghostSpawns[1] ?? ghostSpawns[0]!),
        },
      ],
      score: 0,
      pelletsEaten: 0,
      totalPellets: this.pelletMap.size,
      powerTicksLeft: 0,
      caught: false,
      cleared: false,
    };
    this.desiredDir = 'left';
    this.pendingDir = null;
    this.queues = [[], []];
    this.ghostAcc = [0, 0];
    this.ghostPrev = this.state.ghosts.map((g) => ({ ...g.pos }));
  }

  get snapshot(): EngineState {
    return cloneState(this.state);
  }

  /** Live tile copy (walls/decor for renderers; pellets live on the lattice). */
  get tiles(): import('./types').TileType[] {
    return [...this.grid.tiles];
  }

  /** Remaining pellets on the half-cell lattice — for renderers. */
  get pellets(): LatticePellet[] {
    return [...this.pelletMap.values()];
  }

  /**
   * Player steering. Invalid actions are IGNORED (user: an impossible turn
   * must not stop Pac): a direction toward an impassable position (wall,
   * decor, or edge without wrap) is dropped and the current trajectory
   * continues — no halt, no queue of dead inputs blocking valid ones.
   * Direction changes are gated to grid transitions (addendum 4): at a home
   * position the input applies immediately if legal; mid-cell it is buffered
   * (at most one) and applied at the next home position — sprites never turn
   * within one grid cell. Ghosts are unaffected (their AI is unchanged).
   */
  setPacDirection(dir: Direction): void {
    if (isHome(this.state.pac.pos)) {
      if (latticeStep(this.grid, this.state.pac.pos, dir) !== null) {
        this.desiredDir = dir;
      }
      this.pendingDir = null; // latest input wins; an invalid one queues nothing
      return;
    }
    this.pendingDir = dir;
  }

  step(): void {
    const s = this.state;
    if (s.caught || s.cleared) return;

    // 0. A buffered turn applies only at a grid transition (home position):
    // legal there → becomes the current direction; illegal → dropped.
    if (this.pendingDir !== null && isHome(s.pac.pos)) {
      if (latticeStep(this.grid, s.pac.pos, this.pendingDir) !== null) {
        this.desiredDir = this.pendingDir;
      }
      this.pendingDir = null;
    }

    // 1. Pac movement (half a cell) + lattice eating (landing on a pellet).
    const pacPrev = { ...s.pac.pos };
    const next = latticeStep(this.grid, s.pac.pos, this.desiredDir);
    if (next) {
      s.pac.pos = next;
      s.pac.dir = this.desiredDir;
      const key = pelletKey(next);
      const pellet = this.pelletMap.get(key);
      if (pellet) {
        this.pelletMap.delete(key);
        s.pelletsEaten++;
        if (pellet.power) {
          s.score += POWER_PELLET_SCORE;
          s.powerTicksLeft = POWER_TICKS;
        } else {
          s.score += PELLET_SCORE;
        }
      }
    }

    // 2. Ghosts.
    const pacCell = cellOf(s.pac.pos);
    const vulnerable = s.powerTicksLeft > 0;
    const pursuer = s.ghosts[0]!;
    const flanker = s.ghosts[1]!;

    const pPath = vulnerable
      ? []
      : (pursuerPath(this.grid, cellOf(pursuer.pos), pacCell) ?? []);
    pursuer.path = pPath;
    this.moveGhost(0, pursuer, pPath);

    const target = lookaheadTarget(this.grid, pacCell, s.pac.dir, this.lookahead);
    const fPath = vulnerable
      ? []
      : (flankerPath(this.grid, cellOf(flanker.pos), target, pathTiles(pPath), {
          penaltyCost: this.penaltyCost,
        }) ?? []);
    flanker.path = fPath;
    this.moveGhost(1, flanker, fPath);

    // 3. Collisions — all 3 cases + vulnerable-eats-ghost.
    for (let i = 0; i < s.ghosts.length; i++) {
      const g = s.ghosts[i]!;
      const kind = detectCollision(pacPrev, s.pac.pos, this.ghostPrev[i]!, g.pos);
      if (!kind) continue;
      if (vulnerable) {
        s.score += GHOST_SCORE;
        g.pos = { ...g.spawn };
        g.path = [];
        this.queues[i] = [];
        this.ghostAcc[i] = 0;
      } else {
        s.caught = true;
      }
    }

    if (s.powerTicksLeft > 0) s.powerTicksLeft--;
    s.cleared = s.pelletsEaten >= s.totalPellets;
    s.tick++;
  }

  private moveGhost(index: number, ghost: GhostState, tilePath: Position[]): void {
    this.ghostPrev[index] = { ...ghost.pos };
    const s = this.state;

    // Plan at cell boundaries: expand the tile path into lattice waypoints.
    if (isHome(ghost.pos) && this.queues[index]!.length === 0) {
      if (s.powerTicksLeft > 0) {
        // Vulnerable: flee to the tile farthest from Pac (deterministic tie-break).
        const flee = fleeTile(this.grid, cellOf(s.pac.pos));
        const path = flee ? (findPath(this.grid, cellOf(ghost.pos), flee) ?? []) : [];
        ghost.path = path;
        this.queues[index] = expandPath(this.grid, cellOf(ghost.pos), path);
      } else if (tilePath.length > 0) {
        ghost.path = tilePath;
        this.queues[index] = expandPath(this.grid, cellOf(ghost.pos), tilePath);
      }
    }

    this.ghostAcc[index]! += this.ghostSpeed;
    while (this.ghostAcc[index]! >= 1) {
      const queue = this.queues[index]!;
      const next = queue.shift();
      if (!next) break; // path exhausted: wait for the next boundary
      // ghost.pos/next are SUB-CELL positions; stepDirection's contract takes
      // the LOGICAL grid width here (wrap threshold = width sub-cells, period
      // = 2·width sub-cells). Verified: width·SUBCELLS_PER_TILE would push the
      // threshold past the sub-grid and return null on tunnel wraps (149↔0).
      const dir = stepDirection(ghost.pos, next, this.grid.width);
      if (!dir) {
        this.queues[index] = [];
        break;
      }
      const stepped = latticeStep(this.grid, ghost.pos, dir);
      this.ghostAcc[index]! -= 1;
      if (!stepped) break; // footprint blocked (should not happen on planned paths)
      ghost.pos = stepped;
      ghost.dir = dir;
    }
  }
}

/**
 * Expand a tile path into the lattice waypoints to walk after the current
 * home position: home(c0) → mid → home(c1) → mid → … (first home excluded —
 * the ghost is standing on it). `mid` sits 1 sub-cell (= half a tile) from
 * the home. Wrap-aware via step directions.
 */
function expandPath(grid: Grid, from: Position, path: Position[]): LatticePos[] {
  const out: LatticePos[] = [];
  let cursor = from;
  for (let i = 1; i < path.length; i++) {
    const to = path[i]!;
    // Step directions are computed on SUB-CELL homes (stepDirection's
    // contract: sub-cell positions + logical width). Tile-space deltas cannot
    // see the wrap — e.g. 74 → 0 is dx = −74, below the −75 threshold — so a
    // tunnel-crossing path used to break here and ghosts stalled at the mouth.
    const dir = stepDirection(homeOf(cursor), homeOf(to), grid.width);
    if (!dir) break;
    const home = homeOf(cursor);
    out.push({ x: home.x + DIRS[dir].x, y: home.y + DIRS[dir].y }); // mid-step (1 sub-cell)
    out.push(homeOf(to));
    cursor = to;
  }
  return out;
}

/**
 * Tile farthest from `from` (BFS, wrap-aware). Deterministic tie-break:
 * scan order (y asc, then x asc). Null when nothing is reachable.
 */
function fleeTile(grid: Grid, from: Position): Position | null {
  const dist = new Map<number, number>();
  const queue: Position[] = [from];
  dist.set(from.y * grid.width + from.x, 0);
  let best: Position | null = null;
  let bestDist = -1;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = dist.get(cur.y * grid.width + cur.x)!;
    if (d > bestDist) {
      bestDist = d;
      best = cur;
    }
    for (const dir of ['up', 'right', 'down', 'left'] as const) {
      const n = wrapStep(grid, cur, dir);
      if (!n) continue;
      const key = n.y * grid.width + n.x;
      if (dist.has(key)) continue;
      dist.set(key, d + 1);
      queue.push(n);
    }
  }
  return best;
}

function findSpawns(grid: Grid): { pac: Position | null; ghosts: Position[] } {
  let pac: Position | null = null;
  const ghosts: Position[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = tileAt(grid, x, y);
      if (t === 'spawnPac' && !pac) pac = { x, y };
      else if (t === 'spawnGhost') ghosts.push({ x, y });
    }
  }
  return { pac, ghosts };
}

export function createEngine(config: EngineConfig): Engine {
  return new Engine(config);
}