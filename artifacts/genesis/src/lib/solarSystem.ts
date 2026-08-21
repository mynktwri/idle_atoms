/**
 * Tier 3 solar system generation. Real astronomy gives a genuine reason to
 * tie planet-count requirements to star type: hot/massive stars blow away
 * their protoplanetary disk faster (shorter-lived disk -> fewer, larger
 * planets), while cooler, longer-lived stars retain disk material longer
 * (more planets form). Exact counts below are PLACEHOLDER balance numbers
 * layered on that real relationship — tune freely.
 */

export type SpectralClass = "O" | "B" | "A" | "F" | "G" | "K" | "M";

export interface SpectralClassConfig {
  id: SpectralClass;
  name: string;
  /** Roll weight — hotter/rarer classes are less common, matches real stellar population statistics loosely. */
  weight: number;
  minPlanets: number;
  maxPlanets: number;
}

export const SPECTRAL_CLASSES: SpectralClassConfig[] = [
  { id: "O", name: "O-type (blue giant)", weight: 1, minPlanets: 2, maxPlanets: 3 },
  { id: "B", name: "B-type (blue-white)", weight: 2, minPlanets: 2, maxPlanets: 4 },
  { id: "A", name: "A-type (white)", weight: 4, minPlanets: 3, maxPlanets: 5 },
  { id: "F", name: "F-type (yellow-white)", weight: 6, minPlanets: 3, maxPlanets: 6 },
  { id: "G", name: "G-type (yellow, Sun-like)", weight: 8, minPlanets: 4, maxPlanets: 10 },
  { id: "K", name: "K-type (orange)", weight: 10, minPlanets: 4, maxPlanets: 9 },
  { id: "M", name: "M-type (red dwarf)", weight: 15, minPlanets: 4, maxPlanets: 8 },
];

export function rollSpectralClass(): SpectralClass {
  const totalWeight = SPECTRAL_CLASSES.reduce((sum, c) => sum + c.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const c of SPECTRAL_CLASSES) {
    roll -= c.weight;
    if (roll <= 0) return c.id;
  }
  return SPECTRAL_CLASSES[SPECTRAL_CLASSES.length - 1].id;
}

export function requiredPlanetsFor(spectralClass: SpectralClass): number {
  const cfg = SPECTRAL_CLASSES.find(c => c.id === spectralClass)!;
  return cfg.minPlanets + Math.floor(Math.random() * (cfg.maxPlanets - cfg.minPlanets + 1));
}

/** 0-8 random comets/asteroids per system, per the design spec. Bonus content, not gating. */
export function rollSmallBodyCount(): number {
  return Math.floor(Math.random() * 9); // 0-8 inclusive
}

export type BodyType = "planet" | "gas-giant" | "ice-giant" | "comet" | "asteroid";
export type GrowthStage = "seed" | "planetesimal" | "protoplanet" | "differentiated" | "cleared";

/** Real deuterium-burning boundary between planet and brown dwarf — not a placeholder. */
export const MAX_PLANET_MASS_JUPITER = 13;

/** PLACEHOLDER — mass (Jupiter masses) needed to reach each growth stage. Tune freely. */
export const GROWTH_STAGE_THRESHOLDS: Record<GrowthStage, number> = {
  seed: 0,
  planetesimal: 0.5,
  protoplanet: 2,
  differentiated: 6,
  cleared: MAX_PLANET_MASS_JUPITER,
};

const STAGE_ORDER: GrowthStage[] = ["seed", "planetesimal", "protoplanet", "differentiated", "cleared"];

export function stageForMass(massJupiter: number): GrowthStage {
  let stage: GrowthStage = "seed";
  for (const s of STAGE_ORDER) {
    if (massJupiter >= GROWTH_STAGE_THRESHOLDS[s]) stage = s;
  }
  return stage;
}

export interface CelestialBody {
  id: string;
  type: BodyType;
  stage: GrowthStage;
  massJupiter: number;
  createdAt: number;
}

export interface SolarSystem {
  id: string;
  spectralClass: SpectralClass;
  requiredPlanets: number;
  planets: CelestialBody[];
  smallBodies: CelestialBody[];
  startedAt: number;
  completedAt?: number;
}

let bodyCounter = 0;
function nextBodyId(prefix: string): string {
  bodyCounter += 1;
  return `${prefix}-${bodyCounter}`;
}

export function createSolarSystem(id: string, now: number): SolarSystem {
  const spectralClass = rollSpectralClass();
  const requiredPlanets = requiredPlanetsFor(spectralClass);
  const smallBodyCount = rollSmallBodyCount();
  const smallBodies: CelestialBody[] = Array.from({ length: smallBodyCount }, () => ({
    id: nextBodyId("small"),
    type: Math.random() < 0.5 ? "comet" : "asteroid",
    stage: "cleared",
    massJupiter: 0,
    createdAt: now,
  }));

  return {
    id,
    spectralClass,
    requiredPlanets,
    planets: [],
    smallBodies,
    startedAt: now,
  };
}

export function isSystemComplete(system: SolarSystem): boolean {
  return system.planets.length >= system.requiredPlanets &&
    system.planets.every(p => p.stage === "cleared");
}
