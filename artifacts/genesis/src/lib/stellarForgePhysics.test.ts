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
