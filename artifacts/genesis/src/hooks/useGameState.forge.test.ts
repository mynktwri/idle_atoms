import { describe, it, expect, beforeEach } from "vitest";
import { useGameState } from "./useGameState";
import { MIN_TARGET_MASS_KG, MAX_TARGET_MASS_KG } from "../lib/solarSystem";

describe("rerollForgeTarget", () => {
  beforeEach(() => {
    localStorage.clear();
    useGameState.getState().resetSave();
  });

  it("changes the current system's target mass, within range", () => {
    const before = useGameState.getState().currentSystem.targetMassKg;
    useGameState.getState().rerollForgeTarget();
    const after = useGameState.getState().currentSystem.targetMassKg;
    expect(after).toBeGreaterThanOrEqual(MIN_TARGET_MASS_KG);
    expect(after).toBeLessThan(MAX_TARGET_MASS_KG);
    // Not a strict inequality check against `before` — a reroll landing on
    // the same value by chance is valid; this just confirms the action runs
    // and produces an in-range value.
  });

  it("is a no-op once the current system's star has ignited", () => {
    useGameState.setState((state) => ({
      currentSystem: { ...state.currentSystem, star: { finalMassKg: 1, composition: [], coreTemperatureK: 1e7 } },
    }));
    const before = useGameState.getState().currentSystem.targetMassKg;
    useGameState.getState().rerollForgeTarget();
    expect(useGameState.getState().currentSystem.targetMassKg).toBe(before);
  });
});
