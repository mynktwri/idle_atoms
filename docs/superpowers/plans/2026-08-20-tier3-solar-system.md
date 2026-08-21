# Tier 3 Solar System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Tier 3's two chambers (Progress Window + Creation Window) — star ignition via the Stellar Forge (built separately, see Amendment below), planet/small-body accretion via matter spent in the Creation Window's Planets tab, and a passive left-to-right Progress Window display — with completed systems feeding a counter that Tier 4 will consume.

**Architecture:** New pure-data/logic module (`lib/solarSystem.ts`) holds system generation, growth, and completion logic, independent of React — mirrors the existing `lib/fusionChain.ts` + `lib/fusionPhysics.ts` split (data/physics separate from the component that renders it). Game state gains `currentSystem` / `completedSystemsCount` / `completedSystemsSummary` plus actions, following the existing zustand `useGameState` pattern. Two new chamber components (`SolarProgressWindow.tsx`, `CreationWindow.tsx`) register into the existing `ChamberHost` registry under the already-reserved `solar-progress` / `solar-creation` ids from `config/tiers.ts`. Matter's growth-feed is tick-driven (matter production rate divided across active bodies, same 200ms cadence as the rest of the economy) rather than per-mote collision physics — the Creation Window's drifting-dust visualization is cosmetic flow toward whichever body is growing, not the thing computing mass (this keeps the mechanic implementable now; see Task 5 for the exact split between "real" state math and "cosmetic" animation).

**Tech Stack:** React + TypeScript, zustand (existing `useGameState` store), Canvas 2D (matches `FusionWindow.tsx`'s renderer, no WebGL). No test framework exists in this repo — verification is `npx tsc --noEmit` + `npm run build` + manual visual check via the running dev server, matching how Tier 1/2 were verified.

**Spec:** `docs/superpowers/specs/2026-08-20-tier3-tier4-design.md` (Tier 3 section)

**Amendment (post Task 1/2):** A separate design/implementation effort produced `docs/superpowers/specs/2026-08-20-stellar-forge-design.md`, a real physics-based Stellar Forge chamber (gravity-well + compression physics, temperature model, Kelvin-threshold ignition) that replaces this plan's original "instant auto-rolled star" placeholder. That effort owns and is building `lib/stellarForgePhysics.ts` and `components/StellarForgeWindow.tsx` directly — this plan does NOT create those files. This plan's job, per that spec's own scoping ("system generation... remains a separate follow-up spec", "That doc's Planetary Accretion section, data model, and Progress Window design are unaffected... and remain the source of truth"), is the *glue*: a system no longer gets a star at creation; instead it starts unignited and only gains a `spectralClass`/`requiredPlanets` once the Stellar Forge hands off an `IgnitedStar` (mapped to a spectral class by real stellar mass, not random weight). Tasks 1, 3, 4, 5, 6 below reflect this amendment; Tasks 2 (already committed) is unaffected.

## Global Constraints

- All balance numbers (planet-count ranges, growth rates, matter costs) are placeholders per the spec — implement them as named constants in one place per file, never inline magic numbers, so they're easy to retune later.
- Planet mass is capped at 13 Jupiter masses (`MAX_PLANET_MASS_JUPITER = 13`) — this is a real physical constant (deuterium-burning boundary), not a placeholder; don't let it drift when tuning other numbers.
- Completed systems persist only as lightweight summaries (`{ id, spectralClass, planetCount, completedAt }`), never full body arrays, per the spec's storage-growth concern.
- Follow the existing code style: no comments explaining *what* code does, only *why* when non-obvious (see any existing file for tone).
- No test framework — verify each task with `npx tsc --noEmit`, `npm run build`, and where UI is involved, a description of what to visually check in the running dev server (the user runs their own dev server; don't launch a separate one that could conflict — see Task 7).

---

### Task 1: Solar system data model and generation logic

**Files:**
- Create: `artifacts/genesis/src/lib/solarSystem.ts`

**Interfaces:**
- Produces: `SpectralClass` type, `SPECTRAL_CLASSES` config array, `spectralClassForMass(massKg: number): SpectralClass`, `requiredPlanetsFor(spectralClass: SpectralClass): number`, `rollSmallBodyCount(): number`, `type BodyType`, `type GrowthStage`, `GROWTH_STAGE_THRESHOLDS: Record<GrowthStage, number>` (mass-in-Jupiter-masses needed to reach that stage), `stageForMass(massJupiter: number): GrowthStage`, `type CelestialBody`, `type IgnitedStar`, `type SolarSystem`, `createSolarSystem(id: string, now: number): SolarSystem`, `applyIgnitedStar(system: SolarSystem, ignitedStar: IgnitedStar, now: number): SolarSystem`, `isSystemComplete(system: SolarSystem): boolean`, `MAX_PLANET_MASS_JUPITER` constant.
- Consumes: nothing (pure data/logic module, no imports from game state or React). `IgnitedStar`'s shape is fixed by `docs/superpowers/specs/2026-08-20-stellar-forge-design.md` (a separately-built chamber emits it) — this task defines the type as the integration contract; do not add fields the Forge spec doesn't emit.

- [ ] **Step 1: Write `solarSystem.ts` with the spectral class table and roll functions**

```typescript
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

const SOLAR_MASS_KG = 1.989e30;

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
```

- [ ] **Step 2: Append growth stage, body types, and mass cap**

```typescript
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
```

- [ ] **Step 3: Append `CelestialBody`, `IgnitedStar`, `SolarSystem`, `createSolarSystem`, and `applyIgnitedStar`**

```typescript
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
```

- [ ] **Step 4: Typecheck**

Run: `cd artifacts/genesis && npx tsc --noEmit`
Expected: no errors (this file has no dependents yet, so it must be self-consistent on its own).

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/lib/solarSystem.ts
git commit -m "Add Tier 3 solar system generation and growth-stage logic"
```

---

### Task 2: Matter-producing Tier 3 building

**Files:**
- Modify: `artifacts/genesis/src/config/buildings.ts`

**Interfaces:**
- Consumes: existing `BuildingConfig` interface (`id, name, description, baseCost, costScaling, baseOutput, unlockTier, matterOutput?`).
- Produces: a new building entry with `id: "accretion-collector"`, `unlockTier: 3`, `matterOutput` set — this is what later tasks read via `state.buildings["accretion-collector"]` and `computeRates(state).matterDelta`.

**Context:** `matterOutput` already exists on `BuildingConfig` (currently unused since Tier 2's building has none) and `lib/gameLogic.ts`'s `computeRates` already sums `matterOutput * count` into `matterDelta`, which `useGameState.tick` already applies to `state.matter` — so matter production requires zero game-state code changes, just a building entry that becomes available at Tier 3. This matches the spec's "matter economy" section: Tier 3 buildings tap Fusion Chamber output because the building is priced in eV, which by Tier 3 is dominated by Fusion Chamber production.

- [ ] **Step 1: Add the building entry**

Edit `artifacts/genesis/src/config/buildings.ts`, add after the `accelerated-fusion` entry:

```typescript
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
```

- [ ] **Step 2: Typecheck and build**

Run: `cd artifacts/genesis && npx tsc --noEmit && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/config/buildings.ts
git commit -m "Add Tier 3 matter-producing building"
```

---

### Task 3: Game state — current system, completed systems, and actions

**Files:**
- Modify: `artifacts/genesis/src/hooks/useGameState.ts`

**Interfaces:**
- Consumes: `createSolarSystem`, `applyIgnitedStar`, `isSystemComplete`, `stageForMass`, `MAX_PLANET_MASS_JUPITER`, `CelestialBody`, `IgnitedStar`, `SolarSystem` from `../lib/solarSystem` (Task 1).
- Produces: `GameState.currentSystem: SolarSystem`, `GameState.completedSystemsCount: number`, `GameState.completedSystemsSummary: { id: string; spectralClass: string; planetCount: number; completedAt: number }[]`, `igniteCurrentSystem(ignitedStar: IgnitedStar): void`, `seedPlanet(): void`, `feedBody(bodyId: string): void`, `tickSystemGrowth(dt: number): void` — the separately-built Stellar Forge chamber calls `igniteCurrentSystem` (via `useGameState(s => s.igniteCurrentSystem)`, the same pattern `FusionWindow.tsx` uses for `addFusionEnergy`) once it fires ignition; later tasks in this plan (the Planets tab) call `seedPlanet`/`feedBody` and rely on `tickSystemGrowth` running every game tick. A system with `star === null` cannot seed or grow planets — `seedPlanet`/`tickSystemGrowth` are no-ops until ignition.

**Note on `now`:** this codebase's `Date.now()` is available in normal React code (only Workflow scripts forbid it) — `createSolarSystem` takes `now` explicitly so it stays a pure function; call sites pass `Date.now()`.

- [ ] **Step 1: Import and extend `GameState` interface**

Edit `artifacts/genesis/src/hooks/useGameState.ts`, add to the imports:

```typescript
import { createSolarSystem, applyIgnitedStar, isSystemComplete, stageForMass, MAX_PLANET_MASS_JUPITER, type SolarSystem, type IgnitedStar } from "../lib/solarSystem";
```

Add to the `GameState` interface, after the fusion fields:

```typescript
  // Tier 3 solar system state
  currentSystem: SolarSystem;
  completedSystemsCount: number;
  completedSystemsSummary: { id: string; spectralClass: string; planetCount: number; completedAt: number }[];

  igniteCurrentSystem: (ignitedStar: IgnitedStar) => void;
  seedPlanet: () => void;
  feedBody: (bodyId: string) => void;
  tickSystemGrowth: (dt: number) => void;
```

- [ ] **Step 2: Extend `initialState`**

```typescript
  currentSystem: createSolarSystem("system-1", 0),
  completedSystemsCount: 0,
  completedSystemsSummary: [] as { id: string; spectralClass: string; planetCount: number; completedAt: number }[],
```

(`now: 0` at module load is fine — it's only used for the `startedAt`/`createdAt` display fields, not gameplay logic.)

- [ ] **Step 3: Add `SEED_PLANET_MATTER_COST`, `GROWTH_MATTER_PER_SEC`, and `FEED_BURST_JUPITER` constants**

Add near the top of the file, after the existing imports:

```typescript
// Tier 3 balance constants — PLACEHOLDER, tune freely. Exported so the
// Creation Window UI (SolarCreationWindow.tsx) can display/gate on the same
// values instead of redeclaring them.
export const SEED_PLANET_MATTER_COST = 5;
const GROWTH_MATTER_PER_SEC = 0.2; // matter consumed per second per actively-growing (non-cleared) planet
const FEED_BURST_JUPITER = 0.3;    // manual click growth burst
export const FEED_BURST_MATTER_COST = 2;
```

- [ ] **Step 4: Implement `igniteCurrentSystem`, `seedPlanet`, `feedBody`, `tickSystemGrowth`**

Add inside the store body, after `addFusionEnergy`:

```typescript
      igniteCurrentSystem: (ignitedStar: IgnitedStar) => {
        set((state) => {
          if (state.currentSystem.star !== null) return state; // already ignited, ignore
          return { currentSystem: applyIgnitedStar(state.currentSystem, ignitedStar, Date.now()) };
        });
      },

      seedPlanet: () => {
        set((state) => {
          if (state.currentSystem.star === null) return state; // no star yet — nothing to build around
          if (state.matter < SEED_PLANET_MATTER_COST) return state;
          if (state.currentSystem.planets.length >= state.currentSystem.requiredPlanets) return state;

          const newPlanet = {
            id: `planet-${state.currentSystem.id}-${state.currentSystem.planets.length + 1}`,
            type: "planet" as const,
            stage: "seed" as const,
            massJupiter: 0,
            createdAt: Date.now(),
          };

          return {
            matter: state.matter - SEED_PLANET_MATTER_COST,
            currentSystem: {
              ...state.currentSystem,
              planets: [...state.currentSystem.planets, newPlanet],
            },
          };
        });
      },

      feedBody: (bodyId: string) => {
        set((state) => {
          if (state.matter < FEED_BURST_MATTER_COST) return state;
          const planet = state.currentSystem.planets.find(p => p.id === bodyId);
          if (!planet || planet.stage === "cleared") return state;

          const massJupiter = Math.min(MAX_PLANET_MASS_JUPITER, planet.massJupiter + FEED_BURST_JUPITER);
          const updatedPlanets = state.currentSystem.planets.map(p =>
            p.id === bodyId ? { ...p, massJupiter, stage: stageForMass(massJupiter) } : p
          );

          return {
            matter: state.matter - FEED_BURST_MATTER_COST,
            currentSystem: { ...state.currentSystem, planets: updatedPlanets },
          };
        });
      },

      tickSystemGrowth: (dt: number) => {
        set((state) => {
          const growing = state.currentSystem.planets.filter(p => p.stage !== "cleared");
          if (growing.length === 0) return state;

          const matterAvailable = Math.min(state.matter, GROWTH_MATTER_PER_SEC * growing.length * dt);
          if (matterAvailable <= 0) return state;

          const massGainPerPlanet = (matterAvailable / growing.length) * 0.1; // PLACEHOLDER matter->mass conversion
          const updatedPlanets = state.currentSystem.planets.map(p => {
            if (p.stage === "cleared") return p;
            const massJupiter = Math.min(MAX_PLANET_MASS_JUPITER, p.massJupiter + massGainPerPlanet);
            return { ...p, massJupiter, stage: stageForMass(massJupiter) };
          });

          const updatedSystem = { ...state.currentSystem, planets: updatedPlanets };
          const matter = state.matter - matterAvailable;

          if (isSystemComplete(updatedSystem)) {
            const summary = {
              id: updatedSystem.id,
              spectralClass: updatedSystem.spectralClass!, // isSystemComplete guarantees star/spectralClass are set
              planetCount: updatedSystem.planets.length,
              completedAt: Date.now(),
            };
            return {
              matter,
              currentSystem: createSolarSystem(`system-${state.completedSystemsCount + 2}`, Date.now()),
              completedSystemsCount: state.completedSystemsCount + 1,
              completedSystemsSummary: [...state.completedSystemsSummary, summary],
            };
          }

          return { matter, currentSystem: updatedSystem };
        });
      },
```

- [ ] **Step 5: Wire `tickSystemGrowth` into the existing game loop**

Edit `artifacts/genesis/src/hooks/useGameLoop.ts` — add the call alongside the existing `tick`:

```typescript
    const interval = setInterval(() => {
      const rates = computeRates(state);
      state.tick(rates.energyDelta, rates.matterDelta);
      state.tickSystemGrowth(0.2);
    }, 200);
```

- [ ] **Step 6: Reset `currentSystem`/completed fields on prestige and resetSave**

`resetSave` and `prestige` both do `set({ ...initialState, ... })` already — since `currentSystem`/`completedSystemsCount`/`completedSystemsSummary` are now part of `initialState`, they reset automatically. No code change needed here — just confirm by reading the two `set({...initialState, ...})` call sites after Step 1-4's edits land, to make sure neither one explicitly overrides these new fields back to something else.

- [ ] **Step 7: Typecheck and build**

Run: `cd artifacts/genesis && npx tsc --noEmit && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 8: Commit**

```bash
git add artifacts/genesis/src/hooks/useGameState.ts artifacts/genesis/src/hooks/useGameLoop.ts
git commit -m "Add Tier 3 solar system state: seeding, growth, and completion"
```

---

### Task 4: Progress Window (passive display chamber)

**Files:**
- Create: `artifacts/genesis/src/components/SolarProgressWindow.tsx`

**Interfaces:**
- Consumes: `useGameState` (`currentSystem`, `completedSystemsSummary`), `MAX_PLANET_MASS_JUPITER` from `../lib/solarSystem`.
- Produces: `SolarProgressWindow` component, registered in Task 6.

**Context:** Purely reactive — no rAF/physics loop needed, matches the spec's "reactive-only" call for this chamber. Star sized by spectral class (bigger circle for hotter classes O/B/A, smaller for K/M), planets rendered left-to-right by creation order, small bodies as scattered dots, completed systems as a thumbnail strip below.

- [ ] **Step 1: Write the component**

```typescript
import { useGameState } from "../hooks/useGameState";
import { MAX_PLANET_MASS_JUPITER, type SpectralClass } from "../lib/solarSystem";

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

// Relative star render radius by class (hotter/more massive = bigger), PLACEHOLDER scale.
const STAR_RADIUS_PX: Record<SpectralClass, number> = {
  O: 34, B: 30, A: 26, F: 22, G: 20, K: 17, M: 14,
};
const STAR_COLOR_HEX: Record<SpectralClass, string> = {
  O: "#9bb0ff", B: "#aabfff", A: "#cad7ff", F: "#f8f7ff", G: "#fff4ea", K: "#ffd2a1", M: "#ffb56c",
};

function planetRadiusPx(massJupiter: number): number {
  return 4 + 10 * Math.cbrt(Math.max(0.01, massJupiter) / MAX_PLANET_MASS_JUPITER);
}

export function SolarProgressWindow() {
  const currentSystem = useGameState(s => s.currentSystem);
  const completedSystemsSummary = useGameState(s => s.completedSystemsSummary);

  const laneY = WINDOW_HEIGHT / 2;
  const startX = 60;
  const spacing = (WINDOW_WIDTH - startX - 60) / Math.max(1, currentSystem.requiredPlanets);
  const ignited = currentSystem.star !== null && currentSystem.spectralClass !== null;
  const starR = ignited ? STAR_RADIUS_PX[currentSystem.spectralClass!] : 0;
  const starColor = ignited ? STAR_COLOR_HEX[currentSystem.spectralClass!] : "#333";

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        data-testid="solar-progress-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS }}
        className="relative overflow-hidden bg-black border border-white/10"
      >
        {ignited ? (
          <svg width={WINDOW_WIDTH} height={WINDOW_HEIGHT} className="absolute inset-0">
            <circle cx={startX} cy={laneY} r={starR} fill={starColor} opacity={0.9} />
            <circle cx={startX} cy={laneY} r={starR * 1.6} fill={starColor} opacity={0.15} />
            {currentSystem.planets.map((p, i) => (
              <circle
                key={p.id}
                cx={startX + spacing * (i + 1)}
                cy={laneY}
                r={planetRadiusPx(p.massJupiter)}
                fill={p.stage === "cleared" ? "#66ffcc" : "#7799ff"}
                opacity={p.stage === "seed" ? 0.35 : 1}
              />
            ))}
            {currentSystem.smallBodies.map((b, i) => (
              <circle
                key={b.id}
                cx={startX + 20 + (i * 13) % (WINDOW_WIDTH - startX - 40)}
                cy={laneY + 60 + ((i * 37) % 40) - 20}
                r={2}
                fill="#888"
                opacity={0.6}
              />
            ))}
          </svg>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-muted-foreground uppercase tracking-widest">
            Awaiting ignition in the Stellar Forge
          </div>
        )}
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          PROGRESS WINDOW{ignited ? ` — ${currentSystem.spectralClass}-TYPE` : ""}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-1 w-full" data-testid="completed-systems-strip">
        {completedSystemsSummary.map(s => (
          <div key={s.id} className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/50 bg-card/50 font-mono text-xs">
            <span className="text-muted-foreground uppercase">{s.spectralClass}</span>
            <span className="font-semibold">{s.planetCount}p</span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `cd artifacts/genesis && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/components/SolarProgressWindow.tsx
git commit -m "Add Solar Progress Window chamber"
```

---

### Task 5: Planetary Accretion Panel (the Creation Window's "Planets" tab body)

**Files:**
- Create: `artifacts/genesis/src/components/PlanetaryAccretionPanel.tsx`

**Interfaces:**
- Consumes: `useGameState` (`currentSystem`, `matter`, `seedPlanet`, `feedBody`).
- Produces: `PlanetaryAccretionPanel` component, mounted as one tab of the `CreationWindow` tab container built in Task 6 (not registered directly in `ChamberHost` — the Stellar Forge design's "Placement" section makes `CreationWindow.tsx` the tabbed container that hosts both this panel and the separately-built `StellarForgeWindow`).

**Context:** Per the plan's Architecture note, the drifting-dust animation here is cosmetic (a rAF loop that spawns small particles drifting from the edge toward whichever planet is currently growing fastest, purely visual) — it does NOT compute mass; `tickSystemGrowth` (Task 3) already does that on the 200ms game loop. This keeps the "hybrid idle + active feed" feel without needing per-particle collision physics. Since a system has no star (and thus `requiredPlanets === 0`) until the Stellar Forge ignites it, this panel shows a waiting state until `currentSystem.star !== null`.

- [ ] **Step 1: Write the component**

```typescript
import { useRef, useEffect, useCallback } from "react";
import { useGameState, SEED_PLANET_MATTER_COST, FEED_BURST_MATTER_COST } from "../hooks/useGameState";

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

interface DriftParticle { x: number; y: number; targetX: number; targetY: number; life: number }

export function PlanetaryAccretionPanel() {
  const currentSystem = useGameState(s => s.currentSystem);
  const matter = useGameState(s => s.matter);
  const seedPlanet = useGameState(s => s.seedPlanet);
  const feedBody = useGameState(s => s.feedBody);
  const ignited = currentSystem.star !== null;

  const mountRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<DriftParticle[]>([]);
  const rafRef = useRef(0);
  const prevTRef = useRef(0);
  const spawnAccumRef = useRef(0);
  const growingCountRef = useRef(0);
  growingCountRef.current = currentSystem.planets.filter(p => p.stage !== "cleared").length;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    mount.appendChild(canvas);
    const dpr = window.devicePixelRatio;
    canvas.width = WINDOW_WIDTH * dpr;
    canvas.height = WINDOW_HEIGHT * dpr;

    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);
      if (prevTRef.current === 0) { prevTRef.current = now; return; }
      const dt = Math.min((now - prevTRef.current) / 1000, 0.033);
      prevTRef.current = now;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      spawnAccumRef.current += dt;
      if (spawnAccumRef.current > 0.15 && growingCountRef.current > 0) {
        spawnAccumRef.current = 0;
        particlesRef.current.push({
          x: Math.random() * WINDOW_WIDTH,
          y: 0,
          targetX: WINDOW_WIDTH / 2,
          targetY: WINDOW_HEIGHT / 2,
          life: 1,
        });
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += (p.targetX - p.x) * dt * 0.8;
        p.y += (p.targetY - p.y) * dt * 0.8;
        p.life -= dt * 0.5;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(102,255,204,${p.life})`;
        ctx.beginPath();
        ctx.arc(p.x * dpr, p.y * dpr, 2 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      if (mount.contains(canvas)) mount.removeChild(canvas);
    };
  }, []);

  const handleSeed = useCallback(() => seedPlanet(), [seedPlanet]);

  const canSeed = ignited && matter >= SEED_PLANET_MATTER_COST && currentSystem.planets.length < currentSystem.requiredPlanets;

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        ref={mountRef}
        data-testid="solar-creation-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS }}
        className="relative overflow-hidden bg-black border border-white/10"
      >
        {!ignited && (
          <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-muted-foreground uppercase tracking-widest">
            Ignite a star in the Stellar Forge first
          </div>
        )}
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          PLANETS{ignited ? ` — ${currentSystem.planets.length}/${currentSystem.requiredPlanets}` : ""}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-1 w-full items-center">
        <button
          onClick={handleSeed}
          disabled={!canSeed}
          data-testid="button-seed-planet"
          className={`px-3 py-1.5 rounded-md font-mono text-xs font-bold border ${
            canSeed ? "bg-primary/20 text-primary border-primary/30 hover:bg-primary/30" : "bg-muted text-muted-foreground border-border cursor-not-allowed"
          }`}
        >
          Seed Planet ({SEED_PLANET_MATTER_COST} matter)
        </button>
        {currentSystem.planets.map(p => (
          <button
            key={p.id}
            onClick={() => feedBody(p.id)}
            disabled={matter < FEED_BURST_MATTER_COST || p.stage === "cleared"}
            data-testid={`button-feed-${p.id}`}
            className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/50 bg-card/50 font-mono text-xs disabled:opacity-50"
          >
            <span className="text-muted-foreground uppercase">{p.stage}</span>
            <span className="font-semibold">{(p.massJupiter).toFixed(2)} MJ</span>
          </button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `cd artifacts/genesis && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/components/PlanetaryAccretionPanel.tsx
git commit -m "Add Planetary Accretion Panel (Creation Window Planets tab)"
```

---

### Task 6: Creation Window tab container and chamber registration

**Files:**
- Create: `artifacts/genesis/src/components/CreationWindow.tsx`
- Modify: `artifacts/genesis/src/components/ChamberHost.tsx`

**Interfaces:**
- Consumes: `PlanetaryAccretionPanel` (Task 5), `StellarForgeWindow` from `./StellarForgeWindow` — a component built by a separate, concurrent effort per `docs/superpowers/specs/2026-08-20-stellar-forge-design.md`, NOT created by this task.
- Produces: `CreationWindow` component, registered in `ChamberHost` as `"solar-creation"`; `SolarProgressWindow` (Task 4) registered as `"solar-progress"`.

**Precondition:** this task depends on `artifacts/genesis/src/lib/stellarForgePhysics.ts` and `artifacts/genesis/src/components/StellarForgeWindow.tsx` existing (built by the separate effort referenced above). Before starting, confirm both files exist (`ls artifacts/genesis/src/lib/stellarForgePhysics.ts artifacts/genesis/src/components/StellarForgeWindow.tsx`). If either is missing, report BLOCKED — do not stub out a placeholder `StellarForgeWindow` yourself, since that would conflict with the concurrent effort's own file.

- [ ] **Step 1: Confirm the Stellar Forge files exist**

Run: `ls artifacts/genesis/src/lib/stellarForgePhysics.ts artifacts/genesis/src/components/StellarForgeWindow.tsx`
Expected: both paths print (exist). If not, report BLOCKED with that output — do not proceed.

- [ ] **Step 2: Write the tab container**

Use Radix Tabs the same way `pages/Game.tsx` already does for its Buildings/Upgrades/Prestige tabs (`import * as TabsPrimitive from "@radix-ui/react-tabs"`), so the tab styling matches the rest of the app:

```typescript
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { StellarForgeWindow } from "./StellarForgeWindow";
import { PlanetaryAccretionPanel } from "./PlanetaryAccretionPanel";

export function CreationWindow() {
  return (
    <TabsPrimitive.Root defaultValue="forge" className="flex flex-col">
      <TabsPrimitive.List className="flex border-b border-border/50">
        <TabsPrimitive.Trigger
          value="forge"
          className="flex-1 py-2 text-xs font-mono uppercase tracking-widest
                     text-muted-foreground data-[state=active]:text-primary
                     data-[state=active]:border-b-2 data-[state=active]:border-primary
                     transition-colors"
        >
          Stellar Forge
        </TabsPrimitive.Trigger>
        <TabsPrimitive.Trigger
          value="planets"
          className="flex-1 py-2 text-xs font-mono uppercase tracking-widest
                     text-muted-foreground data-[state=active]:text-accent
                     data-[state=active]:border-b-2 data-[state=active]:border-accent
                     transition-colors"
        >
          Planets
        </TabsPrimitive.Trigger>
      </TabsPrimitive.List>
      <TabsPrimitive.Content value="forge" className="outline-none">
        <StellarForgeWindow />
      </TabsPrimitive.Content>
      <TabsPrimitive.Content value="planets" className="outline-none">
        <PlanetaryAccretionPanel />
      </TabsPrimitive.Content>
    </TabsPrimitive.Root>
  );
}
```

If `StellarForgeWindow`'s actual export name or props differ from this sketch once you read the real file, adapt the import/usage to match what it actually exports — report this adaptation as a concern in your report (not a blocker) so the controller can confirm it's correct.

- [ ] **Step 3: Register both chambers in `ChamberHost.tsx`**

```typescript
import { SolarProgressWindow } from "./SolarProgressWindow";
import { CreationWindow } from "./CreationWindow";

const CHAMBER_COMPONENTS: Record<string, ComponentType> = {
  reaction: ReactionWindow,
  fusion: FusionWindow,
  "solar-progress": SolarProgressWindow,
  "solar-creation": CreationWindow,
};
```

- [ ] **Step 4: Typecheck and build**

Run: `cd artifacts/genesis && npx tsc --noEmit && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/components/CreationWindow.tsx artifacts/genesis/src/components/ChamberHost.tsx
git commit -m "Add Creation Window tab container, register Solar Progress and Creation Window chambers"
```

---

### Task 7: Manual verification

**Files:** none (verification only)

- [ ] **Step 1: Confirm build is clean**

Run: `cd artifacts/genesis && npx tsc --noEmit && npm run build`
Expected: no errors.

- [ ] **Step 2: Ask the user to check the running dev server**

The user runs their own dev server live (do not start a competing one — this has caused rejected tool calls earlier in this session). Report what to check: reach Tier 3 (via the existing energy-threshold path, or `resetSave` + dev shortcuts if the user has any), confirm both new chambers render alongside the Reaction and Fusion chambers, confirm the Creation Window shows Stellar Forge/Planets tabs, confirm the Progress Window and Planets tab both show "awaiting ignition" states until a star is ignited in the Stellar Forge, confirm igniting a star populates `spectralClass`/`requiredPlanets` and unlocks "Seed Planet", confirm planets visually grow over time (Progress Window circles enlarge) as the Accretion Collector building produces matter, and confirm a system completing (all required planets reach "cleared") starts a new (unignited) system and adds a thumbnail to the completed-systems strip.

- [ ] **Step 3: Fix any issues found, following the existing task structure above for whichever file needs the fix**

No commit template here — fixes get their own commit once confirmed working, following the same `git add <files> && git commit -m "..."` pattern as every task above.
