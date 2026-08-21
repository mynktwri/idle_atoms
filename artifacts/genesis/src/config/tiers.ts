export interface ChamberConfig {
  id: string;
  title: string;
}

export interface TierConfig {
  level: number;
  name: string;
  /** Lifetime energy required to reach this tier, in eV. */
  lifetimeEnergyReq: number;
  unlocksDescription: string;
  /** Chambers unlocked at this tier. Earlier tiers' chambers keep running once unlocked. */
  chambers: ChamberConfig[];
}

/**
 * Four tiers, each unlocking its own chamber(s). Tier 3 (Solar System) is the
 * only tier with two chambers, unlocked together. Thresholds still ride the
 * eV ladder: the player crosses into keV by tier 3 and MeV at tier 4, so the
 * resource readout's unit visibly slides as the universe grows.
 */
export const TIERS: TierConfig[] = [
  {
    level: 1,
    name: "Atomic",
    lifetimeEnergyReq: 0,              // eV
    unlocksDescription: "Reaction Chamber",
    chambers: [{ id: "reaction", title: "Reaction Chamber" }]
  },
  {
    level: 2,
    name: "Molecular",
    lifetimeEnergyReq: 150,            // 150 eV
    unlocksDescription: "Fusion Chamber",
    chambers: [{ id: "fusion", title: "Fusion Chamber" }]
  },
  {
    level: 3,
    name: "Solar System",
    lifetimeEnergyReq: 8000,           // 8.00 keV
    unlocksDescription: "Progress Window + Creation Window",
    chambers: [
      { id: "solar-progress", title: "Progress Window" },
      { id: "solar-creation", title: "Creation Window" }
    ]
  },
  {
    level: 4,
    name: "Galactic",
    lifetimeEnergyReq: 4000000,        // 4.00 MeV
    unlocksDescription: "Black Hole Chamber; prestige becomes available",
    chambers: [{ id: "blackhole", title: "Black Hole Chamber" }]
  }
];
