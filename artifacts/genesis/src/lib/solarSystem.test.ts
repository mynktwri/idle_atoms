import { describe, it, expect } from "vitest";
import { createSolarSystem, rollTargetMassKg, MIN_TARGET_MASS_KG, MAX_TARGET_MASS_KG } from "./solarSystem";

describe("rollTargetMassKg", () => {
  it("returns a value within the placeholder mass range", () => {
    for (let i = 0; i < 20; i++) {
      const mass = rollTargetMassKg();
      expect(mass).toBeGreaterThanOrEqual(MIN_TARGET_MASS_KG);
      expect(mass).toBeLessThan(MAX_TARGET_MASS_KG);
    }
  });
});

describe("createSolarSystem", () => {
  it("rolls a target mass within range for a new system", () => {
    const system = createSolarSystem("system-1", 0);
    expect(system.targetMassKg).toBeGreaterThanOrEqual(MIN_TARGET_MASS_KG);
    expect(system.targetMassKg).toBeLessThan(MAX_TARGET_MASS_KG);
  });
});
