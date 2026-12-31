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
export const WALL_STROKE = '#e5e5e5';
/**
 * Pellet fill (user addendum): `#ffff00` yellow for BOTH regular `.` and
 * power `o` pellets — power pellets keep their existing size-based visual
 * distinction (0.31 vs 0.14 × tile radius), colour is identical.
 */
export const PELLET_FILL = '#ffff00';
/**
 * Per-tile wall stroke color hook — metadata-only, geometry untouched. Coords
 * `"x,y"` of wall tiles whose strokes render in WALL_ACCENT_STROKE instead of
 * WALL_STROKE. EMPTY today: the line-art inspection found no letter-forming
 * walls in the current map (both centerline + outline renders checked). The
 * user's per-wall-type assets milestone (and any future lettering) slots in
 * here with zero renderer changes.
 */
export const WALL_ACCENT_TILES: ReadonlySet<string> = new Set();
export const WALL_ACCENT_STROKE = '#ef4444';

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
        // Two colour passes over the SAME geometry: regular walls, then any
        // accent tiles. With WALL_ACCENT_TILES empty the accent pass strokes
        // nothing — zero visual change until assets land.
        const twoPass = (draw: (x: number, y: number, px: number, py: number) => void): void => {
          for (const accent of [false, true]) {
            ctx.strokeStyle = accent ? WALL_ACCENT_STROKE : WALL_STROKE;
            ctx.beginPath();
            for (let y = 0; y < grid.height; y++) {
              for (let x = 0; x < grid.width; x++) {
                if (WALL_ACCENT_TILES.has(`${x},${y}`) !== accent) continue;
                draw(x, y, x * T, y * T);
              }
            }
            ctx.stroke();
          }
        };
        if (visual) {
          twoPass((_x, _y, px, py) => {
            const ch = visual[_y]![_x]!;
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
                ctx.moveTo(cx, py + T);
                ctx.quadraticCurveTo(cx, cy, px + T, cy);
                break;
              case '┐':
                ctx.moveTo(px, cy);
                ctx.quadraticCurveTo(cx, cy, cx, py + T);
                break;
              case '└':
                ctx.moveTo(cx, py);
                ctx.quadraticCurveTo(cx, cy, px + T, cy);
                break;
              case '┘':
                ctx.moveTo(px, cy);
                ctx.quadraticCurveTo(cx, cy, cx, py);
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