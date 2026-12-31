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
    expect(engine.snapshot.pac.pos).toEqual({ x: 3, y: 2 });
    for (let i = 0; i < 4; i++) {
      engine.setPacDirection('up'); // wall above → ignored, trajectory kept
      engine.step();
      const s = engine.snapshot;
      expect(s.pac.pos).toEqual({ x: 3 + (i + 1), y: 2 }); // no halt (1 sub-cell/tick)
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
    engine.step(); // (3,2)
    engine.setPacDirection('up'); // wall → ignored
    engine.step(); // (4,2) — still moving
    engine.setPacDirection('up'); // wall → ignored
    engine.step(); // (5,2)
    engine.setPacDirection('down'); // blocked here ((2,2) is wall) → ignored
    engine.step(); // (6,2)
    expect(engine.snapshot.pac.pos).toEqual({ x: 6, y: 2 });
    engine.setPacDirection('down'); // now valid ((3,2) open) → applies
    engine.step();
    expect(engine.snapshot.pac.pos).toEqual({ x: 6, y: 3 }); // valid turn applied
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
    expect(s.pac.pos).toEqual({ x: 8, y: 2 }); // Pac kept its trajectory
    expect(s.ghosts[0]!.pos).not.toEqual({ x: 2, y: 4 }); // ghost left its spawn
    expect(s.caught).toBe(false);
  });
});