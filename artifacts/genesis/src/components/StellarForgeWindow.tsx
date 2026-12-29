import { ClearChamberButton } from "./ClearChamberButton";
import { ReleaseToggleButton } from "./ReleaseToggleButton";
import { useRef, useEffect, useCallback, useState } from "react";
import { useGameState } from "../hooks/useGameState";
import { onSpawnAtom } from "../lib/atomSpawner";
import { SOLAR_MASS_KG } from "../lib/solarSystem";
import {
  applyCentralPull,
  applyForgeGravity,
  resolveCompression,
  decayHeatPool,
  computeCoreTemperatureK,
  glowIntensity,
  hasIgnited,
  snapshotIgnition,
  makeForgeAtom,
  FORGE_ATOM_RADIUS,
  CENTRAL_PULL_ACCEL,
  type ForgeAtom,
} from "../lib/stellarForgePhysics";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/**
 * The Stellar Forge, one tab of Tier 3's Creation Window. Player spawns
 * hydrogen atoms; a constant central pull plus capped pairwise gravity
 * (lib/stellarForgePhysics.ts) compresses them toward the center. Atoms glow
 * as core temperature climbs, and crossing the real ~1e7 K ignition
 * threshold freezes the sim into a locked, stable star.
 */

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

/**
 * Radius (px) of the synthesized "ignited star" sprite drawn once the forge
 * is locked, per solar mass of `star.finalMassKg`. Atom refs never persist
 * across reload (by design — see the render section below), but `star` does,
 * so deriving the sprite from it keeps the ignited render reload-safe.
 */
export const IGNITED_STAR_RENDER_SCALE = 6; // px per solar mass, tunable

const GRAVITY_MULT_MIN = 10;
const GRAVITY_MULT_MAX = 30;

// One-way membrane around the center of gravity: atoms inside can't leave,
// atoms outside can enter freely.
const CONTAINMENT_RADIUS = 90; // px, tunable
const CONTAINMENT_RESTITUTION = 0.65; // 0 = fully inelastic, 1 = perfectly elastic

function randomSpawnPoint(hw: number, hh: number): { x: number; y: number } {
  return {
    x: (Math.random() - 0.5) * (hw * 2 - FORGE_ATOM_RADIUS * 4),
    y: (Math.random() - 0.5) * (hh * 2 - FORGE_ATOM_RADIUS * 4),
  };
}

export function StellarForgeWindow() {
  const mountRef = useRef<HTMLDivElement>(null);
  const star = useGameState(s => s.currentSystem.star);
  const targetMassKg = useGameState(s => s.currentSystem.targetMassKg);
  const igniteCurrentSystem = useGameState(s => s.igniteCurrentSystem);
  const rerollForgeTarget = useGameState(s => s.rerollForgeTarget);
  const igniteCurrentSystemRef = useRef(igniteCurrentSystem);
  igniteCurrentSystemRef.current = igniteCurrentSystem;

  const atomsRef = useRef<ForgeAtom[]>([]);
  const heatPoolJRef = useRef(0);
  const halfWRef = useRef(280);
  const halfHRef = useRef(190);
  const rafRef = useRef(0);
  const prevTRef = useRef(0);
  const forgeLocked = star !== null;
  const lockedRef = useRef(forgeLocked);
  lockedRef.current = forgeLocked;
  // The rAF `tick` closure is set up once (see the mount effect's `[]` deps)
  // so it can't see later renders' `star` directly — mirror it into a ref,
  // same pattern as lockedRef/igniteCurrentSystemRef, so the ignited-star
  // sprite renders correctly even after a reload rehydrates `star` without
  // ever re-running the mount effect.
  const starRef = useRef(star);
  starRef.current = star;
  const [displayTempK, setDisplayTempK] = useState(0);
  const lastDisplayPushRef = useRef(0);
  const [atomCount, setAtomCount] = useState(0);

  // Gravity slider: 10x to 30x CENTRAL_PULL_ACCEL, read live by the rAF tick
  // loop via the ref (same pattern as lockedRef/starRef — the loop closure is
  // set up once and can't see later renders' state directly).
  const [gravityMultiplier, setGravityMultiplier] = useState(GRAVITY_MULT_MIN);
  const gravityMultiplierRef = useRef(gravityMultiplier);
  gravityMultiplierRef.current = gravityMultiplier;

  const spawnAtom = useCallback((x: number, y: number) => {
    if (lockedRef.current) return;
    atomsRef.current.push(makeForgeAtom(x, y));
    setAtomCount(c => c + 1);
  }, []);

  useEffect(() => onSpawnAtom("stellar", pos => {
    const p = pos ?? randomSpawnPoint(halfWRef.current, halfHRef.current);
    spawnAtom(p.x, p.y);
  }), [spawnAtom]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    mount.appendChild(canvas);

    const applySize = (w: number, h: number) => {
      halfWRef.current = w / 2; halfHRef.current = h / 2;
      const dpr = window.devicePixelRatio;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    };

    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      if (width > 0 && height > 0) applySize(width, height);
    });
    ro.observe(mount);
    applySize(mount.clientWidth || 560, mount.clientHeight || 380);

    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);
      if (prevTRef.current === 0) { prevTRef.current = now; return; }
      const dt = Math.min((now - prevTRef.current) / 1000, 0.033);
      prevTRef.current = now;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const hw = halfWRef.current, hh = halfHRef.current;
      const dpr = window.devicePixelRatio;
      const atoms = atomsRef.current;

      if (!lockedRef.current) {
        applyCentralPull(atoms, dt, CENTRAL_PULL_ACCEL * gravityMultiplierRef.current);
        applyForgeGravity(atoms, dt);

        const wasInside = atoms.map(a => Math.hypot(a.x, a.y) <= CONTAINMENT_RADIUS);

        for (const a of atoms) {
          a.x += a.vx * dt; a.y += a.vy * dt;
        }

        // Wall reflection
        for (const a of atoms) {
          if (a.x - FORGE_ATOM_RADIUS < -hw) { a.x = -hw + FORGE_ATOM_RADIUS; if (a.vx < 0) a.vx = -a.vx; }
          if (a.x + FORGE_ATOM_RADIUS > hw) { a.x = hw - FORGE_ATOM_RADIUS; if (a.vx > 0) a.vx = -a.vx; }
          if (a.y - FORGE_ATOM_RADIUS < -hh) { a.y = -hh + FORGE_ATOM_RADIUS; if (a.vy < 0) a.vy = -a.vy; }
          if (a.y + FORGE_ATOM_RADIUS > hh) { a.y = hh - FORGE_ATOM_RADIUS; if (a.vy > 0) a.vy = -a.vy; }
        }

        // Contact / compression
        let frameHeatJ = 0;
        for (let i = 0; i < atoms.length; i++) {
          for (let j = i + 1; j < atoms.length; j++) {
            const result = resolveCompression(atoms[i], atoms[j]);
            frameHeatJ += result.excessHeatJ;
          }
        }
        heatPoolJRef.current = decayHeatPool(heatPoolJRef.current, dt) + frameHeatJ;

        // Containment: atoms that started the frame inside the circle are
        // pushed back to the boundary and have outward velocity mostly absorbed (restitution below).
        for (let i = 0; i < atoms.length; i++) {
          if (!wasInside[i]) continue;
          const a = atoms[i];
          const dist = Math.hypot(a.x, a.y);
          if (dist <= CONTAINMENT_RADIUS) continue;
          const nx = a.x / dist, ny = a.y / dist;
          a.x = nx * CONTAINMENT_RADIUS; a.y = ny * CONTAINMENT_RADIUS;
          const vr = a.vx * nx + a.vy * ny;
          if (vr > 0) { a.vx -= (1 + CONTAINMENT_RESTITUTION) * vr * nx; a.vy -= (1 + CONTAINMENT_RESTITUTION) * vr * ny; }
        }

        const coreTemperatureK = computeCoreTemperatureK(atoms, heatPoolJRef.current);

        if (now - lastDisplayPushRef.current > 100) {
          lastDisplayPushRef.current = now;
          setDisplayTempK(coreTemperatureK);
        }

        if (atoms.length > 0 && hasIgnited(coreTemperatureK)) {
          const ignitedStar = snapshotIgnition(atoms, coreTemperatureK);
          igniteCurrentSystemRef.current(ignitedStar);
        }
      }

      // Render
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const glow = lockedRef.current ? 1 : glowIntensity(computeCoreTemperatureK(atoms, heatPoolJRef.current));

      const drawBody = (worldX: number, worldY: number, r: number, glowAmt: number) => {
        const sx = (worldX + hw) * dpr, sy = (hh - worldY) * dpr;

        if (glowAmt > 0) {
          const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3);
          gr.addColorStop(0, `rgba(255,180,80,${0.5 * glowAmt})`);
          gr.addColorStop(1, "rgba(255,180,80,0)");
          ctx.beginPath();
          ctx.arc(sx, sy, r * 3, 0, Math.PI * 2);
          ctx.fillStyle = gr;
          ctx.fill();
        }

        const coreColor = glowAmt > 0
          ? `rgb(${Math.round(120 + 135 * glowAmt)},${Math.round(160 - 60 * glowAmt)},${Math.round(255 - 175 * glowAmt)})`
          : "rgb(120,160,255)";
        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      };

      if (!lockedRef.current) {
        ctx.beginPath();
        ctx.arc(hw * dpr, hh * dpr, CONTAINMENT_RADIUS * dpr, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.lineWidth = 1.5 * dpr;
        ctx.stroke();
      }

      if (lockedRef.current) {
        // Atom refs are never persisted (no in-canvas physics state survives
        // reload), but `star` is — so on a fresh mount post-reload,
        // atomsRef.current is empty and iterating it would render nothing.
        // Synthesize a single static glowing body from the persisted star's
        // mass instead, per the spec's "static glowing star sprite".
        const s = starRef.current;
        if (s) {
          const solarMasses = s.finalMassKg / SOLAR_MASS_KG;
          const r = Math.max(FORGE_ATOM_RADIUS, solarMasses * IGNITED_STAR_RENDER_SCALE) * dpr;
          drawBody(0, 0, r, 1);
        }
      } else {
        for (const a of atomsRef.current) {
          drawBody(a.x, a.y, FORGE_ATOM_RADIUS * dpr, glow);
        }
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      if (mount.contains(canvas)) mount.removeChild(canvas);
    };
  }, []);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const mount = mountRef.current;
    if (!mount) return;
    const rect = mount.getBoundingClientRect();
    const wx = e.clientX - rect.left - rect.width / 2;
    const wy = -(e.clientY - rect.top - rect.height / 2);
    spawnAtom(wx, wy);
  }, [spawnAtom]);

  const clearAtoms = useCallback(() => {
    atomsRef.current = [];
    heatPoolJRef.current = 0;
    setDisplayTempK(0);
    setAtomCount(0);
  }, []);

  const handleConfirmNewStar = useCallback(() => {
    clearAtoms();
    rerollForgeTarget();
  }, [clearAtoms, rerollForgeTarget]);

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        ref={mountRef}
        onClick={handleClick}
        data-testid="stellar-forge-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS, flexShrink: 0 }}
        className="relative overflow-hidden bg-black cursor-crosshair border border-white/10"
      >
        <ClearChamberButton onClear={clearAtoms} />
        <ReleaseToggleButton chamber="stellar" />
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          STELLAR FORGE
        </div>

        {/* Gravity slider — live-scales CENTRAL_PULL_ACCEL from 10x to 30x. */}
        <div
          className="absolute top-1/2 right-3 -translate-y-1/2 z-10 flex flex-col items-center gap-2
                     bg-white/10 backdrop-blur-sm rounded-full py-3 px-1.5"
          onClick={e => e.stopPropagation()}
        >
          <span className="font-mono text-[9px] text-white/70 select-none">
            {gravityMultiplier.toFixed(1)}x
          </span>
          <input
            type="range"
            min={GRAVITY_MULT_MIN}
            max={GRAVITY_MULT_MAX}
            step={0.1}
            value={gravityMultiplier}
            disabled={forgeLocked}
            onChange={e => setGravityMultiplier(parseFloat(e.target.value))}
            data-testid="slider-forge-gravity"
            className="h-32 w-2 cursor-pointer accent-orange-400 opacity-70 disabled:opacity-30 disabled:cursor-not-allowed"
            style={{ writingMode: "vertical-lr", direction: "rtl" }}
          />
          <span className="font-mono text-[8px] text-white/40 select-none tracking-widest">
            GRAVITY
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-1" data-testid="stellar-forge-status">
        <div className="font-mono text-xs text-muted-foreground">
          {forgeLocked
            ? `IGNITED — ${star?.coreTemperatureK.toExponential(2)} K`
            : `Core: ${displayTempK.toExponential(2)} K · Target: ${targetMassKg.toExponential(2)} kg`}
        </div>

        {/* Pre-ignition only. Once a star exists it's locked into the current
            system's planet-building flow (owned by Planetary Accretion) —
            tossing an already-ignited star out is a bigger, separate
            feature, not in scope here. */}
        {!forgeLocked && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" data-testid="button-new-star" disabled={atomCount === 0}>New Star</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Start a new star?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will discard the current star and reroll new system requirements.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmNewStar}>Confirm</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}
