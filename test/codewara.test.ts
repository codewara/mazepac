import { describe, expect, it } from 'vitest';
import { createEngine, tileAt } from '../src/core';
import {
  CODEWARA_DEAD_ENDS,
  CODEWARA_MAP,
  CODEWARA_POCKETS,
  CODEWARA_POWER_CELLS,
  validateGrid,
} from '../src/maps';

/** The user's validated ASCII (walls only) — transcription proof. */
const USER_ASCII = [
  '############################################################################',
  '############################################################################',
  '##       ##                    #      ##             #            ##      ##',
  '##        #                           ##                          ##      ##',
  '##  ###   #####  ########  ##     ##      ######  #     ####  ##  ##  ##  ##',
  '##  ####  #####  #####  #  ##  ## ##      ## ###  #######     ##  ##  ##  ##',
  '##  ##            #     #      ######  #####                      ##  ##  ##',
  '##  #                   #      ##      ##                  #      ##  ##  ##',
  '##   ########  #     #  #  ##  #       ##     ######  ######  ######  #   ##',
  '##   ##    ##  #######  #  ##  #   ##  ##  ####       #  ###  #       #   ##',
  '###  ##    ##              ##     ###                                    ###',
  '###  ##    ##              ##                    ######          ######  ###',
  '     ##        ######  ######  ######  ## ## ##      ##  ######      ##     ',
  '     ##        ##  ##  ##  ##  ##  ##  ## ## ##      ##  ##  ##      ##     ',
  '###  ##    ##  ##  ##  ##  ##  ######  ## ## ##  ######  ##      ######  ###',
  '###  ##    ##  ##  ##  ##  ##  ##      ## ## ##  ##  ##  ##      ##  ##  ###',
  '##   ##    ##  ##  ##  ##  ##  ##      ## ## ##  ##  ##  ##  ##  ##  ##   ##',
  '##   ########  ######  ######  ######  ########  ######  ##  ##  ######   ##',
  '###                           #                              ##        #  ##',
  '##                      #######                  #   ##      ##        #  ##',
  '##   #########  ######  #     #  #  ####  #  #####  #######  ###########  ##',
  '##  ##      ##  ######  #######  #   ##   #  ###    ######      #     ##  ##',
  '##                         #     #        #                               ##',
  '##      ##                 #     ##      ##      #          ##     #      ##',
  '############################################################################',
  '############################################################################',
];

describe('"Codewara" map', () => {
  it('is 76×26 and every wall matches the user ASCII exactly', () => {
    const grid = CODEWARA_MAP.grid;
    expect(grid.width).toBe(76);
    expect(grid.height).toBe(26);
    expect(USER_ASCII).toHaveLength(26);
    for (let y = 0; y < 26; y++) {
      for (let x = 0; x < 76; x++) {
        const userWall = USER_ASCII[y]![x] === '#';
        expect(tileAt(grid, x, y) === 'wall', `(${x},${y})`).toBe(userWall);
      }
    }
  });

  it('tunnel markers on exactly the open warp rows 12 and 13', () => {
    const grid = CODEWARA_MAP.grid;
    const tunnels: string[] = [];
    for (let y = 0; y < 26; y++) {
      for (let x = 0; x < 76; x++) {
        if (tileAt(grid, x, y) === 'tunnel') tunnels.push(`${x},${y}`);
      }
    }
    expect(tunnels.sort()).toEqual(['0,12', '0,13', '75,12', '75,13']);
  });

  it('1×P + 2×B spawns, 4 balanced-corner power pellets', () => {
    const grid = CODEWARA_MAP.grid;
    let pac = 0;
    let ghosts = 0;
    let powers = 0;
    for (const t of grid.tiles) {
      if (t === 'spawnPac') pac++;
      if (t === 'spawnGhost') ghosts++;
      if (t === 'powerPellet') powers++;
    }
    expect(pac).toBe(1);
    expect(ghosts).toBe(2);
    expect(powers).toBe(4);
    for (const [x, y] of CODEWARA_POWER_CELLS) {
      expect(tileAt(grid, x, y), `power (${x},${y})`).toBe('powerPellet');
    }
  });

  it('6 decorative pockets: marked, no pellets, sizes 8/8/5/4/4/2', () => {
    const grid = CODEWARA_MAP.grid;
    expect(CODEWARA_POCKETS).toHaveLength(6);
    expect(CODEWARA_POCKETS.map((p) => p.length).sort((a, b) => a - b)).toEqual([2, 4, 4, 5, 8, 8]);
    for (const region of CODEWARA_POCKETS) {
      for (const [x, y] of region) {
        expect(tileAt(grid, x, y), `pocket (${x},${y})`).toBe('decor');
      }
    }
  });

  it('validator: ok, zero unreachable, the 5 dead ends as warnings (not errors)', () => {
    const report = validateGrid(CODEWARA_MAP.grid);
    expect(report.ok).toBe(true);
    expect(report.unreachable).toHaveLength(0);
    expect(report.deadEnds.map((p) => `${p.x},${p.y}`).sort()).toEqual(
      CODEWARA_DEAD_ENDS.map(([x, y]) => `${x},${y}`).sort(),
    );
    expect(report.warnings.filter((w) => w.startsWith('dead end at'))).toHaveLength(5);
  });

  it('no pellets in pockets or dead ends', () => {
    const grid = CODEWARA_MAP.grid;
    for (const region of CODEWARA_POCKETS) {
      for (const [x, y] of region) {
        const t = tileAt(grid, x, y);
        expect(t === 'pellet' || t === 'powerPellet', `pocket (${x},${y})`).toBe(false);
      }
    }
    for (const [x, y] of CODEWARA_DEAD_ENDS) {
      const t = tileAt(grid, x, y);
      expect(t === 'pellet' || t === 'powerPellet', `dead end (${x},${y})`).toBe(false);
      expect(t).toBe('empty');
    }
  });

  it('engine boots on the Codewara map with the documented spawns', () => {
    const engine = createEngine({ grid: CODEWARA_MAP.grid });
    const s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 40, y: 22 }); // cell (40,22) home
    expect(s.totalPellets).toBe(1006); // 1 per open corridor tile (addendum 3): 1002 regular + 4 power
    expect(s.ghosts[0]!.kind).toBe('pursuer');
    expect(s.ghosts[1]!.kind).toBe('flanker');
  });
});