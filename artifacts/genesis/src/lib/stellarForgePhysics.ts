/**
 * Stellar Forge Chamber physics — a constant central pull plus capped
 * pairwise n-body gravity drive hydrogen atoms toward a compressed core;
 * see stellarForgePhysics's companion functions (Task 4/5) for how that
 * compression becomes heat and crosses a real ignition temperature.
 * See docs/superpowers/specs/2026-08-20-stellar-forge-design.md.
 */
import { applyNeighborGravity, type CollidingAtom } from "./atomPhysics";
import type { IgnitedStar } from "./solarSystem";

const AMU_KG = 1.660539066e-27;
export const HYDROGEN_MASS_KG = 1 * AMU_KG;

// sim px/sec -> m/s, same convention as atomPhysics.ts / fusionPhysics.ts.
export const VELOCITY_SCALE = 300;

export interface ForgeAtom {
  x: number; y: number; vx: number; vy: number;
  mass: number; // kg
}

export function makeForgeAtom(x: number, y: number): ForgeAtom {
  const angle = Math.random() * Math.PI * 2;
  const speed = 20; // px/sec ambient drift, tunable
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    mass: HYDROGEN_MASS_KG,
  };
}

// ---------------------------------------------------------------------------
// CENTRAL WELL — a small constant pull toward chamber center, independent of
// mass/distance ("gently pulls all atoms to the center").
// ---------------------------------------------------------------------------
export const CENTRAL_PULL_ACCEL = 60; // px/sec^2, tunable

export function applyCentralPull(
  atoms: ForgeAtom[],
  dt: number,
  pullAccel: number = CENTRAL_PULL_ACCEL,
): void {
  for (const a of atoms) {
    const dist = Math.hypot(a.x, a.y);
    if (dist === 0) continue; // exactly centered — no defined direction
    a.vx += (-a.x / dist) * pullAccel * dt;
    a.vy += (-a.y / dist) * pullAccel * dt;
  }
}

// ---------------------------------------------------------------------------
// PAIRWISE GRAVITY — reuses atomPhysics.ts's k-nearest-neighbor
// approximation, with an added per-pair acceleration cap so attraction
// saturates at a tunable "high strength" instead of diverging as atoms close
// in (independent of the existing softening term, which exists purely for
// integrator stability).
// ---------------------------------------------------------------------------
export const GRAVITY_NEIGHBORS = 4;      // tunable
export const GRAVITY_SCALE = 1e42;       // tunable — amplifies real G to be visible at sim scale
export const GRAVITY_SOFTENING = 4;      // px, tunable
export const MAX_ACCEL_PER_PAIR = 4000;  // px/sec^2, tunable — the gravity force cap

export function applyForgeGravity(atoms: ForgeAtom[], dt: number): void {
  applyNeighborGravity(
    atoms as unknown as CollidingAtom[],
    dt,
    GRAVITY_NEIGHBORS,
    GRAVITY_SCALE,
    GRAVITY_SOFTENING,
    MAX_ACCEL_PER_PAIR,
  );
}

// ---------------------------------------------------------------------------
// CONTACT / COMPRESSION — atoms are allowed to overlap up to MAX_OVERLAP_PCT
// of their summed radii. Within that zone, contact is an ordinary elastic
// bounce. Beyond it, position holds at the floor instead of separating
// further, and the closing energy that would have pushed them tighter is
// converted to heat instead of a bounce (a perfectly-inelastic-along-normal
// impulse, e=0, same impulse formula shape as atomPhysics.ts's ionize case).
// ---------------------------------------------------------------------------
export const FORGE_ATOM_RADIUS = 2.5; // px, tunable — all atoms are hydrogen for now
export const MAX_OVERLAP_PCT = 0.55;  // tunable — max allowed compression depth

export interface CompressionResult {
  /** Joules that exceeded the MAX_OVERLAP_PCT positional-correction budget for this pair. */
  excessHeatJ: number;
}

export function resolveCompression(
  a: ForgeAtom,
  b: ForgeAtom,
  radius: number = FORGE_ATOM_RADIUS,
): CompressionResult {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minD = radius * 2;
  if (dist >= minD || dist === 0) return { excessHeatJ: 0 };

  const nx = dx / dist, ny = dy / dist;
  const overlapPct = (minD - dist) / minD;
  const invA = 1 / a.mass, invB = 1 / b.mass;
  const vNGame = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;

  if (overlapPct <= MAX_OVERLAP_PCT) {
    // Within the allowed compression zone: ordinary elastic separation.
    const overlap = minD - dist;
    a.x -= nx * overlap * 0.5; a.y -= ny * overlap * 0.5;
    b.x += nx * overlap * 0.5; b.y += ny * overlap * 0.5;
    if (vNGame < 0) {
      const jGame = (-2 * vNGame) / (invA + invB);
      a.vx -= jGame * invA * nx; a.vy -= jGame * invA * ny;
      b.vx += jGame * invB * nx; b.vy += jGame * invB * ny;
    }
    return { excessHeatJ: 0 };
  }

  // Beyond the allowed compression floor: hold position at the floor instead
  // of separating further.
  const floorDist = minD * (1 - MAX_OVERLAP_PCT);
  const correction = (floorDist - dist) / 2;
  a.x -= nx * correction; a.y -= ny * correction;
  b.x += nx * correction; b.y += ny * correction;

  let excessHeatJ = 0;
  if (vNGame < 0) {
    const vNMps = vNGame * VELOCITY_SCALE;
    const mu = 1 / (invA + invB);
    excessHeatJ = 0.5 * mu * vNMps * vNMps; // KE removed from the normal component
    const jMps = -vNMps / (invA + invB);    // e=0 impulse: brings vN to zero
    const jGame = jMps / VELOCITY_SCALE;
    a.vx -= jGame * invA * nx; a.vy -= jGame * invA * ny;
    b.vx += jGame * invB * nx; b.vy += jGame * invB * ny;
  }
  return { excessHeatJ };
}

// ---------------------------------------------------------------------------
// TEMPERATURE — whole-chamber average energy per atom, converted to Kelvin
// via the real ideal-gas relation E_avg = (3/2) k_B T. heatPoolJ (from
// resolveCompression) is spread evenly across all atoms present.
// ---------------------------------------------------------------------------
export const BOLTZMANN_CONSTANT = 1.380649e-23; // J/K, CODATA exact
export const HEAT_POOL_DECAY_PER_SEC = 0.5;     // tunable — fraction of heatPoolJ lost per second
export const GLOW_THRESHOLD_K = 2_000_000;      // tunable
export const IGNITION_THRESHOLD_K = 10_000_000; // ~1e7 K, real H-fusion ignition temperature, tunable

export function decayHeatPool(heatPoolJ: number, dt: number): number {
  return Math.max(0, heatPoolJ * (1 - HEAT_POOL_DECAY_PER_SEC * dt));
}

export function computeCoreTemperatureK(atoms: ForgeAtom[], heatPoolJ: number): number {
  if (atoms.length === 0) return 0;
  let keJ = 0;
  for (const a of atoms) {
    const vMps = Math.hypot(a.vx, a.vy) * VELOCITY_SCALE;
    keJ += 0.5 * a.mass * vMps * vMps;
  }
  const avgJ = (keJ + heatPoolJ) / atoms.length;
  return (2 / 3) * avgJ / BOLTZMANN_CONSTANT;
}

/** 0 at/below GLOW_THRESHOLD_K, 1 at/above IGNITION_THRESHOLD_K, linear between. */
export function glowIntensity(coreTemperatureK: number): number {
  if (coreTemperatureK <= GLOW_THRESHOLD_K) return 0;
  if (coreTemperatureK >= IGNITION_THRESHOLD_K) return 1;
  return (coreTemperatureK - GLOW_THRESHOLD_K) / (IGNITION_THRESHOLD_K - GLOW_THRESHOLD_K);
}

export function hasIgnited(coreTemperatureK: number): boolean {
  return coreTemperatureK >= IGNITION_THRESHOLD_K;
}

// ---------------------------------------------------------------------------
// IGNITION SNAPSHOT — the handoff to lib/solarSystem.ts's
// igniteCurrentSystem (already built). The Forge only reports what it made;
// it does not compute energy output or a stellar class itself.
//
// FORGE_MASS_SCALE bridges sim-to-real the same way GRAVITY_SCALE and
// VELOCITY_SCALE do above: a raw sum of clicked-atom masses (each one real
// HYDROGEN_MASS_KG, ~1.66e-27 kg) would land ~54 orders of magnitude below
// solarSystem.ts's MIN_TARGET_MASS_KG/MAX_TARGET_MASS_KG (0.25-2.26 solar
// masses), making the target unreachable and pinning spectralClassForMass to
// "M" forever. At 1e54, one clicked atom represents ~1.66e27 kg of accreted
// hydrogen — coincidentally close to one Jupiter mass — so a few hundred to
// a few thousand clicks (a plausible play session) lands finalMassKg
// squarely in that target range.
// ---------------------------------------------------------------------------
export const FORGE_MASS_SCALE = 1e54; // tunable — sim atom count -> real stellar mass

export function snapshotIgnition(atoms: ForgeAtom[], coreTemperatureK: number): IgnitedStar {
  const finalMassKg = atoms.reduce((sum, a) => sum + a.mass, 0) * FORGE_MASS_SCALE;
  return {
    finalMassKg,
    composition: [{ element: "H", fraction: 1 }], // isotopic tracking is future scope
    coreTemperatureK,
  };
}
