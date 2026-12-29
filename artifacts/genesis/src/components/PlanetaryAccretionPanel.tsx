import { useRef, useEffect, useCallback } from "react";
import { useGameState, SEED_PLANET_MATTER_COST, FEED_BURST_MATTER_COST } from "../hooks/useGameState";

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

// Particle animation tuning
const PARTICLE_SPAWN_INTERVAL_SEC = 0.15;
const PARTICLE_DRIFT_FACTOR = 0.8;
const PARTICLE_FADE_RATE = 0.5;

interface DriftParticle { x: number; y: number; targetX: number; targetY: number; life: number }

export function PlanetaryAccretionPanel() {
  const currentSystem = useGameState(s => s.currentSystem);
  const matter = useGameState(s => s.matter);
  const seedPlanet = useGameState(s => s.seedPlanet);
  const feedBody = useGameState(s => s.feedBody);
  const ignited = currentSystem.star !== null;

  const mountRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<DriftParticle[]>([]);
  const rafRef = useRef(0);
  const prevTRef = useRef(0);
  const spawnAccumRef = useRef(0);
  const growingCountRef = useRef(0);
  growingCountRef.current = currentSystem.planets.filter(p => p.stage !== "cleared").length;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    mount.appendChild(canvas);
    const dpr = window.devicePixelRatio;
    canvas.width = WINDOW_WIDTH * dpr;
    canvas.height = WINDOW_HEIGHT * dpr;

    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);
      if (prevTRef.current === 0) { prevTRef.current = now; return; }
      const dt = Math.min((now - prevTRef.current) / 1000, 0.033);
      prevTRef.current = now;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      spawnAccumRef.current += dt;
      if (spawnAccumRef.current > PARTICLE_SPAWN_INTERVAL_SEC && growingCountRef.current > 0) {
        spawnAccumRef.current = 0;
        particlesRef.current.push({
          x: Math.random() * WINDOW_WIDTH,
          y: 0,
          targetX: WINDOW_WIDTH / 2,
          targetY: WINDOW_HEIGHT / 2,
          life: 1,
        });
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += (p.targetX - p.x) * dt * PARTICLE_DRIFT_FACTOR;
        p.y += (p.targetY - p.y) * dt * PARTICLE_DRIFT_FACTOR;
        p.life -= dt * PARTICLE_FADE_RATE;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(102,255,204,${p.life})`;
        ctx.beginPath();
        ctx.arc(p.x * dpr, p.y * dpr, 2 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      if (mount.contains(canvas)) mount.removeChild(canvas);
    };
  }, []);

  const handleSeed = useCallback(() => seedPlanet(), [seedPlanet]);

  const canSeed = ignited && matter >= SEED_PLANET_MATTER_COST && currentSystem.planets.length < currentSystem.requiredPlanets;

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        ref={mountRef}
        data-testid="solar-creation-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS }}
        className="relative overflow-hidden bg-black border border-white/10"
      >
        {!ignited && (
          <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-muted-foreground uppercase tracking-widest">
            Ignite a star in the Stellar Forge first
          </div>
        )}
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          PLANETS{ignited ? ` — ${currentSystem.planets.length}/${currentSystem.requiredPlanets}` : ""}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-1 w-full items-center">
        <button
          onClick={handleSeed}
          disabled={!canSeed}
          data-testid="button-seed-planet"
          className={`px-3 py-1.5 rounded-md font-mono text-xs font-bold border ${
            canSeed ? "bg-primary/20 text-primary border-primary/30 hover:bg-primary/30" : "bg-muted text-muted-foreground border-border cursor-not-allowed"
          }`}
        >
          Seed Planet ({SEED_PLANET_MATTER_COST} matter)
        </button>
        {currentSystem.planets.map(p => (
          <button
            key={p.id}
            onClick={() => feedBody(p.id)}
            disabled={matter < FEED_BURST_MATTER_COST || p.stage === "cleared"}
            data-testid={`button-feed-${p.id}`}
            className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/50 bg-card/50 font-mono text-xs disabled:opacity-50"
          >
            <span className="text-muted-foreground uppercase">{p.stage}</span>
            <span className="font-semibold">{(p.massJupiter).toFixed(2)} MJ</span>
          </button>
        ))}
      </div>
    </div>
  );
}
