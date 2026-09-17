import { describe, it, expect } from "vitest";
import { applyNeighborGravity, HYDROGEN_MASS_KG, type CollidingAtom } from "./atomPhysics";

function atom(x: number, y: number): CollidingAtom {
  return { x, y, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG, ionized: false };
}

describe("applyNeighborGravity", () => {
  it("leaves acceleration uncapped by default", () => {
    const a = atom(0, 0);
    const b = atom(0.001, 0);
    applyNeighborGravity([a, b], 1, 1, 1e42, 4);
    // Uncapped accel at this separation is ~6927 px/sec^2 (see spec worksheet) — well above 4000.
    expect(Math.abs(a.vx)).toBeGreaterThan(4000);
  });

  it("clamps acceleration to maxAccel when provided", () => {
    const a = atom(0, 0);
    const b = atom(0.001, 0);
    applyNeighborGravity([a, b], 1, 1, 1e42, 4, 4000);
    expect(a.vx).toBeCloseTo(4000, 5);
  });

  it("does not clamp accelerations already below maxAccel", () => {
    const a = atom(0, 0);
    const b = atom(200, 0);
    applyNeighborGravity([a, b], 1, 1, 1e42, 4, 4000);
    expect(a.vx).toBeCloseTo(2.769626121602309, 5);
  });
});
