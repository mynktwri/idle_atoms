import { useGameState } from "../hooks/useGameState";
import { MAX_PLANET_MASS_JUPITER, type SpectralClass } from "../lib/solarSystem";

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

// Relative star render radius by class (hotter/more massive = bigger), PLACEHOLDER scale.
const STAR_RADIUS_PX: Record<SpectralClass, number> = {
  O: 34, B: 30, A: 26, F: 22, G: 20, K: 17, M: 14,
};
const STAR_COLOR_HEX: Record<SpectralClass, string> = {
  O: "#9bb0ff", B: "#aabfff", A: "#cad7ff", F: "#f8f7ff", G: "#fff4ea", K: "#ffd2a1", M: "#ffb56c",
};

function planetRadiusPx(massJupiter: number): number {
  return 4 + 10 * Math.cbrt(Math.max(0.01, massJupiter) / MAX_PLANET_MASS_JUPITER);
}

export function SolarProgressWindow() {
  const currentSystem = useGameState(s => s.currentSystem);
  const completedSystemsSummary = useGameState(s => s.completedSystemsSummary);

  const laneY = WINDOW_HEIGHT / 2;
  const startX = 60;
  const spacing = (WINDOW_WIDTH - startX - 60) / Math.max(1, currentSystem.requiredPlanets);
  const ignited = currentSystem.star !== null && currentSystem.spectralClass !== null;
  const starR = ignited ? STAR_RADIUS_PX[currentSystem.spectralClass!] : 0;
  const starColor = ignited ? STAR_COLOR_HEX[currentSystem.spectralClass!] : "#333";

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        data-testid="solar-progress-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS }}
        className="relative overflow-hidden bg-black border border-white/10"
      >
        {ignited ? (
          <svg width={WINDOW_WIDTH} height={WINDOW_HEIGHT} className="absolute inset-0">
            <circle cx={startX} cy={laneY} r={starR} fill={starColor} opacity={0.9} />
            <circle cx={startX} cy={laneY} r={starR * 1.6} fill={starColor} opacity={0.15} />
            {currentSystem.planets.map((p, i) => (
              <circle
                key={p.id}
                cx={startX + spacing * (i + 1)}
                cy={laneY}
                r={planetRadiusPx(p.massJupiter)}
                fill={p.stage === "cleared" ? "#66ffcc" : "#7799ff"}
                opacity={p.stage === "seed" ? 0.35 : 1}
              />
            ))}
            {currentSystem.smallBodies.map((b, i) => (
              <circle
                key={b.id}
                cx={startX + 20 + (i * 13) % (WINDOW_WIDTH - startX - 40)}
                cy={laneY + 60 + ((i * 37) % 40) - 20}
                r={2}
                fill="#888"
                opacity={0.6}
              />
            ))}
          </svg>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-muted-foreground uppercase tracking-widest">
            Awaiting ignition in the Stellar Forge
          </div>
        )}
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          PROGRESS WINDOW{ignited ? ` — ${currentSystem.spectralClass}-TYPE` : ""}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-1 w-full" data-testid="completed-systems-strip">
        {completedSystemsSummary.map(s => (
          <div key={s.id} className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/50 bg-card/50 font-mono text-xs">
            <span className="text-muted-foreground uppercase">{s.spectralClass}</span>
            <span className="font-semibold">{s.planetCount}p</span>
          </div>
        ))}
      </div>
    </div>
  );
}
