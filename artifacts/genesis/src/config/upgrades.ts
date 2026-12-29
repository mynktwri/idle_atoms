import { GameState } from '../hooks/useGameState';

export interface UpgradeConfig {
  id: string;
  name: string;
  description: string;
  cost: number;           // eV
  unlockCondition: (state: GameState) => boolean;  // when it appears in the shop
  effect: string;         // description of the effect
  multiplier?: number;    // for simple multiplier effects
  targetBuilding?: string; // which building this applies to
}

/**
 * Costs sit on the same eV ladder as the buildings: the first upgrade is a few
 * dozen eV — reachable from raw reactions alone — and the late ones run into
 * the hundreds of keV.
 */
export const UPGRADES: UpgradeConfig[] = [
  {
    id: "click-boost-1",
    name: "Quantum Spark",
    description: "Manual click power ×2.",
    cost: 60,        // 60 eV
    unlockCondition: () => true,
    effect: "Click power ×2",
    multiplier: 2
  },
  {
    id: "click-boost-2",
    name: "Quantum Burst",
    description: "Manual click power ×5.",
    cost: 900,       // 900 eV
    unlockCondition: (state) => state.upgrades.has("click-boost-1"),
    effect: "Click power ×5",
    multiplier: 5
  },
  {
    id: "collider-boost-1",
    name: "Resonance Field",
    description: "Atom Colliders ×2 output.",
    cost: 400,       // 400 eV
    unlockCondition: (state) => (state.buildings["atom-collider"] || 0) >= 10,
    effect: "Atom Colliders ×2",
    multiplier: 2,
    targetBuilding: "atom-collider"
  },
  {
    id: "collider-boost-2",
    name: "Particle Storm",
    description: "Atom Colliders ×4 output.",
    cost: 4500,      // 4.50 keV
    unlockCondition: (state) => (state.buildings["atom-collider"] || 0) >= 50,
    effect: "Atom Colliders ×4",
    multiplier: 4,
    targetBuilding: "atom-collider"
  },
  {
    id: "fusion-boost",
    name: "Chain Reaction",
    description: "Accelerated Fusion ×2 output.",
    cost: 12000,     // 12.0 keV
    unlockCondition: (state) => (state.buildings["accelerated-fusion"] || 0) >= 10,
    effect: "Accelerated Fusion ×2",
    multiplier: 2,
    targetBuilding: "accelerated-fusion"
  },
  {
    id: "auto-capture-fe",
    name: "Automated Capture",
    description: "Automatically captures five Fe atoms per second from the Fusion Chamber.",
    cost: 5000,      // 5.00 keV
    unlockCondition: (state) => (state.capturedFe || 0) >= 100,
    effect: "Auto-capture 5 Fe/s"
  },
  {
    id: "auto-collide-1",
    name: "Automated Lab",
    description: "+1 eV/sec passive click income added to production.",
    cost: 150,       // 150 eV
    unlockCondition: (state) => (state.buildings["atom-collider"] || 0) >= 5,
    effect: "+1 eV/sec passive"
  }
];
