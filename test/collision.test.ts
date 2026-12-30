import { describe, expect, it } from 'vitest';
import {
  GHOST_SCORE,
  POWER_PELLET_SCORE,
  POWER_TICKS,
  createEngine,
  detectCollision,
} from '../src/core';
import { parseAscii } from '../src/maps/loader';

/**
 * Collision fixtures. Ghosts are pinned nearly still with ghostSpeed 0.01
 * (the engine's minimum) unless the test is about movement itself.
 */

describe('verdict #3: all 3 collision cases', () => {
  it('(a) ghost moves onto Pac → caught', () => {
    // Pac pinned against the left wall (faces left); the pursuer walks into it.
    const engine = createEngine({
      grid: parseAscii([
        '#####',
        '#PG.#',
        '#####',
      ]),
      ghostSpeed: 0.875,
    });
    engine.setPacDirection('left'); // blocked by wall → Pac never moves
    let caught = false;
    for (let i = 0; i < 10 && !caught; i++) {
      engine.step();
      caught = engine.snapshot.caught;
    }
    expect(caught).toBe(true);
    const s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 1, y: 1 }); // Pac never moved from spawn home
  });

  it('(b) Pac moves onto a (nearly still) ghost → caught', () => {
    const engine = createEngine({
      grid: parseAscii([
        '#########',
        '#P...G..#',
        '#########',
      ]),
      ghostSpeed: 0.01, // ghost effectively stationary
    });
    engine.setPacDirection('right');
    let caught = false;
    for (let i = 0; i < 12 && !caught; i++) {
      engine.step();
      caught = engine.snapshot.caught;
    }
    expect(caught).toBe(true);
  });

  it('(c) head-on tile swap in the same tick → caught (pure detectCollision)', () => {
    // Wrap-style pass-through: positions exchange without footprints ever
    // overlapping (raw lattice coordinates far apart).
    expect(
      detectCollision({ x: 75.5, y: 12 }, { x: 0, y: 12 }, { x: 0, y: 12 }, { x: 75.5, y: 12 }),
    ).toBe('swapped');
    // Landing on top of each other wins as 'landed'.
    expect(detectCollision({ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 2 })).toBe(
      'landed',
    );
    // Nothing close → no collision.
    expect(detectCollision({ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 10, y: 1 }, { x: 9, y: 1 })).toBe(
      null,
    );
  });
});

describe('power pellet / vulnerable state', () => {
  const MAP = parseAscii([
    '########',
    '#P.o..G#',
    '########',
  ]);

  it('eating a power pellet starts the timer and Pac can eat ghosts while vulnerable', () => {
    const engine = createEngine({ grid: MAP });
    engine.setPacDirection('right');
    let ate = false;
    for (let i = 0; i < 30 && !ate; i++) {
      engine.step();
      const s = engine.snapshot;
      if (s.score >= POWER_PELLET_SCORE + GHOST_SCORE) ate = true;
    }
    const s = engine.snapshot;
    expect(ate).toBe(true);
    expect(s.caught).toBe(false); // vulnerable ghosts are eaten, not lethal
    expect(s.score).toBeGreaterThanOrEqual(POWER_PELLET_SCORE + GHOST_SCORE);
    // The eaten ghost respawned at its spawn home (cell (6,1) → lattice (6,1)).
    expect(s.ghosts[0]!.pos).toEqual({ x: 6, y: 1 });
  });

  it('power timer expires after POWER_TICKS ticks', () => {
    // Two-row map: Pac burns time in the top row, the (near-still) ghost sits
    // in the bottom row and can never reach Pac before expiry.
    const engine = createEngine({
      grid: parseAscii([
        '#######',
        '#Po...#',
        '#....G#',
        '#######',
      ]),
      ghostSpeed: 0.01,
    });
    engine.setPacDirection('right');
    engine.step(); // (1.5,1) — nothing yet
    engine.step(); // lands on (2,1): eats the power pellet; decremented on the same tick
    expect(engine.snapshot.powerTicksLeft).toBe(POWER_TICKS - 1);
    for (let i = 0; i < POWER_TICKS - 2; i++) engine.step();
    expect(engine.snapshot.powerTicksLeft).toBe(1);
    engine.step();
    expect(engine.snapshot.powerTicksLeft).toBe(0);
    expect(engine.snapshot.caught).toBe(false);
  });

  it('after expiry a ghost landing on Pac is lethal again', () => {
    const engine = createEngine({
      grid: parseAscii([
        '#######',
        '#Po...#',
        '#....G#',
        '#######',
      ]),
      ghostSpeed: 0.01,
    });
    engine.setPacDirection('right');
    engine.step(); // (1.5,1)
    engine.step(); // power on at (2,1)
    for (let i = 0; i < POWER_TICKS; i++) engine.step(); // burn the timer
    expect(engine.snapshot.powerTicksLeft).toBe(0);
    // Walk Pac down onto the (stationary) ghost → lethal.
    engine.setPacDirection('down');
    let caught = false;
    for (let i = 0; i < 6 && !caught; i++) {
      engine.step();
      caught = engine.snapshot.caught;
    }
    expect(caught).toBe(true);
  });
});