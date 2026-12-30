import { describe, expect, it } from 'vitest';
import { findPath, type Position } from '../src/core';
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