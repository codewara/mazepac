import { describe, expect, it } from 'vitest';
import { SUBCELLS_PER_TILE, createEngine, tileAt, wrapStep, type TileType } from '../src/core';
import { CODEWARA_MAP, validateGrid } from '../src/maps';

/**
 * The user's ACTUAL map (trip-square-cup.txt), transcribed byte-exact:
 * outer frame stripped, box-drawing walls → '#', the tunnel row keeps its
 * '=' edge markers. This array IS the transcription reference.
 */
const USER_ROWS = [
  ' ######## ############################ ########################### ####### ',
  ' #......###G   ...............##.....# #............##...........# #.....# ',
  ' #.####..######.#########.###....###.###.#######.##....#####.###.# #.###.# ',
  ' #.#  ##.#    #.#    ####.# #.#### #.....# ##  #.###########.# #.# #.# #.# ',
  ' #.# ###.######.######.##.###.# ## ##.#### #####.########....###.# #.# #.# ',
  ' #.###...........##....##.....# #####.# ####..............##.....# #.# #.# ',
  ' #.##########.##....##.##.###.###.....# #....#######.#######.##### #.###.# ',
  ' #..# ##### #.########.##.# #.##..###.# #.##########.####  #.#######.##..# ',
  ' ##.# #...# #.########.##.# #.##.## #.###.#####......##.####.##......##.## ',
  '  #.# #.o.# #.............# #....####...........#######.........#######.#  ',
  '###.# #...###.#######.##### #.#######.#########.##### #.#######.##### #.###',
  '=  .# #.......# ### #.# ### #.# ### #.# ## ## #.....# #.# ### #.....# #.  =',
  '###.# #...###.# # # #.# # # #.# ### #.# ## ## #.##### #.# #o###.##### #.###',
  '  #.# #...# #.# # # #.# # # #o# #####.# ## ## #.# ### #.# #.....# ### #.#  ',
  ' ##.# #...# #.# # # #.# # # #.# #.....# ## ## #.# # # #.# #.###.# # # #.## ',
  ' #o.# ##### #.# ### #.# ### #.# #####.# ## ## #.# ### #.# #.# #.# ### #..# ',
  ' ##.#########.#######.###############.#########.#######.###.# #.########.# ',
  ' ##....................########.................##..###.....# #.......##.# ',
  ' #..##########.#######.########.## ##### ##.######.## #####.# ##########.# ',
  ' #.######### #.#     #.########.## ## ## ##.#  ###.#     ##.########## #.# ',
  ' #.###.....###.#######.########.##  ###  ##.####o..#######.....##....###.# ',
  ' #.....###.............  G##....###  P  ###.....##.........###....##.....# ',
  ' ####### ######################## ####### ################## ############# ',
];

const TILE_OF: Record<string, TileType> = {
  '#': 'wall',
  '.': 'pellet',
  o: 'powerPellet',
  ' ': 'empty',
  '=': 'tunnel',
  P: 'spawnPac',
  G: 'spawnGhost',
};

describe('"Codewara" map — the user\'s actual map', () => {
  it('is 75×23 and every tile matches the transcription exactly', () => {
    const grid = CODEWARA_MAP.grid;
    expect(grid.width).toBe(75);
    expect(grid.height).toBe(23);
    expect(USER_ROWS).toHaveLength(23);
    for (let y = 0; y < 23; y++) {
      expect(USER_ROWS[y]).toHaveLength(75);
      for (let x = 0; x < 75; x++) {
        expect(tileAt(grid, x, y), `(${x},${y})`).toBe(TILE_OF[USER_ROWS[y]![x]!]);
      }
    }
  });

  it('census: 486 pellets / 5 power pellets / 1 P / 2 G / 2 tunnel markers', () => {
    const grid = CODEWARA_MAP.grid;
    const census: Record<string, number> = {
      pellet: 0,
      powerPellet: 0,
      spawnPac: 0,
      spawnGhost: 0,
      tunnel: 0,
    };
    for (const t of grid.tiles) if (t in census) census[t]!++;
    expect(census).toEqual({
      pellet: 486,
      powerPellet: 5,
      spawnPac: 1,
      spawnGhost: 2,
      tunnel: 2,
    });
  });

  it('pellet chars == pellet tiles: the engine hosts exactly the map\'s 486 + 5', () => {
    const grid = CODEWARA_MAP.grid;
    const engine = createEngine({ grid });
    expect(engine.snapshot.totalPellets).toBe(491);
    expect(engine.pellets).toHaveLength(491);
    for (const p of engine.pellets) {
      // Pellet authority positions are sub-cell tile homes (even/even).
      expect(tileAt(grid, p.x / SUBCELLS_PER_TILE, p.y / SUBCELLS_PER_TILE)).toBe(
        p.power ? 'powerPellet' : 'pellet',
      );
    }
  });

  it('tunnel markers on row 11 only; wrap verified both directions', () => {
    const grid = CODEWARA_MAP.grid;
    const tunnels: string[] = [];
    for (let y = 0; y < 23; y++) {
      for (let x = 0; x < 75; x++) {
        if (tileAt(grid, x, y) === 'tunnel') tunnels.push(`${x},${y}`);
      }
    }
    expect(tunnels.sort()).toEqual(['0,11', '74,11']);
    expect(wrapStep(grid, { x: 74, y: 11 }, 'right')).toEqual({ x: 0, y: 11 });
    expect(wrapStep(grid, { x: 0, y: 11 }, 'left')).toEqual({ x: 74, y: 11 });
    // Every other row has non-tunnel edges → no wrap possible.
    for (const y of [0, 5, 10, 12, 20, 22]) {
      expect(wrapStep(grid, { x: 74, y }, 'right'), `row ${y}`).toBeNull();
      expect(wrapStep(grid, { x: 0, y }, 'left'), `row ${y}`).toBeNull();
    }
  });

  it('spawns: P (37,21); G (11,1) pursuer + (25,21) flanker', () => {
    const engine = createEngine({ grid: CODEWARA_MAP.grid });
    const s = engine.snapshot;
    // Sub-cell tile homes: cell × SUBCELLS_PER_TILE.
    expect(s.pac.pos).toEqual({ x: 74, y: 42 });
    expect(s.ghosts[0]!.kind).toBe('pursuer');
    expect(s.ghosts[0]!.pos).toEqual({ x: 22, y: 2 });
    expect(s.ghosts[1]!.kind).toBe('flanker');
    expect(s.ghosts[1]!.pos).toEqual({ x: 50, y: 42 });
  });

  it('validator: every pellet reachable from P; findings pinned, geometry untouched', () => {
    const grid = CODEWARA_MAP.grid;
    const report = validateGrid(grid);
    // The 201 unreachable open tiles are empty boundary gaps/padding — never
    // a pellet; the win condition (all 491 pellets) is fully reachable.
    for (const p of report.unreachable) {
      const t = tileAt(grid, p.x, p.y);
      expect(t === 'pellet' || t === 'powerPellet', `unreachable pellet (${p.x},${p.y})`).toBe(false);
    }
    expect(report.unreachable).toHaveLength(201);
    expect(report.deadEnds).toHaveLength(16);
  });
});

describe('visualLines: raw box-drawing layer matches ROWS', () => {
  const BOX_TO_HASH: Record<string, string> = {
    '─': '#',
    '│': '#',
    '┌': '#',
    '┐': '#',
    '└': '#',
    '┘': '#',
    '┼': '#',
  };
  const toHash = (row: string): string => [...row].map((c) => BOX_TO_HASH[c] ?? c).join('');

  it('is present, 23 rows × 75 cols, and hashes to USER_ROWS wall-for-wall', () => {
    const v = CODEWARA_MAP.visualLines;
    expect(v).toBeDefined();
    expect(v).toHaveLength(23);
    v!.forEach((row, y) => {
      expect(row, `row ${y} width`).toHaveLength(75);
      // Box glyphs → '#' must reproduce the ROWS transcription exactly, so
      // wall positions (and only walls) agree between the two layers.
      expect(toHash(row), `row ${y} hashes to ROWS`).toBe(USER_ROWS[y]);
    });
  });

  it('never feeds core logic: grid is still built from ROWS, not visualLines', () => {
    // The loader parses ROWS; visualLines is render-only metadata.
    const grid = CODEWARA_MAP.grid;
    expect(grid.width).toBe(75);
    expect(grid.height).toBe(23);
    // A corridor cell that is ' ' in visualLines must be empty in the grid.
    const v = CODEWARA_MAP.visualLines!;
    for (let y = 0; y < 23; y++) {
      const row = v[y]!;
      for (let x = 0; x < 75; x++) {
        const ch = row[x]!;
        if (ch === ' ') {
          expect(tileAt(grid, x, y), `(${x},${y}) space tile`).toBe('empty');
        }
      }
    }
  });
});