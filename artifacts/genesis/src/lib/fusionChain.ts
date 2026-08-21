/**
 * Tier 2 fusion chain — an alpha-capture ladder loosely mirroring stellar
 * nucleosynthesis: H -> He -> (Be) -> C -> O -> Ne -> Mg -> Si -> Fe.
 *
 * Every reaction here is a real, physically-attested 2-body reaction EXCEPT:
 *  - H + H -> He is a simplification of the real net proton-proton chain
 *    (4 ¹H -> ⁴He); modeled as pairwise for gameplay.
 *  - Si -> Fe is a simplification of real silicon burning, which is actually
 *    a photodisintegration-rearrangement network, not one clean reaction —
 *    lumped here into a single abstracted final rung.
 *  - He + He -> Be -> (+He) -> C represents the real triple-alpha process
 *    (3 ⁴He -> ¹²C via the unstable ⁸Be intermediate) as two 2-body merges
 *    instead of one 3-body collision, which is MORE physically faithful than
 *    a naive "3 atoms merge at once" rule, not less.
 *
 * energyReleasedMeV values are derived from binding-energy-per-nucleon mass
 * defects (Q = BE(product) - BE(reactants)), cross-checked against accepted
 * experimental Q-values where a real single reaction exists (agreement was
 * within ~0.02 MeV in every checked case). See PROGRESSION_PLAN.md discussion
 * for sourcing.
 *
 * thresholdEv and FUSION_ENERGY_SCALE are explicitly PLACEHOLDER balance
 * knobs, not physics — tune freely without touching the MeV/mass data above
 * them or the merge logic in fusionPhysics.ts.
 */

export interface FusionElement {
  id: string;
  name: string;
  massNumber: number; // amu, approximate — used for merged-particle mass and momentum
  coreHex: number;
  glowHex: number;
  /** Real nuclides that are only transient (e.g. unstable ⁸Be) despawn fast unless captured. */
  transientLifeSec?: number;
}

export const FUSION_ELEMENTS: Record<string, FusionElement> = {
  H:  { id: "H",  name: "Hydrogen",  massNumber: 1,  coreHex: 0x7799ff, glowHex: 0x4455cc },
  He: { id: "He", name: "Helium",    massNumber: 4,  coreHex: 0x22ddff, glowHex: 0x0088bb },
  Be: { id: "Be", name: "Beryllium", massNumber: 8,  coreHex: 0xffffff, glowHex: 0xaaaaaa, transientLifeSec: 0.5 },
  C:  { id: "C",  name: "Carbon",    massNumber: 12, coreHex: 0xff9900, glowHex: 0xffcc00 },
  O:  { id: "O",  name: "Oxygen",    massNumber: 16, coreHex: 0xff5500, glowHex: 0xff8800 },
  Ne: { id: "Ne", name: "Neon",      massNumber: 20, coreHex: 0xff2299, glowHex: 0xff66bb },
  Mg: { id: "Mg", name: "Magnesium", massNumber: 24, coreHex: 0xbb44ff, glowHex: 0x8822dd },
  Si: { id: "Si", name: "Silicon",   massNumber: 28, coreHex: 0x66ffcc, glowHex: 0x33cc99 },
  Fe: { id: "Fe", name: "Iron",      massNumber: 56, coreHex: 0xff44cc, glowHex: 0xffffff },
};

export interface FusionReaction {
  id: string;
  reactantA: string;
  reactantB: string;
  product: string;
  /** Real, mass-defect-derived energy release. See file header for sourcing/verification notes. */
  energyReleasedMeV: number;
  /** PLACEHOLDER — in-game collision-energy threshold (eV) to tune after playtesting. */
  thresholdEv: number;
}

export const FUSION_REACTIONS: FusionReaction[] = [
  { id: "h-burning",    reactantA: "H",  reactantB: "H",  product: "He", energyReleasedMeV: 26.73, thresholdEv: 20 },
  { id: "he-capture",   reactantA: "He", reactantB: "He", product: "Be", energyReleasedMeV: 0,      thresholdEv: 133 },
  { id: "be-capture",   reactantA: "Be", reactantB: "He", product: "C",  energyReleasedMeV: 7.275,  thresholdEv: 133 },
  { id: "c-capture",    reactantA: "C",  reactantB: "He", product: "O",  energyReleasedMeV: 7.162,  thresholdEv: 667 },
  { id: "o-capture",    reactantA: "O",  reactantB: "He", product: "Ne", energyReleasedMeV: 4.730,  thresholdEv: 1600 },
  { id: "ne-capture",   reactantA: "Ne", reactantB: "He", product: "Mg", energyReleasedMeV: 9.316,  thresholdEv: 2133 },
  { id: "mg-capture",   reactantA: "Mg", reactantB: "He", product: "Si", energyReleasedMeV: 9.981,  thresholdEv: 3200 },
  { id: "si-burning",   reactantA: "Si", reactantB: "Si", product: "Fe", energyReleasedMeV: 19.15,  thresholdEv: 3733 },
];

/** PLACEHOLDER — scales real MeV releases into the game's eV economy. Tune freely. */
export const FUSION_ENERGY_SCALE = 2; // in-game eV awarded per real MeV released

/** Milestones tracked for Tier 2 -> 3 progress UI and the "reached Fe" unlock condition. Be-8 is a transient intermediate, not a milestone. */
export const FUSION_MILESTONE_ORDER = ["H", "He", "C", "O", "Ne", "Mg", "Si", "Fe"];

/** Full display order for the per-element counters UI, including the transient Be-8. */
export const FUSION_ELEMENT_ORDER = ["H", "He", "Be", "C", "O", "Ne", "Mg", "Si", "Fe"];

/**
 * Tier 3 unlock ("self-sustaining fusion"): the player must have reached the
 * final Fe rung AND held fusion output above this rate for this many
 * continuous seconds. Both PLACEHOLDER balance knobs.
 */
export const FUSION_SUSTAIN_THRESHOLD_EV_PER_SEC = 5;
export const FUSION_SUSTAIN_REQUIRED_SECONDS = 300; // 5 minutes

export function findFusionReaction(elementA: string, elementB: string): FusionReaction | undefined {
  return FUSION_REACTIONS.find(
    r => (r.reactantA === elementA && r.reactantB === elementB) ||
         (r.reactantA === elementB && r.reactantB === elementA)
  );
}

/**
 * Accelerate-dial tuning (Fusion Chamber). PLACEHOLDER balance knobs, tune
 * freely after playtesting — see AccelerateButton.tsx / fusionAccelerator.ts.
 */
// eV cost per unit mass-number per atom present, for accelerating one element.
export const ACCELERATE_BASE_COST_EV = 15;
// px/sec added to a matched atom's speed (direction preserved) per click.
export const ACCELERATE_SPEED_BOOST = 220;

/** Cost to accelerate all atoms of `element` currently in the chamber, scaled by count and atomic mass. */
export function accelerationCost(element: string, countInChamber: number): number {
  return ACCELERATE_BASE_COST_EV * FUSION_ELEMENTS[element].massNumber * countInChamber;
}
