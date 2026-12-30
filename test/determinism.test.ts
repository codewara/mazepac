import { describe, expect, it } from 'vitest';
import { createEngine, findPath, type Position } from '../src/core';
import { generateMaze } from '../src/maps';
import { parseAscii, toAscii } from '../src/maps/loader';

describe('(a) determinism', () => {
  it('findPath returns identical paths for identical inputs, repeatedly', () => {
    const grid = parseAscii([
      '###########',
      '#P...#...G#',
      '#.###...#.#',
      '#.....#...#',
      '###########',
    ]);
    const from: Position = { x: 1, y: 1 };
    const to: Position = { x: 9, y: 1 };
    const first = findPath(grid, from, to)!;
    expect(first).not.toBeNull();
    for (let run = 0; run < 5; run++) {
      expect(findPath(grid, from, to)).toEqual(first);
    }
  });

  it('engine replay is identical across runs (same config + same pac inputs)', () => {
    const grid = generateMaze(1234);
    const script = ['right', 'right', 'down', 'down', 'left', 'up', 'right'] as const;

    const run = () => {
      const engine = createEngine({ grid, lookahead: 5, penaltyCost: 8, ghostSpeed: 1 });
      const states: unknown[] = [];
      for (let i = 0; i < 40; i++) {
        engine.setPacDirection(script[i % script.length]!);
        engine.step();
        states.push(engine.snapshot);
      }
      return JSON.stringify(states);
    };

    const a = run();
    const b = run();
    const c = run();
    expect(a).toBe(b);
    expect(b).toBe(c);
    // Sanity: the run actually progressed.
    const final = JSON.parse(a) as { tick: number }[];
    expect(final[final.length - 1]!.tick).toBe(40);
  });

  it('toAscii(parseAscii(x)) round-trips', () => {
    const rows = ['#####', '#P.G#', '#####'];
    expect(toAscii(parseAscii(rows))).toEqual(rows);
  });
});