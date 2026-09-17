import { describe, it, expect } from "vitest";
import {
  applyCentralPull,
  applyForgeGravity,
  HYDROGEN_MASS_KG,
  MAX_ACCEL_PER_PAIR,
  type ForgeAtom,
  resolveCompression,
  FORGE_ATOM_RADIUS,
} from "./stellarForgePhysics";

function forgeAtom(x: number, y: number): ForgeAtom {
  return { x, y, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG };
}

describe("applyCentralPull", () => {
  it("pulls an atom toward the origin", () => {
    const a = forgeAtom(100, 0);
    applyCentralPull([a], 1, 6);
    expect(a.vx).toBeCloseTo(-6, 10);
    expect(a.vy).toBeCloseTo(0, 10);
  });

  it("does nothing to an atom exactly at the origin", () => {
    const a = forgeAtom(0, 0);
    applyCentralPull([a], 1, 6);
    expect(a.vx).toBe(0);
    expect(a.vy).toBe(0);
  });
});

describe("applyForgeGravity", () => {
  it("caps acceleration between very close atoms at MAX_ACCEL_PER_PAIR", () => {
    const a = forgeAtom(0, 0);
    const b = forgeAtom(0.001, 0);
    applyForgeGravity([a, b], 1);
    expect(a.vx).toBeCloseTo(MAX_ACCEL_PER_PAIR, 5);
  });

  it("leaves distant atoms well under the cap", () => {
    const a = forgeAtom(0, 0);
    const b = forgeAtom(200, 0);
    applyForgeGravity([a, b], 1);
    expect(a.vx).toBeGreaterThan(0);
    expect(a.vx).toBeLessThan(MAX_ACCEL_PER_PAIR);
  });
});

describe("resolveCompression", () => {
  it("does nothing when atoms aren't touching", () => {
    const a: ForgeAtom = { x: 0, y: 0, vx: 5, vy: 0, mass: 1 };
    const b: ForgeAtom = { x: 10, y: 0, vx: -5, vy: 0, mass: 1 };
    const result = resolveCompression(a, b, 2.5);
    expect(result.excessHeatJ).toBe(0);
    expect(a.x).toBe(0);
    expect(a.vx).toBe(5);
  });

  it("bounces elastically within the allowed overlap (no heat)", () => {
    const a: ForgeAtom = { x: 0, y: 0, vx: 5, vy: 0, mass: 1 };
    const b: ForgeAtom = { x: 4.5, y: 0, vx: -5, vy: 0, mass: 1 };
    const result = resolveCompression(a, b, 2.5);
    expect(result.excessHeatJ).toBe(0);
    expect(a.vx).toBeCloseTo(-5, 10);
    expect(b.vx).toBeCloseTo(5, 10);
    expect(a.x).toBeCloseTo(-0.25, 10);
    expect(b.x).toBeCloseTo(4.75, 10);
  });

  it("caps position at the overlap floor and converts excess closing energy to heat", () => {
    const a: ForgeAtom = { x: 0, y: 0, vx: 5, vy: 0, mass: 1 };
    const b: ForgeAtom = { x: 3, y: 0, vx: -5, vy: 0, mass: 1 };
    const result = resolveCompression(a, b, 2.5);
    expect(result.excessHeatJ).toBeCloseTo(2250000, 0);
    expect(a.vx).toBeCloseTo(0, 10);
    expect(b.vx).toBeCloseTo(0, 10);
    expect(a.x).toBeCloseTo(-0.625, 10);
    expect(b.x).toBeCloseTo(3.625, 10);
  });
});

import {
  decayHeatPool,
  computeCoreTemperatureK,
  glowIntensity,
  hasIgnited,
  GLOW_THRESHOLD_K,
  IGNITION_THRESHOLD_K,
} from "./stellarForgePhysics";

describe("decayHeatPool", () => {
  it("reduces the pool proportionally to dt", () => {
    expect(decayHeatPool(100, 1)).toBeCloseTo(50, 10);
  });

  it("never goes negative", () => {
    expect(decayHeatPool(100, 10)).toBe(0);
  });
});

describe("computeCoreTemperatureK", () => {
  it("is zero with no atoms", () => {
    expect(computeCoreTemperatureK([], 0)).toBe(0);
  });

  it("averages kinetic energy plus heat pool across all atoms", () => {
    const atoms: ForgeAtom[] = [
      { x: 0, y: 0, vx: 1, vy: 0, mass: HYDROGEN_MASS_KG },
      { x: 0, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
    ];
    expect(computeCoreTemperatureK(atoms, 1e-20)).toBeCloseTo(243.236, 2);
  });
});

describe("glowIntensity", () => {
  it("is 0 at or below the glow threshold", () => {
    expect(glowIntensity(GLOW_THRESHOLD_K)).toBe(0);
    expect(glowIntensity(0)).toBe(0);
  });

  it("is 1 at or above the ignition threshold", () => {
    expect(glowIntensity(IGNITION_THRESHOLD_K)).toBe(1);
    expect(glowIntensity(IGNITION_THRESHOLD_K * 2)).toBe(1);
  });

  it("ramps linearly between the two thresholds", () => {
    const mid = (GLOW_THRESHOLD_K + IGNITION_THRESHOLD_K) / 2;
    expect(glowIntensity(mid)).toBeCloseTo(0.5, 10);
  });
});

describe("hasIgnited", () => {
  it("is false below the ignition threshold", () => {
    expect(hasIgnited(IGNITION_THRESHOLD_K - 1)).toBe(false);
  });

  it("is true at or above the ignition threshold", () => {
    expect(hasIgnited(IGNITION_THRESHOLD_K)).toBe(true);
  });
});

import { snapshotIgnition, FORGE_MASS_SCALE } from "./stellarForgePhysics";

describe("snapshotIgnition", () => {
  it("sums atom masses, applies FORGE_MASS_SCALE, and records all-hydrogen composition", () => {
    const atoms: ForgeAtom[] = [
      { x: 0, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
      { x: 1, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
      { x: 2, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
    ];
    const star = snapshotIgnition(atoms, 12_000_000);
    expect(star.finalMassKg).toBeCloseTo(3 * HYDROGEN_MASS_KG * FORGE_MASS_SCALE, -24);
    expect(star.composition).toEqual([{ element: "H", fraction: 1 }]);
    expect(star.coreTemperatureK).toBe(12_000_000);
  });
});
