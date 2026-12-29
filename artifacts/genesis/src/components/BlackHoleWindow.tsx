import { useRef, useEffect } from "react";
import { useGameState } from "../hooks/useGameState";
import { isSupermassive, accretionDiskFraction, FEED_ENERGY_COST_EV } from "../lib/blackHole";

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

// Internal pixel-canvas resolution — upscaled via CSS for a chunky pixel-art look.
const PIXEL_RES = 64;

export function BlackHoleWindow() {
  const blackHole = useGameState(s => s.blackHole);
  const unfedSystemsCount = useGameState(s => s.unfedSystemsCount);
  const completedSystemsCount = useGameState(s => s.completedSystemsCount);
  const energy = useGameState(s => s.energy);
  const feedBlackHoleEnergy = useGameState(s => s.feedBlackHoleEnergy);
  const feedBlackHoleSystem = useGameState(s => s.feedBlackHoleSystem);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const supermassive = isSupermassive(blackHole);
  const diskFraction = accretionDiskFraction(blackHole);
  const canFeedAtAll = completedSystemsCount >= 1;
  const canFeedEnergy = canFeedAtAll && energy >= FEED_ENERGY_COST_EV;
  const canFeedSystem = canFeedAtAll && unfedSystemsCount >= 1;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, PIXEL_RES, PIXEL_RES);
    const cx = PIXEL_RES / 2, cy = PIXEL_RES / 2;

    const diskRadius = 6 + diskFraction * 20;
    const diskAlpha = 0.25 + diskFraction * 0.5;
    ctx.fillStyle = `rgba(255,170,80,${diskAlpha})`;
    ctx.beginPath();
    ctx.arc(cx, cy, diskRadius, 0, Math.PI * 2);
    ctx.fill();

    const coreRadius = 3 + Math.min(6, blackHole.massKg > 0 ? Math.log10(blackHole.massKg + 1) / 6 : 0);
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    ctx.fill();
  }, [blackHole.massKg, diskFraction]);

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        data-testid="blackhole-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS }}
        className="relative overflow-hidden bg-black border border-white/10 flex items-center justify-center"
      >
        <canvas
          ref={canvasRef}
          width={PIXEL_RES}
          height={PIXEL_RES}
          style={{ width: 220, height: 220, imageRendering: "pixelated" }}
        />
        <div className="absolute top-3 left-3 font-mono text-xs text-muted-foreground">
          Mass: {blackHole.massKg.toExponential(2)} kg
        </div>
        {supermassive && (
          <div className="absolute top-3 right-3 font-mono text-xs text-accent uppercase tracking-widest">
            Supermassive
          </div>
        )}
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          BLACK HOLE CHAMBER
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-1 w-full items-center">
        <button
          onClick={feedBlackHoleEnergy}
          disabled={!canFeedEnergy}
          data-testid="button-feed-energy"
          className={`px-3 py-1.5 rounded-md font-mono text-xs font-bold border ${
            canFeedEnergy ? "bg-primary/20 text-primary border-primary/30 hover:bg-primary/30" : "bg-muted text-muted-foreground border-border cursor-not-allowed"
          }`}
        >
          Feed Energy ({FEED_ENERGY_COST_EV.toExponential(0)} eV)
        </button>
        <button
          onClick={feedBlackHoleSystem}
          disabled={!canFeedSystem}
          data-testid="button-feed-system"
          className={`px-3 py-1.5 rounded-md font-mono text-xs font-bold border ${
            canFeedSystem ? "bg-accent/20 text-accent border-accent/30 hover:bg-accent/30" : "bg-muted text-muted-foreground border-border cursor-not-allowed"
          }`}
        >
          Feed System ({unfedSystemsCount} available)
        </button>
        {!canFeedAtAll && (
          <span className="font-mono text-xs text-muted-foreground">
            Complete a solar system to begin feeding.
          </span>
        )}
      </div>
    </div>
  );
}
