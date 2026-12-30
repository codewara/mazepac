import { mulberry32, randInt, shuffle, type Rng } from '../core/rng';
import type { Grid, Position, TileType } from '../core/types';

export interface GeneratorOptions {
  /** Cell lattice bounds (tile grid is 2*cells+1 per axis). Defaults below. */
  minCols?: number;
  maxCols?: number;
  minRows?: number;
  maxRows?: number;
}

interface Cell {
  cx: number;
  cy: number;
  visited: boolean;
  /** Connections to neighbors: up/right/down/left. */
  links: boolean[];
}

const DIRS4 = [
  { dx: 0, dy: -1, link: 0, back: 2 },
  { dx: 1, dy: 0, link: 1, back: 3 },
  { dx: 0, dy: 1, link: 2, back: 0 },
  { dx: -1, dy: 0, link: 3, back: 1 },
];

/**
 * Seeded random maze generator: loop-friendly (braided — zero dead ends),
 * fully connected, with one guaranteed horizontal warp-tunnel row.
 * Deterministic from `seed` (mulberry32).
 */
export function generateMaze(seed: number, opts: GeneratorOptions = {}): Grid {
  const rng: Rng = mulberry32(seed);
  const minCols = opts.minCols ?? 9;
  const maxCols = opts.maxCols ?? 15;
  const minRows = opts.minRows ?? 7;
  const maxRows = opts.maxRows ?? 11;

  const cols = randInt(rng, minCols, maxCols);
  const rows = randInt(rng, minRows, maxRows);
  const width = 2 * cols + 1;
  const height = 2 * rows + 1;

  // 1. Recursive-backtracker maze on the cell lattice.
  const cells: Cell[] = [];
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      cells.push({ cx, cy, visited: false, links: [false, false, false, false] });
    }
  }
  const cellAt = (cx: number, cy: number): Cell | undefined =>
    cx < 0 || cy < 0 || cx >= cols || cy >= rows ? undefined : cells[cy * cols + cx];

  const stack: Cell[] = [cells[0]!];
  cells[0]!.visited = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1]!;
    const options = DIRS4.map((d, i) => ({ d, i })).filter(({ d }) => {
      const n = cellAt(cur.cx + d.dx, cur.cy + d.dy);
      return n !== undefined && !n.visited;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const order = shuffle(
      rng,
      options.map((o) => o.i),
    );
    let moved = false;
    for (const oi of order) {
      const { d } = options.find((o) => o.i === oi)!;
      const n = cellAt(cur.cx + d.dx, cur.cy + d.dy)!;
      cur.links[d.link] = true;
      n.links[d.back] = true;
      n.visited = true;
      stack.push(n);
      moved = true;
      break;
    }
    if (!moved) stack.pop();
  }

  // 2. Braid: remove every dead-end cell by opening a random unused wall.
  //    Result: loops everywhere, zero dead ends.
  const linkCount = (c: Cell) => c.links.filter(Boolean).length;
  for (let guard = 0; guard < 1000; guard++) {
    const deadEnds = cells.filter((c) => linkCount(c) === 1);
    if (deadEnds.length === 0) break;
    const target = deadEnds[randInt(rng, 0, deadEnds.length - 1)]!;
    const candidates = DIRS4.filter((d) => {
      if (target.links[d.link]) return false;
      const n = cellAt(target.cx + d.dx, target.cy + d.dy);
      return n !== undefined;
    });
    if (candidates.length === 0) continue;
    const d = candidates[randInt(rng, 0, candidates.length - 1)]!;
    const n = cellAt(target.cx + d.dx, target.cy + d.dy)!;
    target.links[d.link] = true;
    n.links[d.back] = true;
  }

  // 3. Convert lattice → tile grid.
  const tiles: TileType[] = new Array(width * height).fill('wall');
  const set = (x: number, y: number, t: TileType) => {
    tiles[y * width + x] = t;
  };
  for (const c of cells) {
    const tx = 2 * c.cx + 1;
    const ty = 2 * c.cy + 1;
    set(tx, ty, 'empty');
    for (const d of DIRS4) {
      if (!c.links[d.link]) continue;
      set(tx + d.dx, ty + d.dy, 'empty');
    }
  }

  // 4. Guarantee one horizontal warp-tunnel row: open the whole row, mark edges.
  const tunnelRow = randInt(rng, 1, height - 2);
  for (let x = 0; x < width; x++) set(x, tunnelRow, 'empty');
  set(0, tunnelRow, 'tunnel');
  set(width - 1, tunnelRow, 'tunnel');

  // 5. Spawns: Pac in the lower half, two ghosts in the upper half.
  const openTiles = (yMin: number, yMax: number): Position[] => {
    const out: Position[] = [];
    for (let y = yMin; y <= yMax; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (tiles[y * width + x] === 'empty') out.push({ x, y });
      }
    }
    return out;
  };
  const lower = openTiles(Math.floor(height * 0.6), height - 2);
  const upper = openTiles(1, Math.max(1, Math.floor(height * 0.4)));
  const pacSpawn = lower[randInt(rng, 0, lower.length - 1)]!;
  const ghost1 = upper[randInt(rng, 0, upper.length - 1)]!;
  let ghost2 = upper[randInt(rng, 0, upper.length - 1)]!;
  let guard = 0;
  while (ghost2.x === ghost1.x && ghost2.y === ghost1.y && guard++ < 100) {
    ghost2 = upper[randInt(rng, 0, upper.length - 1)]!;
  }
  set(pacSpawn.x, pacSpawn.y, 'spawnPac');
  set(ghost1.x, ghost1.y, 'spawnGhost');
  set(ghost2.x, ghost2.y, 'spawnGhost');

  // 6. Pellets everywhere open (not on the tunnel row), 4 corner power pellets.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (tiles[y * width + x] === 'empty' && y !== tunnelRow) set(x, y, 'pellet');
    }
  }
  const halfX = Math.floor(width / 2);
  const halfY = Math.floor(height / 2);
  const regions: Array<[number, number, number, number]> = [
    [1, halfX - 1, 1, halfY - 1],
    [halfX, width - 2, 1, halfY - 1],
    [1, halfX - 1, halfY, height - 2],
    [halfX, width - 2, halfY, height - 2],
  ];
  for (const [x0, x1, y0, y1] of regions) {
    const candidates: Position[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (tiles[y * width + x] === 'pellet') candidates.push({ x, y });
      }
    }
    if (candidates.length > 0) {
      const spot = candidates[randInt(rng, 0, candidates.length - 1)]!;
      set(spot.x, spot.y, 'powerPellet');
    }
  }

  return { width, height, tiles };
}