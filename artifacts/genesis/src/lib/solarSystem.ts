/**
 * Tier 3 solar system generation. Real astronomy gives a genuine reason to
 * tie planet-count requirements to star type: hot/massive stars blow away
 * their protoplanetary disk faster (shorter-lived disk -> fewer, larger
 * planets), while cooler, longer-lived stars retain disk material longer
 * (more planets form). Exact counts below are PLACEHOLDER balance numbers
 * layered on that real relationship — tune freely.
 */

export type SpectralClass = "O" | "B" | "A" | "F" | "G" | "K" | "M";

/**
 * Real main-sequence mass boundaries (in solar masses) per spectral class —
 * not a placeholder, this is the standard astronomical classification. A
 * star's class is now determined by the Stellar Forge's `finalMassKg`
 * output, not rolled randomly.
 */
export interface SpectralClassConfig {
  id: SpectralClass;
  name: string;
  minSolarMasses: number; // inclusive lower bound
  minPlanets: number;
  maxPlanets: number;
}

export const SOLAR_MASS_KG = 1.989e30;

// ---------------------------------------------------------------------------
// TARGET MASS ROLL — a display-only goal shown by the Stellar Forge. Ignition
// itself is gated purely on core temperature (see
// docs/superpowers/specs/2026-08-20-stellar-forge-design.md); this just gives
// the player something to aim for.
// ---------------------------------------------------------------------------
export const MIN_TARGET_MASS_KG = 5e29; // tunable placeholder
export const MAX_TARGET_MASS_KG = 4.5e30; // tunable placeholder

export function rollTargetMassKg(): number {
  return MIN_TARGET_MASS_KG + Math.random() * (MAX_TARGET_MASS_KG - MIN_TARGET_MASS_KG);
}

export const SPECTRAL_CLASSES: SpectralClassConfig[] = [
  { id: "M", name: "M-type (red dwarf)", minSolarMasses: 0, minPlanets: 4, maxPlanets: 8 },
  { id: "K", name: "K-type (orange)", minSolarMasses: 0.45, minPlanets: 4, maxPlanets: 9 },
  { id: "G", name: "G-type (yellow, Sun-like)", minSolarMasses: 0.8, minPlanets: 4, maxPlanets: 10 },
  { id: "F", name: "F-type (yellow-white)", minSolarMasses: 1.04, minPlanets: 3, maxPlanets: 6 },
  { id: "A", name: "A-type (white)", minSolarMasses: 1.4, minPlanets: 3, maxPlanets: 5 },
  { id: "B", name: "B-type (blue-white)", minSolarMasses: 2.1, minPlanets: 2, maxPlanets: 4 },
  { id: "O", name: "O-type (blue giant)", minSolarMasses: 16, minPlanets: 2, maxPlanets: 3 },
];

/** Classifies a star by its real ignited mass — hotter/more massive stars get fewer required planets (shorter-lived protoplanetary disk). */
export function spectralClassForMass(massKg: number): SpectralClass {
  const solarMasses = massKg / SOLAR_MASS_KG;
  let result: SpectralClassConfig = SPECTRAL_CLASSES[0];
  for (const c of SPECTRAL_CLASSES) {
    if (solarMasses >= c.minSolarMasses) result = c;
  }
  return result.id;
}

export function requiredPlanetsFor(spectralClass: SpectralClass): number {
  const cfg = SPECTRAL_CLASSES.find(c => c.id === spectralClass)!;
  return cfg.minPlanets + Math.floor(Math.random() * (cfg.maxPlanets - cfg.minPlanets + 1));
}

/** 0-8 random comets/asteroids per system, per the design spec. Bonus content, not gating. */
const MAX_SMALL_BODIES = 8;
export function rollSmallBodyCount(): number {
  return Math.floor(Math.random() * (MAX_SMALL_BODIES + 1));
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

/**
 * Emitted by the Stellar Forge chamber on ignition (see
 * docs/superpowers/specs/2026-08-20-stellar-forge-design.md). This is the
 * integration contract between that chamber and this module — field names
 * and types must match that spec's `IgnitedStar` exactly.
 */
export interface IgnitedStar {
  finalMassKg: number;
  composition: { element: string; fraction: number }[];
  coreTemperatureK: number;
}

export interface SolarSystem {
  id: string;
  /** null until the Stellar Forge ignites a star for this system. */
  star: IgnitedStar | null;
  /** Display-only goal for the Stellar Forge — rolled at system creation, re-rolled by "New Star". Ignition is gated on core temperature, never on hitting this. */
  targetMassKg: number;
  spectralClass: SpectralClass | null;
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

/** A system starts empty and unignited — no star, no planets, no small bodies until the Stellar Forge fires. */
export function createSolarSystem(id: string, now: number): SolarSystem {
  return {
    id,
    star: null,
    spectralClass: null,
    requiredPlanets: 0,
    planets: [],
    smallBodies: [],
    startedAt: now,
    targetMassKg: rollTargetMassKg(),
  };
}

/** Called once the Stellar Forge hands off an ignited star — rolls the spectral class (by real mass), required planet count, and small bodies. */
export function applyIgnitedStar(system: SolarSystem, ignitedStar: IgnitedStar, now: number): SolarSystem {
  const spectralClass = spectralClassForMass(ignitedStar.finalMassKg);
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
    ...system,
    star: ignitedStar,
    spectralClass,
    requiredPlanets,
    smallBodies,
  };
}

export function isSystemComplete(system: SolarSystem): boolean {
  return system.star !== null &&
    system.planets.length >= system.requiredPlanets &&
    system.planets.every(p => p.stage === "cleared");
}
