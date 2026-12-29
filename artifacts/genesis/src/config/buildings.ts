export interface BuildingConfig {
  id: string;
  name: string;
  description: string;
  baseCost: number;     // cost of first purchase, in eV
  costScaling: number;  // multiplier per purchase (1.15 standard)
  baseOutput: number;   // eV/sec per building (base, before upgrades)
  unlockTier: number;   // which tier unlocks this building (1–4)
  matterOutput?: number; // matter/sec if it produces matter too
  atomsPerSec?: number;  // atoms/sec streamed into each enabled chamber, per building
}

/** Each Injector Throughput upgrade adds this much to the injector's atom rate (additive). */
export const INJECTOR_THROUGHPUT_STEP = 0.1;

/**
 * The ladder starts at eV — a first Atom Collider costs about what two
 * excitation reactions pay out — and climbs into the MeV range by tier 4.
 * Every cost and output is rendered through `formatEnergy`, so the unit shown
 * slides up (eV → keV → MeV) on its own as the numbers grow.
 *
 * Matter isn't produced by anything here yet — per the four-tier progression
 * plan, matter only becomes producible once Tier 3's fusion stabilizes.
 */
export const BUILDINGS: BuildingConfig[] = [
  {
    id: "atom-collider",
    name: "Atom Collider",
    description: "Smashes atoms together to generate quantum sparks.",
    baseCost: 15,        // 15 eV
    costScaling: 1.15,
    baseOutput: 0.15,    // eV/s
    unlockTier: 1
  },
  {
    id: "accelerated-fusion",
    name: "Accelerated Fusion",
    description: "Fuses atoms into stable molecules at high throughput.",
    baseCost: 200,       // 200 eV
    costScaling: 1.15,
    baseOutput: 1.6,     // eV/s
    unlockTier: 2
  },
  {
    id: "accretion-collector",
    name: "Accretion Collector",
    description: "Gathers dust and gas from the fusion afterglow into a matter stream.",
    baseCost: 10000,     // 10.0 keV
    costScaling: 1.15,
    baseOutput: 5,       // eV/s
    unlockTier: 3,
    matterOutput: 0.05
  },
  {
    id: "atom-injector",
    name: "Atom Injector",
    description: "Feeds a steady stream of atoms into every enabled chamber.",
    baseCost: 150 * 1.15, // 1.15× the Fusion Chamber's tier 2 threshold (150 eV)
    costScaling: 1.15,
    baseOutput: 0,
    unlockTier: 2,
    atomsPerSec: 1
  }
];
