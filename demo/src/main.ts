import {
  createEngine,
  type Direction,
  type Engine,
  type Grid,
  type Position,
} from 'mazepac/core';
import { generateMaze, parseAscii, validateGrid } from 'mazepac/maps';

/** Hand-built sample maze with a warp-tunnel row (row 5). */
const SAMPLE_MAZE = [
  '#############',
  '#P....#....G#',
  '#.###.#.###.#',
  '#.#..G..#...#',
  '#.#.#####.#.#',
  '#=..........=',
  '#############',
];

const TILE = 22;
const SVG_NS = 'http://www.w3.org/2000/svg';

interface Controls {
  mode: HTMLSelectElement;
  seed: HTMLInputElement;
  lookahead: HTMLInputElement;
  penaltyCost: HTMLInputElement;
  ghostSpeed: HTMLInputElement;
}

let engine: Engine | null = null;
let grid: Grid | null = null;
let running = false;
let timer: number | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K];
function el(tag: string): HTMLElement {
  return document.createElement(tag);
}

function buildControls(): Controls {
  const box = document.getElementById('controls')!;
  const mk = (label: string, input: HTMLElement) => {
    const l = el('label');
    l.append(document.createTextNode(label), input);
    box.append(l);
    return input;
  };

  const mode = el('select') as HTMLSelectElement;
  mode.innerHTML = '<option value="sample">sample maze</option><option value="seed">seeded maze</option>';
  const seed = el('input') as HTMLInputElement;
  seed.type = 'number';
  seed.value = '42';
  const lookahead = el('input') as HTMLInputElement;
  lookahead.type = 'number';
  lookahead.min = '4';
  lookahead.max = '6';
  lookahead.value = '5';
  const penaltyCost = el('input') as HTMLInputElement;
  penaltyCost.type = 'number';
  penaltyCost.value = '8';
  const ghostSpeed = el('input') as HTMLInputElement;
  ghostSpeed.type = 'number';
  ghostSpeed.min = '1';
  ghostSpeed.value = '1';

  const reset = el('button');
  reset.textContent = 'reset';
  const step = el('button');
  step.textContent = 'step';
  const run = el('button');
  run.textContent = 'run';

  box.append(reset, step, run);
  reset.onclick = () => rebuild();
  step.onclick = () => {
    engine?.step();
    render();
  };
  run.onclick = () => {
    running = !running;
    run.textContent = running ? 'pause' : 'run';
    if (running) {
      timer = window.setInterval(() => {
        engine?.step();
        render();
        const s = engine?.snapshot;
        if (s && (s.caught || s.cleared)) {
          running = false;
          run.textContent = 'run';
          if (timer !== null) window.clearInterval(timer);
        }
      }, 120);
    } else if (timer !== null) {
      window.clearInterval(timer);
    }
  };

  for (const input of [mode, seed, lookahead, penaltyCost, ghostSpeed]) {
    input.addEventListener('change', () => rebuild());
  }

  return { mode, seed, lookahead, penaltyCost, ghostSpeed };
}

const controls = buildControls();

function rebuild(): void {
  stopLoop();
  const c = controls;
  grid = c.mode.value === 'seed' ? generateMaze(Number(c.seed.value) || 0) : parseAscii(SAMPLE_MAZE);
  const report = validateGrid(grid);
  engine = createEngine({
    grid,
    lookahead: Number(c.lookahead.value) || 5,
    penaltyCost: Number(c.penaltyCost.value) || 0,
    ghostSpeed: Number(c.ghostSpeed.value) || 1,
  });
  const status = document.getElementById('status')!;
  status.textContent =
    `validator: ok=${report.ok} unreachable=${report.unreachable.length} ` +
    `deadEnds=${report.deadEnds.length} warnings=[${report.warnings.join('; ')}]`;
  render();
}

function stopLoop(): void {
  running = false;
  if (timer !== null) window.clearInterval(timer);
  const runBtn = [...document.querySelectorAll('button')].find((b) =>
    ['run', 'pause'].includes(b.textContent ?? ''),
  );
  if (runBtn) runBtn.textContent = 'run';
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, tag);
}

function center(p: Position): [number, number] {
  return [p.x * TILE + TILE / 2, p.y * TILE + TILE / 2];
}

function pathPolyline(path: Position[], color: string): SVGElement {
  const pl = svgEl('polyline');
  const pts = path.map((p) => center(p).join(',')).join(' ');
  pl.setAttribute('points', pts);
  pl.setAttribute('fill', 'none');
  pl.setAttribute('stroke', color);
  pl.setAttribute('stroke-width', '3');
  pl.setAttribute('stroke-dasharray', '4 4');
  pl.setAttribute('opacity', '0.65');
  return pl;
}

function render(): void {
  if (!engine || !grid) return;
  const s = engine.snapshot;
  const board = document.getElementById('board')!;
  board.replaceChildren();

  const svg = svgEl('svg');
  svg.setAttribute('width', String(grid.width * TILE));
  svg.setAttribute('height', String(grid.height * TILE));

  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = grid.tiles[y * grid.width + x];
      if (t === 'wall') {
        const r = svgEl('rect');
        r.setAttribute('x', String(x * TILE));
        r.setAttribute('y', String(y * TILE));
        r.setAttribute('width', String(TILE));
        r.setAttribute('height', String(TILE));
        r.setAttribute('fill', '#1b1b2f');
        svg.append(r);
      } else if (t === 'pellet' || t === 'powerPellet') {
        const c = svgEl('circle');
        const [cx, cy] = center({ x, y });
        c.setAttribute('cx', String(cx));
        c.setAttribute('cy', String(cy));
        c.setAttribute('r', t === 'powerPellet' ? '6' : '2');
        c.setAttribute('fill', '#ffd9a0');
        svg.append(c);
      } else if (t === 'tunnel') {
        const r = svgEl('rect');
        r.setAttribute('x', String(x * TILE));
        r.setAttribute('y', String(y * TILE));
        r.setAttribute('width', String(TILE));
        r.setAttribute('height', String(TILE));
        r.setAttribute('fill', '#101a2e');
        svg.append(r);
      }
    }
  }

  // Debug path overlays (pursuer red, flanker orange).
  for (const g of s.ghosts) {
    if (g.path.length > 1) {
      svg.append(pathPolyline(g.path, g.kind === 'pursuer' ? '#ff4757' : '#ffa502'));
    }
  }

  for (const g of s.ghosts) {
    const c = svgEl('circle');
    const [cx, cy] = center(g.pos);
    c.setAttribute('cx', String(cx));
    c.setAttribute('cy', String(cy));
    c.setAttribute('r', '8');
    c.setAttribute('fill', g.kind === 'pursuer' ? '#ff4757' : '#ffa502');
    svg.append(c);
  }

  const pac = svgEl('circle');
  const [px, py] = center(s.pac.pos);
  pac.setAttribute('cx', String(px));
  pac.setAttribute('cy', String(py));
  pac.setAttribute('r', '9');
  pac.setAttribute('fill', '#ffe600');
  svg.append(pac);

  board.append(svg);

  const status = document.getElementById('status')!;
  const prev = status.textContent?.split('\n')[0] ?? '';
  status.textContent =
    `${prev}\n` +
    `tick=${s.tick} pellets=${s.pelletsEaten}/${s.totalPellets} ` +
    `caught=${s.caught} cleared=${s.cleared} ` +
    `pursuerPath=${s.ghosts[0]?.path.length ?? 0} flankerPath=${s.ghosts[1]?.path.length ?? 0}`;
}

const KEY_DIRS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowRight: 'right',
  ArrowDown: 'down',
  ArrowLeft: 'left',
};

window.addEventListener('keydown', (e) => {
  const dir = KEY_DIRS[e.key];
  if (!dir || !engine) return;
  e.preventDefault();
  engine.setPacDirection(dir);
  engine.step();
  render();
});

rebuild();