import { describe, expect, it } from 'vitest';
import { createEngine, findPath, stepDirection, type Position } from '../src/core';
import { parseAscii } from '../src/maps/loader';

/**
 * Width-9 corridor with warp-tunnel tiles on both edges of the open row.
 * From (1,1) to (7,1): straight = 6 steps, wrap via the tunnels = 3 steps.
 */
const WARP_MAP = parseAscii([
  '#########',
  '=P......=',
  '#########',
]);

describe('(b) warp-tunnel shortcut selection', () => {
  it('chooses the horizontal wrap when it is shorter', () => {
    const path = findPath(WARP_MAP, { x: 1, y: 1 }, { x: 7, y: 1 })!;
    expect(path).not.toBeNull();
    expect(path).toHaveLength(4); // (1,1) → (0,1) → (8,1) → (7,1)
    expect(path).toEqual([
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 8, y: 1 },
      { x: 7, y: 1 },
    ]);
    // The wrap step is visible: x jumps 0 → 8.
    const wraps = path.slice(1).filter((p, i) => Math.abs(p.x - path[i]!.x) > 1);
    expect(wraps).toHaveLength(1);
  });

  it('does not wrap when the straight route is shorter', () => {
    const path = findPath(WARP_MAP, { x: 1, y: 1 }, { x: 2, y: 1 })!;
    expect(path).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);
  });

  it('path tiles are all walkable and contiguous (wrap-aware)', () => {
    const grid = parseAscii([
      '###########',
      '#=P.....#=#',
      '###########',
    ]);
    const path = findPath(grid, { x: 2, y: 1 }, { x: 7, y: 1 })!;
    expect(path).not.toBeNull();
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      const dx = Math.abs(a.x - b.x);
      const dy = Math.abs(a.y - b.y);
      const contiguous = dx + dy === 1 || dx === grid.width - 1;
      expect(contiguous, `step ${i}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`).toBe(true);
    }
  });
});

/**
 * Ghost sub-cell tunnel wrap (regression): a pursuer whose shortest route to
 * Pac crosses the horizontal warp tunnel must actually WALK through it. The
 * waypoint expansion used to compute step directions in TILE space, where a
 * wrap delta (tile 0 → tile 14 on the width-15 ring = dx +14, below the +15
 * threshold) never trips the wrap correction — the queue broke at the tunnel
 * mouth and the ghost stalled on the edge forever.
 */
const RING_MAP = parseAscii([
  '###############',
  '=.G.........P.=',
  '###############',
]);

describe('ghost sub-cell tunnel wrap (regression)', () => {
  it('pursuer crosses the tunnel instead of stalling at the mouth', () => {
    const engine = createEngine({ grid: RING_MAP });
    // Pursuer spawns at (2,1) = sub-cell home (4,2); Pac at (12,1) moving
    // left (default). The pursuer's shortest chase route runs LEFT through
    // the tunnel wrap (sub-cell 0 → 29) into the right half (x ≥ 15).
    let crossed = false;
    for (let t = 0; t < 60 && !crossed; t++) {
      engine.step();
      const g = engine.snapshot.ghosts[0]!;
      if (g.pos.x >= 15) crossed = true; // through the wrap = right half
    }
    expect(crossed).toBe(true);
  });

  it('stepDirection wraps sub-cell pairs at the logical width (Codewara scale)', () => {
    // Codewara tunnel row 11: tile homes 148 ↔ 0, mid-step 149; the
    // sub-grid is 2·75 = 150 sub-cells wide, so the logical width (75) is
    // the wrap threshold. Multiplying it by SUBCELLS_PER_TILE would push
    // the threshold past the sub-grid and return null on exactly these.
    expect(stepDirection({ x: 149, y: 22 }, { x: 0, y: 22 }, 75)).toBe('right');
    expect(stepDirection({ x: 0, y: 22 }, { x: 149, y: 22 }, 75)).toBe('left');
    expect(stepDirection({ x: 148, y: 22 }, { x: 149, y: 22 }, 75)).toBe('right');
  });
});