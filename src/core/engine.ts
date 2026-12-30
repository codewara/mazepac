import { DEFAULT_LOOKAHEAD, DEFAULT_PENALTY_COST, flankerPath, lookaheadTarget, pathTiles, pursuerPath } from './ghosts';
import { stepDirection, tileAt, wrapStep, type Direction, type Grid, type Position } from './types';

export type GhostKind = 'pursuer' | 'flanker';

export interface GhostState {
  id: string;
  kind: GhostKind;
  pos: Position;
  dir: Direction;
  /** Current planned path (recomputed every tick). */
  path: Position[];
}

export interface EngineConfig {
  grid: Grid;
  /** Flanker lookahead tiles (4–6). Default 5. */
  lookahead?: number;
  /** Penalty cost on pursuer-claimed tiles for the flanker. Default 8. */
  penaltyCost?: number;
  /** Ghost movement in tiles per tick. Default 1. */
  ghostSpeed?: number;
}

export interface EngineState {
  tick: number;
  pac: { pos: Position; dir: Direction };
  ghosts: GhostState[];
  pelletsEaten: number;
  totalPellets: number;
  caught: boolean;
  /** True when every pellet is gone. */
  cleared: boolean;
}

function cloneState(s: EngineState): EngineState {
  return {
    tick: s.tick,
    pac: { pos: { ...s.pac.pos }, dir: s.pac.dir },
    ghosts: s.ghosts.map((g) => ({ ...g, pos: { ...g.pos }, path: g.path.map((p) => ({ ...p })) })),
    pelletsEaten: s.pelletsEaten,
    totalPellets: s.totalPellets,
    caught: s.caught,
    cleared: s.cleared,
  };
}

/**
 * Deterministic tick model. No rendering, no DOM, no RNG: identical configs +
 * identical `setPacDirection` call sequence → identical state sequence.
 *
 * Per tick:
 *  1. Pac moves one tile in its current direction (blocked by walls).
 *  2. Each ghost recomputes its path (pursuer → Pac; flanker → lookahead tile
 *     with penalties on pursuer tiles) and moves up to `ghostSpeed` tiles.
 *  3. A ghost landing on Pac's tile ends the run (`caught`).
 */
export class Engine {
  private grid: Grid;
  private lookahead: number;
  private penaltyCost: number;
  private ghostSpeed: number;
  private state: EngineState;
  private desiredDir: Direction;

  constructor(config: EngineConfig) {
    this.grid = {
      width: config.grid.width,
      height: config.grid.height,
      tiles: [...config.grid.tiles],
    };
    this.lookahead = config.lookahead ?? DEFAULT_LOOKAHEAD;
    this.penaltyCost = config.penaltyCost ?? DEFAULT_PENALTY_COST;
    this.ghostSpeed = Math.max(1, Math.floor(config.ghostSpeed ?? 1));

    const spawns = findSpawns(config.grid);
    if (!spawns.pac) throw new Error('Engine: grid has no spawnPac tile');
    const ghostSpawns = spawns.ghosts;
    if (ghostSpawns.length === 0) throw new Error('Engine: grid has no spawnGhost tile');

    let totalPellets = 0;
    for (const t of config.grid.tiles) {
      if (t === 'pellet' || t === 'powerPellet') totalPellets++;
    }

    this.state = {
      tick: 0,
      pac: { pos: { ...spawns.pac }, dir: 'left' },
      ghosts: [
        { id: 'blinky-1', kind: 'pursuer', pos: { ...ghostSpawns[0]! }, dir: 'down', path: [] },
        {
          id: 'blinky-2',
          kind: 'flanker',
          pos: { ...(ghostSpawns[1] ?? ghostSpawns[0]!) },
          dir: 'down',
          path: [],
        },
      ],
      pelletsEaten: 0,
      totalPellets,
      caught: false,
      cleared: false,
    };
    this.desiredDir = 'left';
  }

  get snapshot(): EngineState {
    return cloneState(this.state);
  }

  setPacDirection(dir: Direction): void {
    this.desiredDir = dir;
  }

  step(): void {
    const s = this.state;
    if (s.caught || s.cleared) return;

    // 1. Pac movement + eating.
    const next = wrapStep(this.grid, s.pac.pos, this.desiredDir);
    if (next) {
      s.pac.pos = next;
      s.pac.dir = this.desiredDir;
      const tile = tileAt(this.grid, next.x, next.y);
      if (tile === 'pellet' || tile === 'powerPellet') {
        this.grid.tiles[next.y * this.grid.width + next.x] = 'empty';
        s.pelletsEaten++;
      }
    }

    // 2. Ghosts.
    const pursuer = s.ghosts[0]!;
    const flanker = s.ghosts[1]!;

    const pPath = pursuerPath(this.grid, pursuer.pos, s.pac.pos) ?? [];
    pursuer.path = pPath;
    this.moveGhost(pursuer, pPath);

    const target = lookaheadTarget(this.grid, s.pac.pos, s.pac.dir, this.lookahead);
    const fPath =
      flankerPath(this.grid, flanker.pos, target, pathTiles(pPath), {
        penaltyCost: this.penaltyCost,
      }) ?? [];
    flanker.path = fPath;
    this.moveGhost(flanker, fPath);

    // 3. Catch check.
    s.caught = s.ghosts.some((g) => g.pos.x === s.pac.pos.x && g.pos.y === s.pac.pos.y);
    s.cleared = s.pelletsEaten >= s.totalPellets;
    s.tick++;
  }

  private moveGhost(ghost: GhostState, path: Position[]): void {
    for (let i = 1; i <= this.ghostSpeed; i++) {
      const next = path[i];
      if (!next) break;
      const dir = stepDirection(ghost.pos, next, this.grid.width);
      if (!dir) break;
      ghost.pos = { ...next };
      ghost.dir = dir;
    }
  }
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