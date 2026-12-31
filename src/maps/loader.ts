import type { Grid, TileType } from '../core/types';

/** ASCII chars accepted by the loader. */
export const CHAR_MAP: Readonly<Record<string, TileType>> = {
  '#': 'wall',
  '.': 'pellet',
  o: 'powerPellet',
  ' ': 'empty',
  '=': 'tunnel',
  P: 'spawnPac',
  G: 'spawnGhost',
  /** Blinky spawn (same tile kind as G; scan order decides pursuer/flanker). */
  B: 'spawnGhost',
  /** Decorative interior (hollow-letter pockets): non-playable, no pellets. */
  x: 'decor',
};

const CHAR_OF: Readonly<Record<TileType, string>> = {
  wall: '#',
  pellet: '.',
  powerPellet: 'o',
  empty: ' ',
  tunnel: '=',
  spawnPac: 'P',
  spawnGhost: 'G',
  decor: 'x',
};

/** Parse rows of ASCII into a Grid. All rows must be the same length. */
export function parseAscii(rows: string[]): Grid {
  if (rows.length === 0) throw new Error('parseAscii: empty map');
  const height = rows.length;
  const width = rows[0]!.length;
  const tiles: TileType[] = [];
  for (let y = 0; y < height; y++) {
    const row = rows[y]!;
    if (row.length !== width) {
      throw new Error(`parseAscii: row ${y} length ${row.length} != ${width}`);
    }
    for (let x = 0; x < width; x++) {
      const ch = row[x]!;
      const tile = CHAR_MAP[ch];
      if (!tile) throw new Error(`parseAscii: unknown char ${JSON.stringify(ch)} at (${x},${y})`);
      tiles.push(tile);
    }
  }
  return { width, height, tiles };
}

/** Serialize a Grid back to ASCII rows (inverse of parseAscii). */
export function toAscii(grid: Grid): string[] {
  const rows: string[] = [];
  for (let y = 0; y < grid.height; y++) {
    let row = '';
    for (let x = 0; x < grid.width; x++) {
      row += CHAR_OF[grid.tiles[y * grid.width + x] ?? 'wall'];
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Custom-map slot: a named map the user can hand over later (e.g. the
 * "Codewara" maze). Accepts an ASCII row array or a ready Grid.
 */
export interface CustomMap {
  name: string;
  grid: Grid;
  /**
   * Render-only raw box-drawing wall art (─│┌┐└┘┼ + corridor chars), one row
   * per grid row, same dims. Optional: maps without it render with the
   * inset-outline fallback. Never read by core logic.
   */
  visualLines?: string[];
}

export function normalizeMap(input: Grid | string[]): Grid {
  return Array.isArray(input) ? parseAscii(input) : input;
}

export function defineCustomMap(name: string, input: Grid | string[], visualLines?: string[]): CustomMap {
  return { name, grid: normalizeMap(input), visualLines };
}