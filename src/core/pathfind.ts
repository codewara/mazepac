import {
  DIR_INDEX,
  DIR_ORDER,
  wrapStep,
  type Direction,
  type Grid,
  type Position,
} from './types';

export interface PathOptions {
  /** Extra cost added when ENTERING a tile (e.g. tiles claimed by another ghost). Default 0. */
  tilePenalty?: (pos: Position) => number;
}

interface HeapNode {
  pos: Position;
  g: number;
  f: number;
  dirIdx: number;
  seq: number;
}

/**
 * Deterministic Weighted A* over the grid.
 *
 * - Horizontal wrap-around is part of the movement model (see `wrapStep`).
 * - Every step costs 1 plus `tilePenalty(next)`.
 * - Heuristic: wrap-aware Manhattan distance (admissible and consistent).
 * - Tie-breaker: equal f → prefer the fixed direction order up, right, down,
 *   left; then insertion order. The heap comparator is total, so identical
 *   inputs always yield the identical path.
 *
 * Returns the path from→to inclusive, or null if unreachable.
 */
export function findPath(
  grid: Grid,
  from: Position,
  to: Position,
  opts: PathOptions = {},
): Position[] | null {
  if (from.x === to.x && from.y === to.y) return [{ ...from }];
  const w = grid.width;
  const penalty = opts.tilePenalty;

  const k = (p: Position) => p.y * w + p.x;
  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, { prev: Position; dir: Direction }>();
  const heap: HeapNode[] = [];
  let seq = 0;

  const h = (p: Position): number => {
    const dx = Math.abs(p.x - to.x);
    const wdx = Math.min(dx, w - dx);
    return wdx + Math.abs(p.y - to.y);
  };

  // Total order: f asc, then tie-break direction order, then insertion seq.
  const less = (a: HeapNode, b: HeapNode): boolean => {
    if (a.f !== b.f) return a.f < b.f;
    if (a.dirIdx !== b.dirIdx) return a.dirIdx < b.dirIdx;
    return a.seq < b.seq;
  };

  const push = (node: HeapNode): void => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (less(heap[i] as HeapNode, heap[parent] as HeapNode)) {
        const tmp = heap[i] as HeapNode;
        heap[i] = heap[parent] as HeapNode;
        heap[parent] = tmp;
        i = parent;
      } else break;
    }
  };

  const pop = (): HeapNode => {
    const top = heap[0] as HeapNode;
    const last = heap.pop() as HeapNode;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        let smallest = i;
        if (l < heap.length && less(heap[l] as HeapNode, heap[smallest] as HeapNode)) smallest = l;
        if (r < heap.length && less(heap[r] as HeapNode, heap[smallest] as HeapNode)) smallest = r;
        if (smallest === i) break;
        const tmp = heap[i] as HeapNode;
        heap[i] = heap[smallest] as HeapNode;
        heap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  };

  const startKey = k(from);
  gScore.set(startKey, 0);
  push({ pos: { ...from }, g: 0, f: h(from), dirIdx: DIR_ORDER.length, seq: seq++ });

  const closed = new Set<number>();

  while (heap.length > 0) {
    const current = pop();
    const curKey = k(current.pos);
    if (closed.has(curKey)) continue;
    closed.add(curKey);

    if (current.pos.x === to.x && current.pos.y === to.y) {
      const path: Position[] = [{ ...to }];
      let cursor: Position = to;
      for (;;) {
        const back = cameFrom.get(k(cursor));
        if (!back) break;
        path.unshift({ ...back.prev });
        cursor = back.prev;
        if (back.prev.x === from.x && back.prev.y === from.y) break;
      }
      return path;
    }

    for (const dir of DIR_ORDER) {
      const next = wrapStep(grid, current.pos, dir);
      if (!next) continue;
      const nextKey = k(next);
      if (closed.has(nextKey)) continue;
      const enterCost = 1 + (penalty ? penalty(next) : 0);
      const g = current.g + enterCost;
      const prevG = gScore.get(nextKey);
      if (prevG !== undefined && prevG <= g) continue;
      gScore.set(nextKey, g);
      cameFrom.set(nextKey, { prev: { ...current.pos }, dir });
      push({ pos: next, g, f: g + h(next), dirIdx: DIR_INDEX[dir], seq: seq++ });
    }
  }
  return null;
}