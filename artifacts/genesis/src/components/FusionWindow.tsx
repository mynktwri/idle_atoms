import { ClearChamberButton } from "./ClearChamberButton";
import { ReleaseToggleButton } from "./ReleaseToggleButton";
import { useRef, useEffect, useCallback, useState } from "react";
import { useGameState } from "../hooks/useGameState";
import { onSpawnAtom } from "../lib/atomSpawner";
import { onAccelerateElement } from "../lib/fusionAccelerator";
import { onCaptureFe } from "../lib/feCapture";
import { applyNeighborGravity } from "../lib/atomPhysics";
import { applyCentralPull, CENTRAL_PULL_ACCEL } from "../lib/stellarForgePhysics";
import { resolveFusionCollision, makeFusionAtom, type FusionAtom } from "../lib/fusionPhysics";
import { FUSION_ELEMENTS, FUSION_ELEMENT_ORDER, ACCELERATE_SPEED_BOOST } from "../lib/fusionChain";
import { formatEnergyRate } from "../lib/energyUnits";

/**
 * The Fusion Chamber, Tier 2's chamber. Visually distinct from the Reaction
 * Chamber (Canvas 2D only — no WebGL path — and an amber/violet palette) but
 * built on the same click-to-spawn particle-canvas idea. Atoms here don't
 * excite/ionize; instead colliding pairs above a reaction's threshold merge
 * per the alpha-capture ladder in lib/fusionChain.ts.
 */

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;
const ATOM_RADIUS_BASE = 2.8; // px per unit mass-number^(1/3) — heavier atoms render bigger

const GRAVITY_NEIGHBORS = 3;
const GRAVITY_SCALE = 1e42;
const GRAVITY_SOFTENING = 4;

const MERGE_FLASH_SEC = 0.4;

const GRAVITY_MULT_MIN = 10;
const GRAVITY_MULT_MAX = 30;

// One-way membrane around the center of gravity: atoms inside can't leave,
// atoms outside can enter freely.
const CONTAINMENT_RADIUS = 90; // px, tunable
const CONTAINMENT_RESTITUTION = 0.65; // 0 = fully inelastic, 1 = perfectly elastic

function atomRadius(massNumber: number): number {
  return ATOM_RADIUS_BASE * Math.cbrt(massNumber);
}

function randomSpawnPoint(hw: number, hh: number): { x: number; y: number } {
  return {
    x: (Math.random() - 0.5) * (hw * 2 - ATOM_RADIUS_BASE * 4),
    y: (Math.random() - 0.5) * (hh * 2 - ATOM_RADIUS_BASE * 4),
  };
}

interface FusionFlash { x: number; y: number; life: number; maxLife: number; color: string }

function hexToRgb(hex: number): string {
  return `${(hex >> 16) & 0xff},${(hex >> 8) & 0xff},${hex & 0xff}`;
}

export function FusionWindow() {
  const mountRef = useRef<HTMLDivElement>(null);
  const addFusionEnergy = useGameState(s => s.addFusionEnergy);
  const discoverFusionElement = useGameState(s => s.discoverFusionElement);
  const fusionDiscovered = useGameState(s => s.fusionDiscovered);
  const fusionEvPerSec = useGameState(s => s.fusionEvPerSec);
  const fusionElementCounts = useGameState(s => s.fusionElementCounts);
  const setFusionElementCounts = useGameState(s => s.setFusionElementCounts);
  const addFusionEnergyRef = useRef(addFusionEnergy);
  addFusionEnergyRef.current = addFusionEnergy;
  const discoverFusionElementRef = useRef(discoverFusionElement);
  discoverFusionElementRef.current = discoverFusionElement;
  const setFusionElementCountsRef = useRef(setFusionElementCounts);
  setFusionElementCountsRef.current = setFusionElementCounts;
  const addCapturedFe = useGameState(s => s.addCapturedFe);
  const addCapturedFeRef = useRef(addCapturedFe);
  addCapturedFeRef.current = addCapturedFe;

  const atomsRef = useRef<FusionAtom[]>([]);
  const halfWRef = useRef(280);
  const halfHRef = useRef(190);
  const rafRef = useRef(0);
  const prevTRef = useRef(0);
  const flashesRef = useRef<FusionFlash[]>([]);
  const lastCountsPushRef = useRef(0);

  // Central gravity slider, read live by the rAF loop via the ref.
  const [gravityMultiplier, setGravityMultiplier] = useState(GRAVITY_MULT_MIN);
  const gravityMultiplierRef = useRef(gravityMultiplier);
  gravityMultiplierRef.current = gravityMultiplier;

  const clearAtoms = useCallback(() => { atomsRef.current = []; }, []);

  const spawnAtom = useCallback((x: number, y: number) => {
    atomsRef.current.push(makeFusionAtom(x, y, "H"));
  }, []);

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

      applyNeighborGravity(atoms as any, dt, GRAVITY_NEIGHBORS, GRAVITY_SCALE, GRAVITY_SOFTENING);
      applyCentralPull(atoms, dt, CENTRAL_PULL_ACCEL * gravityMultiplierRef.current);
      const wasInside = atoms.map(a => Math.hypot(a.x, a.y) <= CONTAINMENT_RADIUS);

      // Integrate, decay flash tint, age
      for (const a of atoms) {
        a.x += a.vx * dt; a.y += a.vy * dt;
        if (a.flashT > 0) a.flashT = Math.max(0, a.flashT - dt);
        if (a.life !== Infinity) a.life -= dt;
      }

      // Wall reflection
      for (const a of atoms) {
        const r = atomRadius(FUSION_ELEMENTS[a.element].massNumber);
        if (a.x - r < -hw) { a.x = -hw + r; if (a.vx < 0) a.vx = -a.vx; }
        if (a.x + r > hw) { a.x = hw - r; if (a.vx > 0) a.vx = -a.vx; }
        if (a.y - r < -hh) { a.y = -hh + r; if (a.vy < 0) a.vy = -a.vy; }
        if (a.y + r > hh) { a.y = hh - r; if (a.vy > 0) a.vy = -a.vy; }
      }

      // Collisions
      let frameEnergyEv = 0;
      let frameMilestone: string | null = null;
      const toRemove = new Set<number>();
      for (let i = 0; i < atoms.length; i++) {
        if (toRemove.has(i)) continue;
        for (let j = i + 1; j < atoms.length; j++) {
          if (toRemove.has(j)) continue;
          const ai = atoms[i], aj = atoms[j];
          const ri = atomRadius(FUSION_ELEMENTS[ai.element].massNumber);
          const rj = atomRadius(FUSION_ELEMENTS[aj.element].massNumber);
          const dx = aj.x - ai.x, dy = aj.y - ai.y;
          const d2 = dx * dx + dy * dy;
          const minD = ri + rj;
          if (d2 >= minD * minD || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const nx = dx / d, ny = dy / d;
          const ov = (minD - d) * 0.5;
          ai.x -= nx * ov; ai.y -= ny * ov;
          aj.x += nx * ov; aj.y += ny * ov;

          const result = resolveFusionCollision(ai, aj);
          if (result.merged && result.product) {
            const mx = (ai.x + aj.x) / 2, my = (ai.y + aj.y) / 2;
            const productEl = FUSION_ELEMENTS[result.product];
            ai.element = result.product;
            ai.mass = productEl.massNumber * 1.660539066e-27;
            ai.x = mx; ai.y = my;
            ai.flashT = MERGE_FLASH_SEC;
            ai.life = productEl.transientLifeSec ?? Infinity;
            toRemove.add(j);
            flashesRef.current.push({ x: mx, y: my, life: MERGE_FLASH_SEC, maxLife: MERGE_FLASH_SEC, color: hexToRgb(productEl.glowHex) });
            discoverFusionElementRef.current(productEl.id);
            if (result.energyEv > 0) {
              frameEnergyEv += result.energyEv;
              frameMilestone = productEl.id;
            }
          }
        }
      }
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
      // Expired (unstable Be-8 that never captured a third He) despawn silently
      for (let i = atoms.length - 1; i >= 0; i--) {
        if (atoms[i].life <= 0) toRemove.add(i);
      }
      if (toRemove.size > 0) {
        atomsRef.current = atoms.filter((_, idx) => !toRemove.has(idx));
      }

      if (frameEnergyEv > 0 && frameMilestone) {
        addFusionEnergyRef.current(frameEnergyEv, frameMilestone);
      }

      // Live per-element counts — throttled to a few times a second, not every frame
      if (now - lastCountsPushRef.current > 250) {
        lastCountsPushRef.current = now;
        const counts: Record<string, number> = {};
        for (const a of atomsRef.current) counts[a.element] = (counts[a.element] || 0) + 1;
        setFusionElementCountsRef.current(counts);
      }

      // Render
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.beginPath();
      ctx.arc(hw * dpr, hh * dpr, CONTAINMENT_RADIUS * dpr, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke();
      for (const a of atomsRef.current) {
        const el = FUSION_ELEMENTS[a.element];
        const r = atomRadius(el.massNumber);
        const sx = (a.x + hw) * dpr, sy = (hh - a.y) * dpr;
        const k = a.flashT > 0 ? a.flashT / MERGE_FLASH_SEC : 0;

        const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3 * dpr);
        gr.addColorStop(0, `rgba(${hexToRgb(el.glowHex)},0.3)`);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        ctx.beginPath();
        ctx.arc(sx, sy, r * 3 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = gr;
        ctx.fill();

        ctx.fillStyle = k > 0 ? `rgba(255,255,255,${0.5 + 0.5 * k})` : `rgb(${hexToRgb(el.coreHex)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r * dpr, 0, Math.PI * 2);
        ctx.fill();
      }

      const fl = flashesRef.current;
      for (let i = fl.length - 1; i >= 0; i--) {
        const f = fl[i];
        f.life -= dt;
        const t = Math.max(0, f.life / f.maxLife);
        const sx = (f.x + hw) * dpr, sy = (hh - f.y) * dpr;
        const r = 20 * (1 + (1 - t) * 4) * dpr;
        const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
        gr.addColorStop(0, `rgba(${f.color},${(t * 0.7).toFixed(2)})`);
        gr.addColorStop(1, `rgba(${f.color},0)`);
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = gr;
        ctx.fill();
        if (f.life <= 0) fl.splice(i, 1);
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      if (mount.contains(canvas)) mount.removeChild(canvas);
    };
  }, []);

  useEffect(() => onSpawnAtom("fusion", pos => {
    const p = pos ?? randomSpawnPoint(halfWRef.current, halfHRef.current);
    spawnAtom(p.x, p.y);
  }), [spawnAtom]);

  useEffect(() => onCaptureFe((all) => {
    const atoms = atomsRef.current;
    if (all) {
      const feCount = atoms.filter(a => a.element === "Fe").length;
      if (feCount === 0) return;
      atomsRef.current = atoms.filter(a => a.element !== "Fe");
      addCapturedFeRef.current(feCount);
      return;
    }
    const idx = atoms.findIndex(a => a.element === "Fe");
    if (idx === -1) return;
    atomsRef.current = atoms.filter((_, i) => i !== idx);
    addCapturedFeRef.current(1);
  }), []);

  useEffect(() => onAccelerateElement(element => {
    for (const a of atomsRef.current) {
      if (a.element !== element) continue;
      const speed = Math.hypot(a.vx, a.vy);
      const newSpeed = speed + ACCELERATE_SPEED_BOOST;
      const scale = speed > 0 ? newSpeed / speed : 0;
      if (speed > 0) {
        a.vx *= scale; a.vy *= scale;
      } else {
        a.vx = ACCELERATE_SPEED_BOOST; a.vy = 0;
      }
    }
  }), []);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const mount = mountRef.current;
    if (!mount) return;
    const rect = mount.getBoundingClientRect();
    const wx = e.clientX - rect.left - rect.width / 2;
    const wy = -(e.clientY - rect.top - rect.height / 2);
    spawnAtom(wx, wy);
  }, [spawnAtom]);

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        ref={mountRef}
        onClick={handleClick}
        data-testid="fusion-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS, flexShrink: 0 }}
        className="relative overflow-hidden bg-black cursor-crosshair border border-white/10"
      >
        <ClearChamberButton onClear={clearAtoms} />
        <ReleaseToggleButton chamber="fusion" />
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          FUSION CHAMBER
        </div>
        <div
          className="absolute bottom-3 right-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest"
          data-testid="fusion-ev-per-sec"
        >
          {formatEnergyRate(fusionEvPerSec)}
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
            onChange={e => setGravityMultiplier(parseFloat(e.target.value))}
            data-testid="slider-fusion-gravity"
            className="h-32 w-2 cursor-pointer accent-orange-400 opacity-70"
            style={{ writingMode: "vertical-lr", direction: "rtl" }}
          />
          <span className="font-mono text-[8px] text-white/40 select-none tracking-widest">
            GRAVITY
          </span>
        </div>
      </div>

      {/* Per-element counters — hidden until that element is first created this save, then permanently visible.
          w-full + flex-wrap on an explicitly-widthed parent so this reliably wraps at the chamber's width. */}
      <div className="flex flex-wrap gap-2 px-1 w-full" data-testid="fusion-element-counters">
        {FUSION_ELEMENT_ORDER.filter(id => fusionDiscovered[id]).map(id => {
          const el = FUSION_ELEMENTS[id];
          return (
            <div
              key={id}
              data-testid={`fusion-counter-${id}`}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/50 bg-card/50 font-mono text-xs"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: `#${el.coreHex.toString(16).padStart(6, "0")}` }}
              />
              <span className="text-muted-foreground uppercase tracking-wide">{el.id}</span>
              <span className="font-semibold">{fusionElementCounts[id] || 0}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
