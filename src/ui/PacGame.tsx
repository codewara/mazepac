import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {
  POWER_TICKS,
  SUBCELLS_PER_TILE,
  cellOf,
  createEngine,
  lookaheadTarget,
  type Direction,
  type Engine,
  type EngineState,
  type Grid,
  type Position,
} from '../core';
import { createSpriteBundle, type SpriteKey } from '../assets/sprites';
import { normalizeMap } from '../maps/loader';

/** Engine ticks per second of wall time. */
const TICK_MS = 100;
/**
 * Pixels per SUB-CELL (canvas units; CSS scales the whole board). Each
 * logical tile renders as a 2×2 sub-grid, so a tile = 48px = exactly 2× the
 * old CELL-24 tile; the logical grid line runs through the middle of every
 * 2-sub-cell corridor.
 */
export const SUBCELL_PX = 24;
/** Pixels per logical tile (2×2 sub-cells). Canvas = 150×46 sub-cells = 3600×1104px on 75×23. */
export const TILE_PX = SUBCELL_PX * SUBCELLS_PER_TILE;

/**
 * Sprite visual scale (reviewer directive — SUPERSEDES the addendum 4/6
 * per-sprite ratios): Pac + Blinky are drawn aspect-square at this × TILE_PX,
 * centered on the tile. 1.45 sits inside the required 1.35–1.55× band; paired
 * with the wall-stroke inset below it breathes in open corridors without
 * touching the outer wall strokes. The collision box stays COLLISION_BOX
 * (0.85·tile) in core — visual scale and hitbox are deliberately decoupled.
 */
export const SPRITE_SCALE = 1.45;

/**
 * Wall styling (reviewer directive): walls render as inset rounded OUTLINE
 * strokes (classic Pac-Man), never solid fillRect. Each wall tile is stroked
 * on the edges that border non-wall space, inset WALL_INSET_FRAC×TILE_PX from
 * the corridor side; hollow pockets stay dark background.
 */
export const WALL_INSET_FRAC = 0.3;
/**
 * Wall stroke width in CANVAS px. The 3600×1104 canvas is CSS-scaled to
 * ~1100px (≈0.3×), so the old 2px rendered as a ~0.6px hairline; 4px ≈ 1.2px
 * on screen (reviewer directive: 4–5).
 */
export const WALL_LINE_WIDTH = 4;
export const WALL_STROKE = '#ffffff';
/**
 * Pellet fill (user addendum): `#ffff00` yellow for BOTH regular `.` and
 * power `o` pellets — power pellets keep their existing size-based visual
 * distinction (0.31 vs 0.14 × tile radius), colour is identical.
 */
export const PELLET_FILL = '#ffff00';
/**
 * Per-tile wall stroke color hook — metadata-only, geometry untouched. Coords
 * `"x,y"` of wall tiles whose strokes render in WALL_ACCENT_STROKE (#ff0000,
 * the Codewara lettering) instead of WALL_STROKE (#ffffff, everything else).
 * Populated from the user's letter regions on the 75×23 grid (0-indexed):
 * C x4-12/y6-16, o x14-20/y10-16, d x22-28/y10-16 + stem x26-28/y6-9,
 * e x30-36, w x38-46, a x48-54, r x56-62 (white maze island x60-62/y14-16
 * under r's overhang EXCLUDED), a x64-70 — every coord verified a box-glyph
 * wall in CODEWARA_MAP.visualLines (render tests enforce the subset).
 */
export const WALL_ACCENT_TILES: ReadonlySet<string> = new Set([
    // C (x 4-12, y 6-16)
    '4,6', '5,6', '6,6', '7,6', '8,6', '9,6', '10,6', '11,6',
    '12,6', '4,7', '6,7', '7,7', '8,7', '9,7', '10,7', '12,7',
    '4,8', '6,8', '10,8', '12,8', '4,9', '6,9', '10,9', '12,9',
    '4,10', '6,10', '10,10', '11,10', '12,10', '4,11', '6,11', '4,12',
    '6,12', '10,12', '11,12', '12,12', '4,13', '6,13', '10,13', '12,13',
    '4,14', '6,14', '10,14', '12,14', '4,15', '6,15', '7,15', '8,15',
    '9,15', '10,15', '12,15', '4,16', '5,16', '6,16', '7,16', '8,16',
    '9,16', '10,16', '11,16', '12,16',
    // o (x 14-20, y 10-16)
    '14,10', '15,10', '16,10', '17,10', '18,10', '19,10', '20,10', '14,11',
    '16,11', '17,11', '18,11', '20,11', '14,12', '16,12', '18,12', '20,12',
    '14,13', '16,13', '18,13', '20,13', '14,14', '16,14', '18,14', '20,14',
    '14,15', '16,15', '17,15', '18,15', '20,15', '14,16', '15,16', '16,16',
    '17,16', '18,16', '19,16', '20,16',
    // d bowl (x 22-28, y 10-16)
    '22,10', '23,10', '24,10', '25,10', '26,10', '28,10', '22,11', '24,11',
    '25,11', '26,11', '28,11', '22,12', '24,12', '26,12', '28,12', '22,13',
    '24,13', '26,13', '28,13', '22,14', '24,14', '26,14', '28,14', '22,15',
    '24,15', '25,15', '26,15', '28,15', '22,16', '23,16', '24,16', '25,16',
    '26,16', '27,16', '28,16',
    // d stem (x 26-28, y 6-9)
    '26,6', '27,6', '28,6', '26,7', '28,7', '26,8', '28,8', '26,9',
    '28,9',
    // e (x 30-36, y 10-16)
    '30,10', '31,10', '32,10', '33,10', '34,10', '35,10', '36,10', '30,11',
    '32,11', '33,11', '34,11', '36,11', '30,12', '32,12', '33,12', '34,12',
    '36,12', '30,13', '32,13', '33,13', '34,13', '35,13', '36,13', '30,14',
    '32,14', '30,15', '32,15', '33,15', '34,15', '35,15', '36,15', '30,16',
    '31,16', '32,16', '33,16', '34,16', '35,16', '36,16',
    // w (x 38-46, y 10-16)
    '38,10', '39,10', '40,10', '41,10', '42,10', '43,10', '44,10', '45,10',
    '46,10', '38,11', '40,11', '41,11', '43,11', '44,11', '46,11', '38,12',
    '40,12', '41,12', '43,12', '44,12', '46,12', '38,13', '40,13', '41,13',
    '43,13', '44,13', '46,13', '38,14', '40,14', '41,14', '43,14', '44,14',
    '46,14', '38,15', '40,15', '41,15', '43,15', '44,15', '46,15', '38,16',
    '39,16', '40,16', '41,16', '42,16', '43,16', '44,16', '45,16', '46,16',
    // a 1st (x 48-54, y 10-16)
    '48,10', '49,10', '50,10', '51,10', '52,10', '54,10', '52,11', '54,11',
    '48,12', '49,12', '50,12', '51,12', '52,12', '54,12', '48,13', '50,13',
    '51,13', '52,13', '54,13', '48,14', '50,14', '52,14', '54,14', '48,15',
    '50,15', '51,15', '52,15', '54,15', '48,16', '49,16', '50,16', '51,16',
    '52,16', '53,16', '54,16',
    // r (x 56-62, y 10-16, island excl.)
    '56,10', '57,10', '58,10', '59,10', '60,10', '61,10', '62,10', '56,11',
    '58,11', '59,11', '60,11', '62,11', '56,12', '58,12', '60,12', '61,12',
    '62,12', '56,13', '58,13', '56,14', '58,14', '56,15', '58,15', '56,16',
    '57,16', '58,16',
    // a 2nd (x 64-70, y 10-16)
    '64,10', '65,10', '66,10', '67,10', '68,10', '70,10', '68,11', '70,11',
    '64,12', '65,12', '66,12', '67,12', '68,12', '70,12', '64,13', '66,13',
    '67,13', '68,13', '70,13', '64,14', '66,14', '68,14', '70,14', '64,15',
    '66,15', '67,15', '68,15', '70,15', '64,16', '65,16', '66,16', '67,16',
    '68,16', '69,16', '70,16',
]);
export const WALL_ACCENT_STROKE = '#ff0000';
/**
 * Dual-corner cells: the 3 `┼` tiles where a red letter corner touches a
 * white outer-maze corner. NOT `+` crossings — each is two separate rounded
 * corners back-to-back, stroked as two distinct curves: the accent pass draws
 * `red`, the base pass draws `white` (glyph pass only; the outline fallback
 * has no corner geometry, those cells stay whole-accent). Arms per corner:
 * ┌=down+right, ┐=down+left, └=up+right, ┘=up+left.
 *   (4,6)  C top-left:  red ┌ (into C's top+left bars) / white ┘ (maze)
 *   (30,16) e bottom-left: red └ (into e's left+bottom) / white ┐ (maze)
 *   (70,16) a bottom-right: red ┘ (into a's right+bottom) / white ┌ (maze)
 */
export const WALL_DUAL_CORNERS: Readonly<Record<string, { red: string; white: string }>> = {
  '4,6': { red: '┌', white: '┘' },
  '30,16': { red: '└', white: '┐' },
  '70,16': { red: '┘', white: '┌' },
};

export interface PacGameProps {
  /** Grid object or ASCII rows. */
  map: Grid | string[];
  /**
   * Render-only raw box-drawing wall art (─│┌┐└┘┼ + corridor chars), one row
   * per grid row. When provided and grid-sized, walls render as these glyphs
   * edge-midpoint→edge-midpoint across each cell (zero corner gaps); when
   * absent (or size-mismatched, e.g. generated maps) the inset-outline
   * fallback renders. Never read by core logic.
   */
  visualLines?: string[];
  /** Seed for the deterministic engine (future: maze generation mode). */
  seed?: number;
  /** Flanker lookahead tiles (4–6). */
  lookahead?: number;
  /** Penalty cost on pursuer-claimed tiles. */
  penaltyCost?: number;
  /** Ghost speed as a fraction of Pac's speed (Pac = 0.5 cells/tick; 0.85–0.90 verdict range). */
  ghostSpeed?: number;
  /** Draw the AI path overlays (solid red pursuer / dashed amber flanker + target). */
  showOverlays?: boolean;
  /** Called after every engine tick. */
  onStateChange?: (state: EngineState) => void;
  className?: string;
}

const KEY_DIRS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};

interface RenderRefs {
  pacPrev: { x: number; y: number };
  ghostPrev: { x: number; y: number }[];
  lastTickAt: number;
}

/**
 * `<PacGame map={...} />` — embeddable Canvas-2D Pac-Man on the mazepac
 * sub-cell lattice engine (75×23 logical grid → 150×46 sub-cells, 1-sub-cell
 * steps = 0.5 logical tiles): smooth interpolated movement, chomp animation,
 * keyboard + swipe + d-pad input, toggleable AI path overlays, HUD, and
 * `prefers-reduced-motion` support (snapped movement, no chomp/blink).
 */
export function PacGame(props: PacGameProps): JSX.Element {
  const grid = useMemo(() => normalizeMap(props.map), [props.map]);
  // Raw box-drawing wall art: used only when it matches the grid dims.
  const visual = useMemo(() => {
    const v = props.visualLines;
    if (!v || v.length !== grid.height) return null;
    return v.every((r) => r.length === grid.width) ? v : null;
  }, [props.visualLines, grid]);
  const sprites = useMemo(() => createSpriteBundle(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const refsRef = useRef<RenderRefs>({
    pacPrev: { x: 0, y: 0 },
    ghostPrev: [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
    lastTickAt: 0,
  });
  const [hud, setHud] = useState<EngineState | null>(null);
  const [imagesReady, setImagesReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const imagesRef = useRef(new Map<SpriteKey, HTMLImageElement>());

  // Sprite images (data-URIs, no network).
  useEffect(() => {
    const keys: SpriteKey[] = [
      'pac',
      'pac-right',
      'pac-left',
      'blinky-right',
      'blinky-left',
      'vulnerable',
    ];
    let pending = keys.length;
    setImagesReady(false);
    for (const key of keys) {
      const img = new Image();
      img.onload = img.onerror = () => {
        pending--;
        if (pending === 0) setImagesReady(true);
      };
      img.src = sprites.get(key);
      imagesRef.current.set(key, img);
    }
  }, [sprites]);

  // Reduced-motion preference.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Engine + fixed-timestep loop.
  useEffect(() => {
    const engine = createEngine({
      grid,
      lookahead: props.lookahead,
      penaltyCost: props.penaltyCost,
      ghostSpeed: props.ghostSpeed,
    });
    engineRef.current = engine;
    const first = engine.snapshot;
    refsRef.current.pacPrev = { ...first.pac.pos };
    refsRef.current.ghostPrev = first.ghosts.map((g) => ({ ...g.pos }));
    refsRef.current.lastTickAt = performance.now();
    setHud(first);

    const timer = window.setInterval(() => {
      const s = engine.snapshot;
      refsRef.current.pacPrev = { ...s.pac.pos };
      refsRef.current.ghostPrev = s.ghosts.map((g) => ({ ...g.pos }));
      engine.step();
      refsRef.current.lastTickAt = performance.now();
      const next = engine.snapshot;
      setHud(next);
      props.onStateChange?.(next);
      if (next.caught || next.cleared) window.clearInterval(timer);
    }, TICK_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, props.lookahead, props.penaltyCost, props.ghostSpeed, runKey, imagesReady]);

  // Input: keyboard + swipe + d-pad.
  const steer = useCallback((dir: Direction) => {
    engineRef.current?.setPacDirection(dir);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEY_DIRS[e.key];
      if (!dir) return;
      e.preventDefault();
      steer(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steer]);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = useCallback((e: ReactTouchEvent) => {
    const t = e.touches[0];
    if (t) touchStart.current = { x: t.clientX, y: t.clientY };
  }, []);
  const onTouchEnd = useCallback(
    (e: ReactTouchEvent) => {
      const start = touchStart.current;
      const t = e.changedTouches[0];
      touchStart.current = null;
      if (!start || !t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    },
    [steer],
  );

  // Render loop.
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const engine = engineRef.current;
      if (!canvas || !engine) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const state = engine.snapshot;
      const refs = refsRef.current;
      const alpha = reducedMotion
        ? 1
        : Math.min(1, (performance.now() - refs.lastTickAt) / TICK_MS);

      const W = grid.width * TILE_PX;
      const H = grid.height * TILE_PX;
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;

      // Board.
      ctx.fillStyle = '#050510';
      ctx.fillRect(0, 0, W, H);
      // Walls. When the map provides visualLines (raw box-drawing art), each
      // glyph is stroked edge-midpoint→edge-midpoint across its TILE_PX cell —
      // corners are quadratic curves through the cell centre, so adjoining
      // cells meet with zero gaps. Otherwise the inset rounded OUTLINE strokes
      // (classic Pac-Man) render as fallback; hollow pockets stay dark
      // background. Purely visual — geometry, pellets and pathfinding untouched.
      {
        const T = TILE_PX;
        ctx.lineWidth = WALL_LINE_WIDTH;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Two colour passes over the SAME geometry: base walls (#ffffff), then
        // accent lettering tiles (#ff0000). Dual-corner cells are drawn in
        // BOTH passes — each pass strokes the corner half it owns — glyph pass
        // only (visual !== null); the outline fallback has no corner geometry,
        // there the split stays a plain per-tile colouring.
        const twoPass = (draw: (x: number, y: number, px: number, py: number, accent: boolean) => void): void => {
          for (const accent of [false, true]) {
            ctx.strokeStyle = accent ? WALL_ACCENT_STROKE : WALL_STROKE;
            ctx.beginPath();
            for (let y = 0; y < grid.height; y++) {
              for (let x = 0; x < grid.width; x++) {
                const key = `${x},${y}`;
                const isAccent = WALL_ACCENT_TILES.has(key);
                const dual = visual !== null && WALL_DUAL_CORNERS[key] !== undefined;
                if (accent ? !isAccent : isAccent && !dual) continue;
                draw(x, y, x * T, y * T, accent);
              }
            }
            ctx.stroke();
          }
        };
        if (visual) {
          // One rounded corner: edge-midpoint → edge-midpoint quadratic
          // through the cell centre (same geometry as the ┌┐└┘ glyphs).
          const strokeCorner = (g: string, px: number, py: number): void => {
            const ccx = px + T / 2;
            const ccy = py + T / 2;
            switch (g) {
              case '┌':
                ctx.moveTo(ccx, py + T);
                ctx.quadraticCurveTo(ccx, ccy, px + T, ccy);
                break;
              case '┐':
                ctx.moveTo(px, ccy);
                ctx.quadraticCurveTo(ccx, ccy, ccx, py + T);
                break;
              case '└':
                ctx.moveTo(ccx, py);
                ctx.quadraticCurveTo(ccx, ccy, px + T, ccy);
                break;
              case '┘':
                ctx.moveTo(px, ccy);
                ctx.quadraticCurveTo(ccx, ccy, ccx, py);
                break;
            }
          };
          twoPass((x, y, px, py, accent) => {
            const ch = visual[y]![x]!;
            const dual = WALL_DUAL_CORNERS[`${x},${y}`];
            if (ch === '┼' && dual) {
              // Two separate rounded corners back-to-back: this pass strokes
              // exactly ONE of them (accent = red letter corner, base = white
              // maze corner) — never the full ┼ cross.
              strokeCorner(accent ? dual.red : dual.white, px, py);
              return;
            }
            const cx = px + T / 2;
            const cy = py + T / 2;
            switch (ch) {
              case '─':
                ctx.moveTo(px, cy);
                ctx.lineTo(px + T, cy);
                break;
              case '│':
                ctx.moveTo(cx, py);
                ctx.lineTo(cx, py + T);
                break;
              case '┌':
              case '┐':
              case '└':
              case '┘':
                strokeCorner(ch, px, py);
                break;
              case '┼':
                ctx.moveTo(px, cy);
                ctx.lineTo(px + T, cy);
                ctx.moveTo(cx, py);
                ctx.lineTo(cx, py + T);
                break;
            }
          });
        } else {
          const ins = WALL_INSET_FRAC * T;
          const openAt = (x: number, y: number): boolean =>
            x >= 0 &&
            y >= 0 &&
            x < grid.width &&
            y < grid.height &&
            grid.tiles[y * grid.width + x] !== 'wall';
          twoPass((x, y, px, py) => {
            if (grid.tiles[y * grid.width + x] !== 'wall') return;
            const up = openAt(x, y - 1);
            const right = openAt(x + 1, y);
            const down = openAt(x, y + 1);
            const left = openAt(x - 1, y);
            if (up) {
              ctx.moveTo(px + (left ? ins : 0), py + ins);
              ctx.lineTo(px + T - (right ? ins : 0), py + ins);
            }
            if (right) {
              ctx.moveTo(px + T - ins, py + (up ? ins : 0));
              ctx.lineTo(px + T - ins, py + T - (down ? ins : 0));
            }
            if (down) {
              ctx.moveTo(px + (left ? ins : 0), py + T - ins);
              ctx.lineTo(px + T - (right ? ins : 0), py + T - ins);
            }
            if (left) {
              ctx.moveTo(px + ins, py + (up ? ins : 0));
              ctx.lineTo(px + ins, py + T - (down ? ins : 0));
            }
          });
        }
      }

      // Pellets (addendum 3: one per open corridor tile; rendered at the OLD
      // TILE CENTER = the 4 sub-cells' meeting point = corridor centerline;
      // power pellets bigger, balanced corners).
      for (const p of engine.pellets) {
        ctx.fillStyle = PELLET_FILL;
        ctx.beginPath();
        ctx.arc(
          (p.x + 1) * SUBCELL_PX,
          (p.y + 1) * SUBCELL_PX,
          p.power ? TILE_PX * 0.31 : TILE_PX * 0.14,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // AI overlays (toggleable): pursuer solid red, flanker dashed amber + target.
      if (props.showOverlays) {
        const center = (p: Position): [number, number] => [
          (p.x + 0.5) * TILE_PX,
          (p.y + 0.5) * TILE_PX,
        ];
        const pursuer = state.ghosts[0];
        const flanker = state.ghosts[1];
        if (pursuer && pursuer.path.length > 1) {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
          ctx.lineWidth = 2;
          ctx.setLineDash([]);
          ctx.beginPath();
          pursuer.path.forEach((p, i) => {
            const [cx, cy] = center(p);
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          });
          ctx.stroke();
        }
        if (flanker && flanker.path.length > 1) {
          ctx.strokeStyle = 'rgba(255, 180, 40, 0.65)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          flanker.path.forEach((p, i) => {
            const [cx, cy] = center(p);
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          // Target marker: the flanker's lookahead tile.
          const target = lookaheadTarget(
            grid,
            cellOf(state.pac.pos),
            state.pac.dir,
            props.lookahead ?? 5,
          );
          const [tx, ty] = center(target);
          ctx.strokeStyle = 'rgba(255, 180, 40, 0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(tx, ty, TILE_PX * 0.45, 0, Math.PI * 2);
          ctx.moveTo(tx - TILE_PX / 2, ty);
          ctx.lineTo(tx + TILE_PX / 2, ty);
          ctx.moveTo(tx, ty - TILE_PX / 2);
          ctx.lineTo(tx, ty + TILE_PX / 2);
          ctx.stroke();
        }
      }

      const lerp = (a: number, b: number): number => {
        // Wrap jump (|Δ| > 1 tile = 2 sub-cells): snap instead of sliding across the board.
        if (Math.abs(b - a) > SUBCELLS_PER_TILE) return b;
        return a + (b - a) * alpha;
      };

      // Ghosts.
      const vulnerable = state.powerTicksLeft > 0;
      const blink = !reducedMotion && vulnerable && state.powerTicksLeft < 12 && state.tick % 4 < 2;
      state.ghosts.forEach((g, i) => {
        const prev = refs.ghostPrev[i] ?? g.pos;
        const x = lerp(prev.x, g.pos.x) * SUBCELL_PX;
        const y = lerp(prev.y, g.pos.y) * SUBCELL_PX;
        const key: SpriteKey =
          vulnerable && !blink
            ? 'vulnerable'
            : g.dir === 'left'
              ? 'blinky-left'
              : 'blinky-right';
        const img = imagesRef.current.get(key);
        if (img) {
          const gs = SPRITE_SCALE * TILE_PX;
          ctx.drawImage(img, x + (TILE_PX - gs) / 2, y + (TILE_PX - gs) / 2, gs, gs);
        }
      });

      // Pac (chomp alternates the mouthed sprite with the closed circle).
      {
        const x = lerp(refs.pacPrev.x, state.pac.pos.x) * SUBCELL_PX;
        const y = lerp(refs.pacPrev.y, state.pac.pos.y) * SUBCELL_PX;
        const chompOpen = !reducedMotion && Math.floor(state.tick / 2) % 2 === 0;
        const facing: Direction = state.pac.dir;
        const key: SpriteKey =
          chompOpen && facing === 'left'
            ? 'pac-left'
            : chompOpen
              ? 'pac-right'
              : 'pac';
        const img = imagesRef.current.get(key);
        if (img) {
          const ps = SPRITE_SCALE * TILE_PX;
          if (facing === 'up' || facing === 'down') {
            ctx.save();
            ctx.translate(x + TILE_PX / 2, y + TILE_PX / 2);
            ctx.rotate(facing === 'up' ? -Math.PI / 2 : Math.PI / 2);
            ctx.drawImage(imagesRef.current.get('pac-right') ?? img, -ps / 2, -ps / 2, ps, ps);
            ctx.restore();
          } else {
            ctx.drawImage(img, x + (TILE_PX - ps) / 2, y + (TILE_PX - ps) / 2, ps, ps);
          }
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [grid, visual, props.showOverlays, props.lookahead, reducedMotion, imagesReady]);

  const pelletsLeft = hud ? hud.totalPellets - hud.pelletsEaten : 0;
  const over = hud?.caught || hud?.cleared;
  const imgStyle: CSSProperties = {
    width: '100%',
    height: 'auto',
    display: 'block',
    imageRendering: 'auto',
    touchAction: 'none',
  };

  return (
    <div className={props.className} data-mazepac="pacgame">
      <div
        style={{
          display: 'flex',
          gap: '1rem',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontFamily: 'monospace',
          fontSize: 13,
          padding: '0.25rem 0',
          flexWrap: 'wrap',
        }}
      >
        <span>score {hud?.score ?? 0}</span>
        <span>pellets {pelletsLeft}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          power
          <span
            style={{
              display: 'inline-block',
              width: 72,
              height: 8,
              background: '#222',
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                display: 'block',
                height: '100%',
                width: `${hud ? (hud.powerTicksLeft / POWER_TICKS) * 100 : 0}%`,
                background: '#7f7fff',
              }}
            />
          </span>
        </span>
        {over && (
          <button type="button" onClick={() => setRunKey((k) => k + 1)}>
            {hud?.cleared ? 'you win — restart' : 'caught — restart'}
          </button>
        )}
      </div>
      <div style={{ position: 'relative' }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <canvas ref={canvasRef} style={imgStyle} aria-label="mazepac game board" />
        {over && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(0,0,0,0.55)',
              color: '#fff',
              fontFamily: 'monospace',
              fontSize: 20,
            }}
          >
            {hud?.cleared ? 'CLEARED!' : 'CAUGHT!'}
          </div>
        )}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 44px)',
          gap: 4,
          marginTop: 8,
          userSelect: 'none',
        }}
      >
        <span />
        <DpadButton label="↑" onPress={() => steer('up')} />
        <span />
        <DpadButton label="←" onPress={() => steer('left')} />
        <DpadButton label="↓" onPress={() => steer('down')} />
        <DpadButton label="→" onPress={() => steer('right')} />
      </div>
    </div>
  );
}

function DpadButton(props: { label: string; onPress: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onPointerDown={props.onPress}
      style={{
        height: 44,
        fontSize: 18,
        background: '#1c1c2e',
        color: '#e8e8f0',
        border: '1px solid #333',
        borderRadius: 6,
        cursor: 'pointer',
        touchAction: 'none',
      }}
      aria-label={`move ${props.label}`}
    >
      {props.label}
    </button>
  );
}