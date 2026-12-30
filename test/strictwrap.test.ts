import { describe, expect, it } from 'vitest';
import { wrapStep } from '../src/core';
import { CODEWARA_MAP } from '../src/maps';
import { parseAscii } from '../src/maps/loader';

describe('verdict #1: STRICT tunnel-only wrap', () => {
  it('wraps horizontally on tunnel-typed rows only', () => {
    const grid = parseAscii([
      '#####',
      'P....', // open edge, NOT tunnel-typed
      '=...=', // tunnel-typed row
      '#####',
    ]);
    // Row 2: exit edges are '=' → wrap allowed.
    expect(wrapStep(grid, { x: 4, y: 2 }, 'right')).toEqual({ x: 0, y: 2 });
    expect(wrapStep(grid, { x: 0, y: 2 }, 'left')).toEqual({ x: 4, y: 2 });
    // Row 1: open edges but no tunnel tiles → NO wrap (blocked).
    expect(wrapStep(grid, { x: 4, y: 1 }, 'right')).toBeNull();
    expect(wrapStep(grid, { x: 0, y: 1 }, 'left')).toBeNull();
  });

  it('Codewara wraps on rows 12 and 13, never on other rows', () => {
    const grid = CODEWARA_MAP.grid;
    for (const y of [12, 13]) {
      expect(wrapStep(grid, { x: grid.width - 1, y }, 'right'), `row ${y}`).toEqual({ x: 0, y });
      expect(wrapStep(grid, { x: 0, y }, 'left'), `row ${y}`).toEqual({ x: grid.width - 1, y });
    }
    // Row 11 and row 14 have walled edges → no wrap possible anywhere.
    for (const y of [0, 5, 11, 14, 20, 25]) {
      expect(wrapStep(grid, { x: grid.width - 1, y }, 'right'), `row ${y}`).toBeNull();
      expect(wrapStep(grid, { x: 0, y }, 'left'), `row ${y}`).toBeNull();
    }
  });
});