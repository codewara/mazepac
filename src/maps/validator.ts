import { isWalkable, tileAt, type Grid, type Position } from '../core/types';

export interface ValidationReport {
  /** True when there are no errors (unreachable tiles). Dead ends are warnings. */
  ok: boolean;
  /** Open tiles not reachable from the Pac spawn (or the first open tile). */
  unreachable: Position[];
  /** Open tiles with ≤1 open neighbor (wrap-aware) — corridors that dead-end. */
  deadEnds: Position[];
  warnings: string[];
}

function openNeighborCount(grid: Grid, x: number, y: number): number {
  let n = 0;
  const w = grid.width;
  const left = (x - 1 + w) % w;
  const right = (x + 1) % w;
  if (isWalkable(grid, { x: left, y })) n++;
  if (isWalkable(grid, { x: right, y })) n++;
  if (y > 0 && isWalkable(grid, { x, y: y - 1 })) n++;
  if (y < grid.height - 1 && isWalkable(grid, { x, y: y + 1 })) n++;
  return n;
}

/**
 * Full validation:
 *  - reachability flood-fill from spawnPac (fallback: first open tile),
 *  - dead-end detection (wrap-aware neighbor counting),
 *  - sanity warnings (missing spawns, zero pellets).
 */
export function validateGrid(grid: Grid): ValidationReport {
  const warnings: string[] = [];
  let pacSpawn: Position | null = null;
  let ghostSpawns = 0;
  let pellets = 0;
  let openCount = 0;

  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = tileAt(grid, x, y);
      if (t === 'wall') continue;
      openCount++;
      if (t === 'pellet' || t === 'powerPellet') pellets++;
      if (t === 'spawnPac' && !pacSpawn) pacSpawn = { x, y };
      if (t === 'spawnGhost') ghostSpawns++;
    }
  }

  if (!pacSpawn) warnings.push('no spawnPac tile');
  if (ghostSpawns === 0) warnings.push('no spawnGhost tile');
  if (pellets === 0) warnings.push('no pellets');

  // Reachability flood-fill (4-neighbors, horizontal wrap).
  const reachable = new Set<number>();
  const root = pacSpawn ?? firstOpen(grid);
  if (root) {
    const queue: Position[] = [root];
    reachable.add(root.y * grid.width + root.x);
    while (queue.length > 0) {
      const cur = queue.pop()!;
      const neighbors: Position[] = [
        { x: (cur.x - 1 + grid.width) % grid.width, y: cur.y },
        { x: (cur.x + 1) % grid.width, y: cur.y },
        { x: cur.x, y: cur.y - 1 },
        { x: cur.x, y: cur.y + 1 },
      ];
      for (const n of neighbors) {
        if (n.y < 0 || n.y >= grid.height) continue;
        if (!isWalkable(grid, n)) continue;
        const key = n.y * grid.width + n.x;
        if (reachable.has(key)) continue;
        reachable.add(key);
        queue.push(n);
      }
    }
  }

  const unreachable: Position[] = [];
  const deadEnds: Position[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (!isWalkable(grid, { x, y })) continue;
      const key = y * grid.width + x;
      if (!reachable.has(key)) unreachable.push({ x, y });
      else if (openNeighborCount(grid, x, y) <= 1) deadEnds.push({ x, y });
    }
  }

  return {
    ok: unreachable.length === 0,
    unreachable,
    deadEnds,
    warnings,
  };
}

function firstOpen(grid: Grid): Position | null {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (isWalkable(grid, { x, y })) return { x, y };
    }
  }
  return null;
}