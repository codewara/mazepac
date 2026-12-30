import { describe, expect, it } from 'vitest';
import {
  flankerPath,
  lookaheadTarget,
  pathTiles,
  pursuerPath,
  type Position,
} from '../src/core';
import { parseAscii } from '../src/maps/loader';

/**
 * Loop map: S=(1,1) and T=(9,1) are joined by a short top corridor (8 steps)
 * and a long bottom loop (14 steps). The pursuer claims the top corridor;
 * the flanker must detour around the penalized tiles when an alternate loop
 * exists.
 */
const LOOP_MAP = parseAscii([
  '###########',
  '#P.......G#',
  '# #.....# #',
  '# #.....# #',
  '#         #',
  '###########',
]);

const S: Position = { x: 1, y: 1 };
const T: Position = { x: 9, y: 1 };

describe('(c) flanking around the penalized corridor', () => {
  it('pursuer takes the short top corridor', () => {
    const path = pursuerPath(LOOP_MAP, S, T)!;
    expect(path).toHaveLength(9); // 8 steps
    expect(path.every((p) => p.y === 1)).toBe(true);
  });

  it('with penalty, the flanker detours around the pursuer corridor (alternate loop exists)', () => {
    const pPath = pursuerPath(LOOP_MAP, S, T)!;
    const claimed = pathTiles(pPath);
    const fPath = flankerPath(LOOP_MAP, S, T, claimed, { penaltyCost: 8 })!;
    expect(fPath).not.toBeNull();
    // Reaches the target…
    expect(fPath[fPath.length - 1]).toEqual(T);
    // …without re-walking the pursuer's corridor (endpoints excepted: start
    // is shared by definition, target is the rendezvous point).
    const overlap = fPath.slice(1, -1).filter((p) => claimed.has(`${p.x},${p.y}`));
    expect(overlap).toHaveLength(0);
    // The detour is the bottom loop: 14 steps (15 tiles incl. start).
    expect(fPath).toHaveLength(15);
  });

  it('with zero penalty the flanker would stack on the pursuer corridor', () => {
    const pPath = pursuerPath(LOOP_MAP, S, T)!;
    const claimed = pathTiles(pPath);
    const fPath = flankerPath(LOOP_MAP, S, T, claimed, { penaltyCost: 0 })!;
    expect(fPath).toHaveLength(9); // straight top corridor — proves the penalty caused the detour
  });

  it('lookaheadTarget walks ahead of Pac and stops at walls', () => {
    // Pac at (1,1) facing right, lookahead 5 → (6,1).
    expect(lookaheadTarget(LOOP_MAP, { x: 1, y: 1 }, 'right', 5)).toEqual({ x: 6, y: 1 });
    // Pac at (1,1) facing left → wall immediately: stays put.
    expect(lookaheadTarget(LOOP_MAP, { x: 1, y: 1 }, 'left', 5)).toEqual({ x: 1, y: 1 });
    // Lookahead clamps at the corridor end: facing right from (7,1), lookahead 6 → (9,1).
    expect(lookaheadTarget(LOOP_MAP, { x: 7, y: 1 }, 'right', 6)).toEqual({ x: 9, y: 1 });
  });
});