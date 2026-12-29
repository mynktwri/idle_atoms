import { BUILDINGS, INJECTOR_THROUGHPUT_STEP } from "../config/buildings";
import { UPGRADES } from "../config/upgrades";
import { GameState } from "../hooks/useGameState";

export function getBuildingCost(buildingId: string, owned: number): number {
  const building = BUILDINGS.find(b => b.id === buildingId);
  if (!building) return Infinity;
  return building.baseCost * Math.pow(building.costScaling, owned);
}

/** Atoms/sec streamed into each enabled chamber: buildings × base rate × throughput upgrades. */
export function computeAtomRate(state: GameState): number {
  let perSec = 0;
  BUILDINGS.forEach(building => {
    perSec += (building.atomsPerSec || 0) * (state.buildings[building.id] || 0);
  });
  return perSec * (1 + INJECTOR_THROUGHPUT_STEP * (state.injectorThroughputLevel || 0));
}

/** All energy quantities here are in eV — see lib/energyUnits.ts. */
export function computeRates(state: GameState) {
  let energyDelta = 0;
  let matterDelta = 0;

  // Compute base rates from buildings
  BUILDINGS.forEach(building => {
    const count = state.buildings[building.id] || 0;
    if (count > 0) {
      let bEnergyOutput = building.baseOutput * count;
      let bMatterOutput = (building.matterOutput || 0) * count;

      // Apply upgrades for this building
      UPGRADES.forEach(upg => {
        if (state.upgrades.has(upg.id)) {
          if (upg.targetBuilding === building.id && upg.multiplier) {
            bEnergyOutput *= upg.multiplier;
          }
          if (upg.targetBuilding === `${building.id}-matter` && upg.multiplier) {
            bMatterOutput *= upg.multiplier;
          }
        }
      });

      energyDelta += bEnergyOutput;
      matterDelta += bMatterOutput;
    }
  });

  // Calculate click power
  let clickPower = 1;
  if (state.upgrades.has("click-boost-1")) clickPower *= 2;
  if (state.upgrades.has("click-boost-2")) clickPower *= 5;

  // Add passive clicks if upgraded
  if (state.upgrades.has("auto-collide-1")) {
    energyDelta += clickPower; // +1 eV/sec per click power
  }

  // Apply prestige multiplier
  energyDelta *= state.prestigeMultiplier;
  matterDelta *= state.prestigeMultiplier;
  clickPower *= state.prestigeMultiplier;

  return { energyDelta, matterDelta, clickPower };
}
