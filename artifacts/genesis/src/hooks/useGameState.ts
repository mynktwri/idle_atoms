import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { getBuildingCost, computeRates } from "../lib/gameLogic";
import { UPGRADES } from "../config/upgrades";
import { TIERS } from "../config/tiers";
import {
  FUSION_MILESTONE_ORDER,
  FUSION_SUSTAIN_THRESHOLD_EV_PER_SEC,
  FUSION_SUSTAIN_REQUIRED_SECONDS,
} from "../lib/fusionChain";
import { createSolarSystem, applyIgnitedStar, isSystemComplete, stageForMass, MAX_PLANET_MASS_JUPITER, rollTargetMassKg, type SolarSystem, type IgnitedStar } from "../lib/solarSystem";
import {
  createBlackHole, feedEnergy, feedSystem, tickBlackHoleDecay, isSupermassive,
  stardustFromBlackHoleMass, tickUniverseMass as tickUniverseMassLedger, isBigBangTriggered,
  FEED_ENERGY_COST_EV, type BlackHole, type PrestigedBlackHoleEntry,
} from "../lib/blackHole";

// Tier 3 balance constants — PLACEHOLDER, tune freely. Exported so the
// Creation Window UI (SolarCreationWindow.tsx) can display/gate on the same
// values instead of redeclaring them.
export const SEED_PLANET_MATTER_COST = 5;
const GROWTH_MATTER_PER_SEC = 0.2; // matter consumed per second per actively-growing (non-cleared) planet
const FEED_BURST_JUPITER = 0.3;    // manual click growth burst
export const FEED_BURST_MATTER_COST = 2;

/**
 * All energy in this store is measured in **electronvolts (eV)** — the scale a
 * single atomic reaction pays out at. See lib/energyUnits.ts for the sliding
 * unit scale used to display it (eV → keV → MeV → … → J → kJ …).
 */

export interface GameState {
  energy: number;          // eV
  matter: number;
  stardust: number; // Cosmic Dust
  /** Fe atoms captured one at a time out of the Fusion Chamber. Not spent on anything yet — just stored. */
  capturedFe: number;
  lifetimeEnergy: number;  // eV
  buildings: Record<string, number>;
  /** Repeatable Atom Injector throughput upgrades bought (each +10% atom rate). */
  injectorThroughputLevel: number;
  upgrades: Set<string>;
  tier: number;
  prestigeMultiplier: number;
  clickPower: number;      // eV per click, computed, but stored for ease

  // Fusion Chamber (Tier 2) progress toward the Tier 3 "self-sustaining
  // fusion" unlock — see lib/fusionChain.ts for the threshold constants.
  fusionHighestMilestone: string;   // furthest element reached, e.g. "C"
  fusionEnergyAccum: number;        // eV produced by fusion since the last tick, reset each tick
  fusionSustainSeconds: number;     // continuous seconds output has held above threshold
  fusionEvPerSec: number;           // fusion-only output rate, for display
  /** Elements ever created in the Fusion Chamber this save — once true, stays true (unlocks that element's counter permanently). */
  fusionDiscovered: Record<string, boolean>;
  /** Live per-element atom counts in the Fusion Chamber, pushed on a throttle — used for the Accelerate dial's cost calc. Not persisted. */
  fusionElementCounts: Record<string, number>;

  // Tier 3 solar system state
  currentSystem: SolarSystem;
  completedSystemsCount: number;
  completedSystemsSummary: { id: string; spectralClass: string; planetCount: number; completedAt: number }[];

  igniteCurrentSystem: (ignitedStar: IgnitedStar) => void;
  rerollForgeTarget: () => void;
  seedPlanet: () => void;
  feedBody: (bodyId: string) => void;
  tickSystemGrowth: (dt: number) => void;

  // Tier 4 black hole / universe-mass state
  blackHole: BlackHole;
  unfedSystemsCount: number;
  prestigedBlackHoles: PrestigedBlackHoleEntry[];
  universeMassKg: number;
  bigBangTriggered: boolean;

  feedBlackHoleEnergy: () => void;
  feedBlackHoleSystem: () => void;
  tickBlackHole: (dt: number) => void;
  tickUniverseMass: (dt: number) => void;
  beginAnew: () => void;

  // Actions
  addEnergy: (amount: number, isClick?: boolean) => void;
  addMatter: (amount: number) => void;
  addCapturedFe: (amount: number) => void;
  addFusionEnergy: (amount: number, elementReached: string) => void;
  discoverFusionElement: (elementId: string) => void;
  setFusionElementCounts: (counts: Record<string, number>) => void;
  buyBuilding: (id: string) => void;
  buyInjectorThroughput: () => void;
  buyUpgrade: (id: string) => void;
  accelerateElement: (element: string, cost: number) => boolean;
  prestige: () => void;
  resetSave: () => void;
  tick: (energyDelta: number, matterDelta: number) => void;

  /** Debug-only: force the tier directly. Safe to call anytime — computeTier
   * only ever ratchets forward from currentTier, so this can't corrupt later
   * progression. See config/debug.ts for the panel that calls this. */
  debugSetTier: (tier: number) => void;
}

const initialState = {
  energy: 0,
  matter: 0,
  stardust: 0,
  capturedFe: 0,
  lifetimeEnergy: 0,
  buildings: {},
  injectorThroughputLevel: 0,
  upgrades: new Set<string>(),
  tier: 1,
  prestigeMultiplier: 1,
  clickPower: 1,
  fusionHighestMilestone: "H",
  fusionEnergyAccum: 0,
  fusionSustainSeconds: 0,
  fusionEvPerSec: 0,
  fusionDiscovered: { H: true },
  fusionElementCounts: {},
  currentSystem: createSolarSystem("system-1", 0),
  completedSystemsCount: 0,
  completedSystemsSummary: [] as { id: string; spectralClass: string; planetCount: number; completedAt: number }[],
  blackHole: createBlackHole(),
  unfedSystemsCount: 0,
  prestigedBlackHoles: [] as PrestigedBlackHoleEntry[],
  universeMassKg: 0,
  bigBangTriggered: false,
};

/**
 * Tier progression. Every tier except 3 advances purely on cumulative
 * lifetime energy. Tier 3 ("self-sustaining fusion") is a departure from
 * that — it requires the Fe rung of the fusion chain plus a sustained output
 * rate, not just a cumulative total, per the progression plan.
 */
function computeTier(
  currentTier: number,
  newLifetime: number,
  fusionHighestMilestone: string,
  fusionSustainSeconds: number,
): number {
  let newTier = currentTier;
  const reachedFe = fusionHighestMilestone === FUSION_MILESTONE_ORDER[FUSION_MILESTONE_ORDER.length - 1];
  const selfSustaining = reachedFe && fusionSustainSeconds >= FUSION_SUSTAIN_REQUIRED_SECONDS;

  TIERS.forEach(t => {
    if (t.level <= newTier) return;
    const unlocked = t.level === 3 ? selfSustaining : newLifetime >= t.lifetimeEnergyReq;
    if (unlocked) newTier = t.level;
  });

  return newTier;
}

/**
 * Bring a persisted save onto the current schema.
 *
 * v1 stored `joules` / `lifetimeJoules`. The economy is now denominated in eV
 * on the same numeric ladder — building costs and tier requirements kept their
 * magnitudes — so the stored amounts carry over 1:1 and only the field names
 * and the displayed unit change.
 *
 * v2 -> v3 (four-tier restructure): the "fusion-chamber" building was renamed
 * to "accelerated-fusion" to free up the name for the new Tier 2 chamber view.
 * Stellar Nursery / Planetary Forge / Galactic Core / Dark Matter Lens were
 * retired outright — their owned counts are simply left orphaned in
 * `buildings` (computeRates only sums counts for buildings still in
 * BUILDINGS, so they're inert, not deleted, in case they're reinstated).
 */
function migrateSave(persisted: any): any {
  if (!persisted) return persisted;
  const { joules, lifetimeJoules, ...rest } = persisted;
  const result = joules === undefined && lifetimeJoules === undefined
    ? rest
    : {
        ...rest,
        energy: rest.energy ?? joules ?? 0,
        lifetimeEnergy: rest.lifetimeEnergy ?? lifetimeJoules ?? 0,
      };

  if (result.buildings?.["fusion-chamber"] !== undefined) {
    const { "fusion-chamber": fusionCount, ...otherBuildings } = result.buildings;
    result.buildings = {
      ...otherBuildings,
      "accelerated-fusion": (otherBuildings["accelerated-fusion"] || 0) + fusionCount,
    };
  }

  // Stellar Forge (Task 7) added `targetMassKg` to `SolarSystem`. Saves
  // written before that field existed rehydrate with it `undefined`, which
  // crashes StellarForgeWindow's `targetMassKg.toExponential(2)`. Backfill a
  // fresh roll for any pre-existing in-progress system.
  if (result.currentSystem && result.currentSystem.targetMassKg === undefined) {
    result.currentSystem = {
      ...result.currentSystem,
      targetMassKg: rollTargetMassKg(),
    };
  }

  return result;
}

export const useGameState = create<GameState>()(
  persist(
    (set, get) => ({
      ...initialState,

      addEnergy: (amount: number, isClick = false) => {
        set((state) => {
          const newEnergy = state.energy + amount;
          const newLifetime = state.lifetimeEnergy + amount;
          const newTier = computeTier(state.tier, newLifetime, state.fusionHighestMilestone, state.fusionSustainSeconds);

          return {
            energy: newEnergy,
            lifetimeEnergy: newLifetime,
            tier: newTier
          };
        });
      },

      addMatter: (amount: number) => {
        set((state) => ({ matter: state.matter + amount }));
      },

      addCapturedFe: (amount: number) => {
        set((state) => ({ capturedFe: state.capturedFe + amount }));
      },

      discoverFusionElement: (elementId: string) => {
        set((state) => {
          if (state.fusionDiscovered[elementId]) return state;
          return { fusionDiscovered: { ...state.fusionDiscovered, [elementId]: true } };
        });
      },

      setFusionElementCounts: (counts: Record<string, number>) => {
        set({ fusionElementCounts: counts });
      },

      addFusionEnergy: (amount: number, elementReached: string) => {
        set((state) => {
          const newEnergy = state.energy + amount;
          const newLifetime = state.lifetimeEnergy + amount;

          const currentIdx = FUSION_MILESTONE_ORDER.indexOf(state.fusionHighestMilestone);
          const reachedIdx = FUSION_MILESTONE_ORDER.indexOf(elementReached);
          const newMilestone = reachedIdx > currentIdx ? elementReached : state.fusionHighestMilestone;

          const newTier = computeTier(state.tier, newLifetime, newMilestone, state.fusionSustainSeconds);

          return {
            energy: newEnergy,
            lifetimeEnergy: newLifetime,
            tier: newTier,
            fusionHighestMilestone: newMilestone,
            fusionEnergyAccum: state.fusionEnergyAccum + amount,
          };
        });
      },

      igniteCurrentSystem: (ignitedStar: IgnitedStar) => {
        set((state) => {
          if (state.currentSystem.star !== null) return state; // already ignited, ignore
          return { currentSystem: applyIgnitedStar(state.currentSystem, ignitedStar, Date.now()) };
        });
      },

      rerollForgeTarget: () => {
        set((state) => {
          if (state.currentSystem.star !== null) return state; // already ignited — nothing to reroll
          return { currentSystem: { ...state.currentSystem, targetMassKg: rollTargetMassKg() } };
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
          if (state.currentSystem.star === null) return state; // no star yet — nothing grows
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
              unfedSystemsCount: state.unfedSystemsCount + 1,
            };
          }

          return { matter, currentSystem: updatedSystem };
        });
      },

      feedBlackHoleEnergy: () => {
        set((state) => {
          if (state.completedSystemsCount < 1) return state;
          if (state.energy < FEED_ENERGY_COST_EV) return state;
          return {
            energy: state.energy - FEED_ENERGY_COST_EV,
            blackHole: feedEnergy(state.blackHole, FEED_ENERGY_COST_EV),
          };
        });
      },

      feedBlackHoleSystem: () => {
        set((state) => {
          if (state.completedSystemsCount < 1) return state;
          if (state.unfedSystemsCount < 1) return state;
          return {
            unfedSystemsCount: state.unfedSystemsCount - 1,
            blackHole: feedSystem(state.blackHole),
          };
        });
      },

      tickBlackHole: (dt: number) => {
        set((state) => {
          const { blackHole, energyEv } = tickBlackHoleDecay(state.blackHole, dt);
          if (energyEv === 0) return { blackHole };
          return {
            blackHole,
            energy: state.energy + energyEv,
            lifetimeEnergy: state.lifetimeEnergy + energyEv,
          };
        });
      },

      tickUniverseMass: (dt: number) => {
        set((state) => {
          const universeMassKg = tickUniverseMassLedger(state.prestigedBlackHoles, state.universeMassKg, dt);
          if (universeMassKg === state.universeMassKg) return state;
          return {
            universeMassKg,
            bigBangTriggered: state.bigBangTriggered || isBigBangTriggered(universeMassKg),
          };
        });
      },

      beginAnew: () => {
        get().resetSave();
      },

      tick: (energyDelta: number, matterDelta: number) => {
        set((state) => {
          const newEnergy = state.energy + (energyDelta * 0.2);
          const newLifetime = state.lifetimeEnergy + (energyDelta * 0.2);
          const newMatter = state.matter + (matterDelta * 0.2);

          // Fusion sustain check: did fusion output (added in real time by the
          // Fusion Chamber via addFusionEnergy) hold above threshold this tick?
          const fusionRate = state.fusionEnergyAccum / 0.2;
          const newSustainSeconds = fusionRate >= FUSION_SUSTAIN_THRESHOLD_EV_PER_SEC
            ? state.fusionSustainSeconds + 0.2
            : 0;

          const newTier = computeTier(state.tier, newLifetime, state.fusionHighestMilestone, newSustainSeconds);

          return {
            energy: newEnergy,
            lifetimeEnergy: newLifetime,
            matter: newMatter,
            tier: newTier,
            fusionSustainSeconds: newSustainSeconds,
            fusionEnergyAccum: 0,
            fusionEvPerSec: fusionRate,
          };
        });
      },

      buyBuilding: (id: string) => {
        const state = get();
        const count = state.buildings[id] || 0;
        const cost = getBuildingCost(id, count);

        if (state.energy >= cost) {
          set((s) => ({
            energy: s.energy - cost,
            buildings: { ...s.buildings, [id]: count + 1 }
          }));
        }
      },

      buyInjectorThroughput: () => {
        const state = get();
        const level = state.injectorThroughputLevel;
        const cost = getBuildingCost("atom-injector", level);

        if (state.buildings["atom-injector"] && state.energy >= cost) {
          set((s) => ({
            energy: s.energy - cost,
            injectorThroughputLevel: level + 1
          }));
        }
      },

      buyUpgrade: (id: string) => {
        const state = get();
        const upg = UPGRADES.find(u => u.id === id);

        if (upg && state.energy >= upg.cost && !state.upgrades.has(id)) {
          const newUpgrades = new Set(state.upgrades);
          newUpgrades.add(id);
          set((s) => ({
            energy: s.energy - upg.cost,
            upgrades: newUpgrades
          }));
        }
      },

      // Cost is computed by the caller (AccelerateButton, via
      // lib/fusionChain.ts's accelerationCost) since it depends on the
      // Fusion Chamber's live per-element atom count. The actual velocity
      // boost is applied by FusionWindow via lib/fusionAccelerator.ts's
      // pub/sub — this action only gates and deducts the eV cost.
      accelerateElement: (element: string, cost: number) => {
        const state = get();
        if (state.energy < cost) return false;

        set((s) => ({ energy: s.energy - cost }));
        return true;
      },

      prestige: () => {
        const state = get();
        if (state.tier < 4 || !isSupermassive(state.blackHole)) return;

        const earnedDust = stardustFromBlackHoleMass(state.blackHole.massKg);
        if (earnedDust < 1) return;

        const newStardust = state.stardust + earnedDust;
        const newMultiplier = 1 + (newStardust * 0.1);
        const ledgerEntry: PrestigedBlackHoleEntry = { massKg: state.blackHole.massKg, prestigedAt: Date.now() };
        const prestigedBlackHoles = [...state.prestigedBlackHoles, ledgerEntry];
        const universeMassKg = state.universeMassKg + ledgerEntry.massKg;

        set({
          ...initialState,
          buildings: {},
          upgrades: new Set<string>(),
          stardust: newStardust,
          prestigeMultiplier: newMultiplier,
          clickPower: newMultiplier,
          prestigedBlackHoles,
          universeMassKg,
          bigBangTriggered: state.bigBangTriggered || isBigBangTriggered(universeMassKg),
        });
      },

      resetSave: () => {
        set({ ...initialState, buildings: {}, upgrades: new Set<string>() });
      },

      debugSetTier: (tier: number) => {
        set({ tier });
      }
    }),
    {
      name: "genesis_save",
      storage: createJSONStorage(() => localStorage),
      version: 2,
      // Need to handle Map/Set serialization
      partialize: (state) => ({
        ...state,
        upgrades: Array.from(state.upgrades),
      }),
      // The rename happens here rather than in `migrate`: pre-v2 saves were
      // written before this store declared a `version`, and zustand only runs
      // `migrate` when the stored version is a number — so those saves would
      // slip past it entirely. `merge` runs on every hydration.
      merge: (persistedState: any, currentState) => {
        const persisted = migrateSave(persistedState);
        return {
          ...currentState,
          ...persisted,
          upgrades: new Set(persisted.upgrades || []),
        };
      }
    }
  )
);
