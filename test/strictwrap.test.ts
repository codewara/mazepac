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

  it('Codewara wraps on row 11 only, never on other rows', () => {
    const grid = CODEWARA_MAP.grid;
    const y = 11;
    expect(wrapStep(grid, { x: grid.width - 1, y }, 'right')).toEqual({ x: 0, y });
    expect(wrapStep(grid, { x: 0, y }, 'left')).toEqual({ x: grid.width - 1, y });
    // Other rows have non-tunnel edges → no wrap possible anywhere.
    for (const row of [0, 5, 10, 12, 20, 22]) {
      expect(wrapStep(grid, { x: grid.width - 1, y: row }, 'right'), `row ${row}`).toBeNull();
      expect(wrapStep(grid, { x: 0, y: row }, 'left'), `row ${row}`).toBeNull();
    }
  });
});