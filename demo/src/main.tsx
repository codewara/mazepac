import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CODEWARA_MAP, validateGrid } from 'mazepac/maps';
import { PacGame } from 'mazepac/ui';

function App() {
  const [penaltyCost, setPenaltyCost] = useState(8);
  const [lookahead, setLookahead] = useState(5);
  const [ghostSpeed, setGhostSpeed] = useState(0.875);
  const [showOverlays, setShowOverlays] = useState(true);

  const report = useMemo(() => validateGrid(CODEWARA_MAP.grid), []);

  return (
    <>
      <div id="controls">
        <label>
          penaltyCost
          <input
            type="range"
            min={0}
            max={20}
            step={1}
            value={penaltyCost}
            onChange={(e) => setPenaltyCost(Number(e.target.value))}
          />
          <b>{penaltyCost}</b>
        </label>
        <label>
          lookahead
          <input
            type="range"
            min={4}
            max={6}
            step={1}
            value={lookahead}
            onChange={(e) => setLookahead(Number(e.target.value))}
          />
          <b>{lookahead}</b>
        </label>
        <label>
          ghostSpeed
          <input
            type="range"
            min={0.5}
            max={1}
            step={0.025}
            value={ghostSpeed}
            onChange={(e) => setGhostSpeed(Number(e.target.value))}
          />
          <b>{ghostSpeed.toFixed(3)}</b>
        </label>
        <label>
          overlays
          <input
            type="checkbox"
            checked={showOverlays}
            onChange={(e) => setShowOverlays(e.target.checked)}
          />
        </label>
        <button type="button" onClick={() => setGhostSpeed((s) => (s === 1 ? 0.875 : 1))}>
          toggle ghost speed 0.875 ↔ 1
        </button>
      </div>
      <PacGame
        map={CODEWARA_MAP.grid}
        visualLines={CODEWARA_MAP.visualLines}
        lookahead={lookahead}
        penaltyCost={penaltyCost}
        ghostSpeed={ghostSpeed}
        showOverlays={showOverlays}
      />
      <p style={{ color: '#9aa', fontSize: 12 }}>
        keys: arrows / WASD · swipe or d-pad on touch · overlays:{' '}
        <span style={{ color: '#ff6666' }}>solid red = pursuer</span>,{' '}
        <span style={{ color: '#ffb428' }}>dashed amber + marker = flanker</span>
      </p>
    </>
  );
}

const status = document.getElementById('status');
if (status) {
  const report = validateGrid(CODEWARA_MAP.grid);
  status.textContent =
    `validator: ${report.ok ? 'OK' : 'FAILED'} · ` +
    `unreachable ${report.unreachable.length} · ` +
    `dead ends (warnings) ${report.deadEnds.map((p) => `(${p.x},${p.y})`).join(' ')}`;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);