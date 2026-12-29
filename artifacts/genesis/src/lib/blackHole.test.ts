import { describe, it, expect } from "vitest";
import {
  createBlackHole, energyToMassKg, feedEnergy, feedSystem, tickBlackHoleDecay,
  isSupermassive, accretionDiskFraction, SUPERMASSIVE_THRESHOLD_KG, SYSTEM_FEED_MASS_KG,
  BLACKHOLE_DECAY_RATE_PER_SEC, BLACKHOLE_DECAY_ENERGY_SCALE, massKgToEnergyEv,
} from "./blackHole";

describe("createBlackHole", () => {
  it("starts at zero mass", () => {
    expect(createBlackHole().massKg).toBe(0);
  });
});

describe("energyToMassKg", () => {
  it("is zero for zero energy", () => {
    expect(energyToMassKg(0)).toBe(0);
  });
  it("scales linearly with energy (E=mc^2 is linear in E)", () => {
    const one = energyToMassKg(1_000_000);
    const ten = energyToMassKg(10_000_000);
    expect(ten / one).toBeCloseTo(10, 6);
  });
});

describe("feedEnergy", () => {
  it("increases mass by energyToMassKg(energyEv)", () => {
    const bh = createBlackHole();
    const fed = feedEnergy(bh, 5_000_000);
    expect(fed.massKg).toBeCloseTo(energyToMassKg(5_000_000), 10);
  });
});

describe("feedSystem", () => {
  it("adds a flat SYSTEM_FEED_MASS_KG boost", () => {
    const bh = createBlackHole();
    const fed = feedSystem(bh);
    expect(fed.massKg).toBe(SYSTEM_FEED_MASS_KG);
  });
});

describe("tickBlackHoleDecay", () => {
  it("does nothing at zero mass", () => {
    const { blackHole, energyEv } = tickBlackHoleDecay(createBlackHole(), 1);
    expect(blackHole.massKg).toBe(0);
    expect(energyEv).toBe(0);
  });

  it("decays mass proportionally and emits collectible energy", () => {
    const bh: import("./blackHole").BlackHole = { massKg: 1000 };
    const { blackHole, energyEv } = tickBlackHoleDecay(bh, 1);
    const expectedDecay = 1000 * BLACKHOLE_DECAY_RATE_PER_SEC * 1;
    expect(blackHole.massKg).toBeCloseTo(1000 - expectedDecay, 10);
    expect(energyEv).toBeCloseTo(massKgToEnergyEv(expectedDecay) * BLACKHOLE_DECAY_ENERGY_SCALE, 10);
  });

  it("never decays below zero", () => {
    const bh: import("./blackHole").BlackHole = { massKg: 0.00001 };
    const { blackHole } = tickBlackHoleDecay(bh, 1_000_000);
    expect(blackHole.massKg).toBe(0);
  });
});

describe("isSupermassive", () => {
  it("is false below the threshold and true at/above it", () => {
    expect(isSupermassive({ massKg: SUPERMASSIVE_THRESHOLD_KG * 0.99 })).toBe(false);
    expect(isSupermassive({ massKg: SUPERMASSIVE_THRESHOLD_KG })).toBe(true);
  });
});

describe("accretionDiskFraction", () => {
  it("is 0 at zero mass and saturates at 1 at/above the supermassive threshold", () => {
    expect(accretionDiskFraction({ massKg: 0 })).toBe(0);
    expect(accretionDiskFraction({ massKg: SUPERMASSIVE_THRESHOLD_KG })).toBe(1);
    expect(accretionDiskFraction({ massKg: SUPERMASSIVE_THRESHOLD_KG * 10 })).toBe(1);
  });
});

import { stardustFromBlackHoleMass, tickUniverseMass, isBigBangTriggered, STARDUST_MASS_DIVISOR, UNIVERSE_MASS_BASE_RATE, BIG_BANG_THRESHOLD_KG, type PrestigedBlackHoleEntry } from "./blackHole";

describe("stardustFromBlackHoleMass", () => {
  it("is 0 below one divisor of mass", () => {
    expect(stardustFromBlackHoleMass(STARDUST_MASS_DIVISOR * 0.99)).toBe(0);
  });
  it("matches the sqrt-of-ratio shape", () => {
    expect(stardustFromBlackHoleMass(STARDUST_MASS_DIVISOR * 4)).toBe(2);
  });
});

describe("tickUniverseMass", () => {
  it("does not accrue trickle with 0 or 1 entries", () => {
    expect(tickUniverseMass([], 500, 1)).toBe(500);
    const one: PrestigedBlackHoleEntry[] = [{ massKg: 1000, prestigedAt: 0 }];
    expect(tickUniverseMass(one, 500, 1)).toBe(500);
  });

  it("accrues trickle proportional to each entry's share of the largest entry once there are 2+", () => {
    const entries: PrestigedBlackHoleEntry[] = [
      { massKg: 1000, prestigedAt: 0 },
      { massKg: 500, prestigedAt: 0 },
    ];
    const dt = 1;
    const expectedTrickle = (1000 / 1000) * UNIVERSE_MASS_BASE_RATE * dt + (500 / 1000) * UNIVERSE_MASS_BASE_RATE * dt;
    expect(tickUniverseMass(entries, 0, dt) / expectedTrickle).toBeCloseTo(1, 6);
  });

  it("is a no-op when the largest recorded mass is 0", () => {
    const entries: PrestigedBlackHoleEntry[] = [{ massKg: 0, prestigedAt: 0 }, { massKg: 0, prestigedAt: 0 }];
    expect(tickUniverseMass(entries, 42, 1)).toBe(42);
  });
});

describe("isBigBangTriggered", () => {
  it("is false below the threshold and true at/above it", () => {
    expect(isBigBangTriggered(BIG_BANG_THRESHOLD_KG * 0.99)).toBe(false);
    expect(isBigBangTriggered(BIG_BANG_THRESHOLD_KG)).toBe(true);
  });
});
