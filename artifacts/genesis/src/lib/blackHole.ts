/**
 * Tier 4 black hole physics. Energy feed uses the real E=mc^2 relationship
 * (via EV_TO_J, the same real eV->Joule conversion the rest of the game
 * uses) scaled by a single placeholder constant — same pattern as
 * FUSION_ENERGY_SCALE in the Fusion Chamber. Decay rate/energy-scale values
 * below are copied verbatim from the design spec's own placeholder sketch,
 * not invented here.
 */

import { EV_TO_J } from "./atomPhysics";

const C_LIGHT_M_S = 299792458; // real, not a placeholder

export interface BlackHole {
  massKg: number;
}

export function createBlackHole(): BlackHole {
  return { massKg: 0 };
}

/**
 * PLACEHOLDER — bridges the real (astronomically tiny) E=mc^2 mass-per-eV
 * to a game-perceptible growth rate. Tune freely; the real physics ratio
 * (energyToMassKg without this scale) is many orders of magnitude too small
 * to matter at the eV-MeV scale the player's energy pool lives at.
 */
export const BLACKHOLE_MASS_SCALE = 1e60;

export function energyToMassKg(energyEv: number): number {
  const joules = energyEv * EV_TO_J;
  const realMassKg = joules / (C_LIGHT_M_S * C_LIGHT_M_S);
  return realMassKg * BLACKHOLE_MASS_SCALE;
}

/** PLACEHOLDER — fixed eV cost per "Feed Energy" click, tune freely. */
export const FEED_ENERGY_COST_EV = 1_000_000;

export function feedEnergy(bh: BlackHole, energyEv: number): BlackHole {
  return { massKg: bh.massKg + energyToMassKg(energyEv) };
}

/** PLACEHOLDER — flat mass boost per completed system fed, tune freely. */
export const SYSTEM_FEED_MASS_KG = 1e31;

export function feedSystem(bh: BlackHole): BlackHole {
  return { massKg: bh.massKg + SYSTEM_FEED_MASS_KG };
}

/** The literal mathematical inverse of energyToMassKg — keeps decay-harvest physically consistent with feed-in, so decaying mass can never manufacture net energy at a different scale than what was originally fed in. */
export function massKgToEnergyEv(massKg: number): number {
  const realMassKg = massKg / BLACKHOLE_MASS_SCALE;
  const joules = realMassKg * C_LIGHT_M_S * C_LIGHT_M_S;
  return joules / EV_TO_J;
}

// BLACKHOLE_DECAY_RATE_PER_SEC is copied verbatim from the design spec's own
// sketch. BLACKHOLE_DECAY_ENERGY_SCALE is NOT the spec's literal value — it
// was found (via final review) to be inconsistent with BLACKHOLE_MASS_SCALE
// by ~20 orders of magnitude when used as a flat kg->eV multiplier. It is
// now a damping factor on top of massKgToEnergyEv's physically-consistent
// inverse conversion, framing decay-harvest as a small consolation trickle
// (per the spec's own intent) rather than a full energy refund.
export const BLACKHOLE_DECAY_RATE_PER_SEC = 0.0001;
export const BLACKHOLE_DECAY_ENERGY_SCALE = 0.01;

export function tickBlackHoleDecay(bh: BlackHole, dt: number): { blackHole: BlackHole; energyEv: number } {
  const decayedKg = bh.massKg * BLACKHOLE_DECAY_RATE_PER_SEC * dt;
  const massKg = Math.max(0, bh.massKg - decayedKg);
  const energyEv = massKgToEnergyEv(decayedKg) * BLACKHOLE_DECAY_ENERGY_SCALE;
  return { blackHole: { massKg }, energyEv };
}

/** PLACEHOLDER — retuned during final review so it's actually reachable given the spec-mandated decay rate; real supermassive black holes are much larger, this is a tunable game threshold, not a physical claim. */
export const SUPERMASSIVE_THRESHOLD_KG = 1e33;

export function isSupermassive(bh: BlackHole): boolean {
  return bh.massKg >= SUPERMASSIVE_THRESHOLD_KG;
}

/** Display-only — no independent growth mechanic exists for this (see plan's Design Decisions section). */
export function accretionDiskFraction(bh: BlackHole): number {
  return Math.min(1, bh.massKg / SUPERMASSIVE_THRESHOLD_KG);
}

/** PLACEHOLDER — mirrors DUST_ENERGY_DIVISOR's role (see lib/gameLogic.ts) but for black-hole mass instead of lifetime energy. Tune freely. */
export const STARDUST_MASS_DIVISOR = 1e30;

export function stardustFromBlackHoleMass(massKg: number): number {
  return Math.floor(Math.sqrt(massKg / STARDUST_MASS_DIVISOR));
}

export interface PrestigedBlackHoleEntry {
  massKg: number;
  prestigedAt: number;
}

/** PLACEHOLDER — kg/sec trickle rate scaling factor. Tune freely. */
export const UNIVERSE_MASS_BASE_RATE = 1e30;

/**
 * Incremental per-tick accrual (see plan's "Universe-mass trickle math"
 * design decision for why this is a running accumulation rather than a
 * closed-form recompute from elapsed time).
 */
export function tickUniverseMass(entries: PrestigedBlackHoleEntry[], currentUniverseMassKg: number, dt: number): number {
  if (entries.length <= 1) return currentUniverseMassKg;
  const maxMassKg = Math.max(...entries.map(e => e.massKg));
  if (maxMassKg <= 0) return currentUniverseMassKg;
  const trickleKg = entries.reduce((sum, e) => sum + (e.massKg / maxMassKg) * UNIVERSE_MASS_BASE_RATE * dt, 0);
  return currentUniverseMassKg + trickleKg;
}

/** PLACEHOLDER — intentionally astronomical, tuned by the user later. */
export const BIG_BANG_THRESHOLD_KG = 1e36;

export function isBigBangTriggered(universeMassKg: number): boolean {
  return universeMassKg >= BIG_BANG_THRESHOLD_KG;
}
