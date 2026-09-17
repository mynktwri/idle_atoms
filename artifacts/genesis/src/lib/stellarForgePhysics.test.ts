import { describe, it, expect } from "vitest";
import {
  applyCentralPull,
  applyForgeGravity,
  HYDROGEN_MASS_KG,
  MAX_ACCEL_PER_PAIR,
  type ForgeAtom,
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
