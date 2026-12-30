import type { JSX } from 'react';
import type { EngineState, Grid } from '../core';
import { normalizeMap } from '../maps/loader';

/**
 * `<PacGame map={...} />` — Phase 1 stub.
 *
 * The public prop API is fixed now so Phase 2 can drop in the real renderer
 * (sprites via `mazepac/assets`, overlays, input handling) without breaking
 * consumers. Phase 1 renders a placeholder node only.
 */
export interface PacGameProps {
  /** Grid object or ASCII rows. */
  map: Grid | string[];
  /** Seed for the deterministic engine (future: maze generation mode). */
  seed?: number;
  /** Flanker lookahead tiles (4–6). */
  lookahead?: number;
  /** Penalty cost on pursuer-claimed tiles. */
  penaltyCost?: number;
  /** Ghost tiles per tick. */
  ghostSpeed?: number;
  /** Called after every engine tick (future: HUD/score bindings). */
  onStateChange?: (state: EngineState) => void;
  className?: string;
}

export function PacGame(props: PacGameProps): JSX.Element {
  // Phase 2 fills this in. Normalize the map now so prop validation happens.
  void normalizeMap(props.map);
  return <div data-mazepac="pacgame-stub" className={props.className} />;
}