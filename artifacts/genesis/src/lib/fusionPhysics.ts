/**
 * Fusion Chamber collision model. Below a reaction's threshold, atoms bounce
 * elastically (no excitation/ionization here — that's the Reaction Chamber's
 * mechanic). At or above threshold, the colliding pair merges per the alpha-
 * capture ladder in fusionChain.ts, releasing energy scaled by
 * FUSION_ENERGY_SCALE.
 */
import { EV_TO_J } from "./atomPhysics";
import { FUSION_ELEMENTS, FUSION_ENERGY_SCALE, findFusionReaction } from "./fusionChain";

const AMU_KG = 1.660539066e-27;
// sim px/sec -> m/s. Same convention as atomPhysics.ts's VELOCITY_SCALE, kept
// as an independent constant since the Fusion Chamber's thresholds (eV) are
// tuned against it separately from the Reaction Chamber's.
const VELOCITY_SCALE = 300;

export function massForElement(id: string): number {
  return FUSION_ELEMENTS[id].massNumber * AMU_KG;
}

export interface FusionAtom {
  x: number; y: number; vx: number; vy: number;
  element: string; // key into FUSION_ELEMENTS
  mass: number; // kg
  flashT: number; // seconds of merge-flash tint remaining
  /** Seconds left before despawn. Stable elements use Infinity. */
  life: number;
}

export function makeFusionAtom(x: number, y: number, element: string, life = Infinity): FusionAtom {
  const angle = Math.random() * Math.PI * 2;
  const speed = 30; // px/sec ambient drift
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    element,
    mass: massForElement(element),
    flashT: 0,
    life,
  };
}

export interface FusionCollisionResult {
  merged: boolean;
  product?: string;
  /** In-game eV released, already scaled by FUSION_ENERGY_SCALE. */
  energyEv: number;
}

function impactNormal(ax: number, ay: number, bx: number, by: number): [number, number] {
  const dx = bx - ax, dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return [1, 0];
  return [dx / dist, dy / dist];
}

/**
 * Resolves one collision between two fusion atoms. Mutates both atoms'
 * velocities in place (an elastic bounce either way); on a merge, the caller
 * is responsible for removing one atom and turning the other into `product`.
 */
export function resolveFusionCollision(a: FusionAtom, b: FusionAtom): FusionCollisionResult {
  const [nx, ny] = impactNormal(a.x, a.y, b.x, b.y);
  const vNGame = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (vNGame >= 0) return { merged: false, energyEv: 0 }; // already separating

  const vNMps = vNGame * VELOCITY_SCALE;
  const invA = 1 / a.mass, invB = 1 / b.mass;
  const mu = 1 / (invA + invB);
  const EConvJ = 0.5 * mu * vNMps * vNMps;
  const EConvEv = EConvJ / EV_TO_J;

  const reaction = findFusionReaction(a.element, b.element);
  const canFuse = reaction && EConvEv >= reaction.thresholdEv;

  // Perfectly elastic impulse (e = 1) — the fusion chamber has no
  // excitation/ionization energy sink, so all collisions below threshold
  // just bounce.
  const jMps = (-2 * vNMps) / (invA + invB);
  const jGame = jMps / VELOCITY_SCALE;
  a.vx -= jGame * invA * nx;
  a.vy -= jGame * invA * ny;
  b.vx += jGame * invB * nx;
  b.vy += jGame * invB * ny;

  if (!canFuse) return { merged: false, energyEv: 0 };

  return {
    merged: true,
    product: reaction!.product,
    energyEv: reaction!.energyReleasedMeV * FUSION_ENERGY_SCALE,
  };
}
