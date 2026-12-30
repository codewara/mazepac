import { describe, expect, it } from 'vitest';
import { generateMaze, parseAscii, validateGrid } from '../src/maps';
import { toAscii } from '../src/maps/loader';

describe('(d) validator catches unreachable tiles AND dead ends', () => {
  it('flags an isolated pocket as unreachable', () => {
    // The middle cluster rows 3–5 is fully walled off from the rest.
    const grid = parseAscii([
      '#########',
      '#P......#',
      '#.#####.#',
      '#.#...#.#',
      '#.#.#.#.#',
      '#.#...#.#',
      '#.#####.#',
      '#.......#',
      '#########',
    ]);
    const report = validateGrid(grid);
    expect(report.ok).toBe(false);
    const keys = report.unreachable.map((p) => `${p.x},${p.y}`);
    expect(keys).toContain('3,3');
    expect(keys).toContain('4,3');
    expect(keys).toContain('5,3');
    expect(keys).toContain('3,4');
    expect(keys).toContain('5,4');
    expect(keys).toContain('3,5');
    expect(keys).toContain('4,5');
    expect(keys).toContain('5,5');
    expect(keys).toHaveLength(8);
  });

  it('flags corridors with ≤1 open neighbor as dead ends', () => {
    // (3,2) hangs off the top corridor with a single exit; the bottom-left
    // pair (1,3),(2,3) is a detached stub.
    const grid = parseAscii([
      '#####',
      '#P..#',
      '###.#',
      '#..##',
      '#####',
    ]);
    const report = validateGrid(grid);
    const dead = report.deadEnds.map((p) => `${p.x},${p.y}`);
    expect(dead).toContain('3,2');
    expect(report.ok).toBe(false); // stub is unreachable too
    const unreachable = report.unreachable.map((p) => `${p.x},${p.y}`);
    expect(unreachable).toContain('1,3');
    expect(unreachable).toContain('2,3');
  });

  it('a clean generated maze validates with zero issues', () => {
    for (const seed of [1, 7, 99, 2026]) {
      const grid = generateMaze(seed);
      const report = validateGrid(grid);
      expect(report.unreachable, `seed ${seed}`).toHaveLength(0);
      expect(report.deadEnds, `seed ${seed}`).toHaveLength(0);
      expect(report.ok, `seed ${seed}`).toBe(true);
    }
  });
});

describe('seeded generator determinism', () => {
  it('same seed → byte-identical maze; different seed → different maze', () => {
    const a1 = toAscii(generateMaze(42));
    const a2 = toAscii(generateMaze(42));
    const b = toAscii(generateMaze(43));
    expect(a1).toEqual(a2);
    expect(a1).not.toEqual(b);
  });

  it('every generated maze has a warp tunnel, spawns, and power pellets', () => {
    const grid = generateMaze(42);
    const ascii = toAscii(grid).join('');
    expect(ascii).toContain('='); // tunnel
    expect(ascii).toContain('P'); // spawnPac
    expect((ascii.match(/G/g) ?? []).length).toBeGreaterThanOrEqual(2); // 2 ghost spawns
    expect((ascii.match(/o/g) ?? []).length).toBeGreaterThanOrEqual(1); // power pellet(s)
  });
});