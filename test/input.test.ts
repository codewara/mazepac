import { describe, expect, it } from 'vitest';
import { createEngine } from '../src/core';
import { parseAscii } from '../src/maps/loader';

describe('addendum 2: invalid turns are ignored — Pac never stops', () => {
  it('invalid direction while moving → movement continues uninterrupted', () => {
    const engine = createEngine({
      grid: parseAscii([
        '########',
        '#P.....#',
        '#G.....#',
        '########',
      ]),
      ghostSpeed: 0.01, // ghost parked; this test is about Pac's trajectory
    });
    engine.setPacDirection('right'); // valid → trajectory set
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 1.5, y: 1 });
    for (let i = 0; i < 4; i++) {
      engine.setPacDirection('up'); // wall above → ignored, trajectory kept
      engine.step();
      const s = engine.snapshot;
      expect(s.pac.pos).toEqual({ x: 1.5 + 0.5 * (i + 1), y: 1 }); // no halt
      expect(s.caught).toBe(false);
    }
  });

  it('mixed stream (invalid, invalid, invalid, valid): keeps moving, then turns', () => {
    const engine = createEngine({
      grid: parseAscii([
        '#######',
        '#P...G#',
        '###.###',
        '#######',
      ]),
      ghostSpeed: 0.01,
    });
    engine.setPacDirection('right');
    engine.step(); // (1.5,1)
    engine.setPacDirection('up'); // wall → ignored
    engine.step(); // (2,1) — still moving
    engine.setPacDirection('up'); // wall → ignored
    engine.step(); // (2.5,1)
    engine.setPacDirection('down'); // blocked here ((2,2) is wall) → ignored
    engine.step(); // (3,1)
    expect(engine.snapshot.pac.pos).toEqual({ x: 3, y: 1 });
    engine.setPacDirection('down'); // now valid ((3,2) open) → applies
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 3, y: 1.5 }); // valid turn applied
  });

  it('ghosts unaffected: AI keeps moving while Pac spams invalid inputs', () => {
    const engine = createEngine({
      grid: parseAscii([
        '########',
        '#P.....#',
        '#G.....#',
        '########',
      ]),
      ghostSpeed: 0.5,
    });
    engine.setPacDirection('right');
    for (let i = 0; i < 6; i++) {
      engine.setPacDirection('up'); // invalid for Pac → ignored
      engine.step();
    }
    const s = engine.snapshot;
    expect(s.pac.pos).toEqual({ x: 4, y: 1 }); // Pac kept its trajectory
    expect(s.ghosts[0]!.pos).not.toEqual({ x: 1, y: 2 }); // ghost left its spawn
    expect(s.caught).toBe(false);
  });
});