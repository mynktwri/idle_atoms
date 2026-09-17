/**
 * Stellar Forge Chamber physics — a constant central pull plus capped
 * pairwise n-body gravity drive hydrogen atoms toward a compressed core;
 * see stellarForgePhysics's companion functions (Task 4/5) for how that
 * compression becomes heat and crosses a real ignition temperature.
 * See docs/superpowers/specs/2026-08-20-stellar-forge-design.md.
 */
import { applyNeighborGravity, type CollidingAtom } from "./atomPhysics";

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
export const CENTRAL_PULL_ACCEL = 6; // px/sec^2, tunable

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
