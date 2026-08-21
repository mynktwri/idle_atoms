# Stellar Forge Chamber Design Spec

Status: draft, awaiting user review before implementation planning.

Fills in the mechanic explicitly left as a placeholder in
`docs/superpowers/specs/2026-08-20-tier3-tier4-design.md` ("Stellar Forge
(placeholder mechanic, explicitly deferred by the user)"). That doc's
Planetary Accretion section, data model, and Progress Window design are
unaffected by this spec and remain the source of truth for those parts.

This spec is intentionally scoped to **only** the Stellar Forge chamber
itself — its physics, its tab, ignition, and the locked/output-ready state it
hands off. Two adjacent systems are explicitly **out of scope** here and are
follow-up specs:

- **System generation** — rolling a system's target star mass together with
  its `requiredPlanets`/spectral-class table (per the existing tier3-tier4
  spec). This spec treats `targetMassKg` as an opaque value the Forge
  displays and a `rerollTarget()` hook it calls; it does not design the roll
  itself.
- **Progress Window rendering** — the darkened-silhouette-to-full-bright-art
  fill-in behavior. This spec only defines the `IgnitedStar` object the
  Forge emits on ignition; how Progress Window renders it is a separate
  design pass.

All numeric constants below are explicitly placeholders/tunable knobs,
matching the `FUSION_ENERGY_SCALE` / `fusionChain.ts` convention already
established in this codebase — real physical constants (`G`, `k_B`, particle
masses) are exact; everything else is a named, tunable constant, never an
inline magic number.

---

## Placement

The Creation Window becomes a tabbed container, `CreationWindow.tsx`, with
two tabs:

- **Stellar Forge** (this spec)
- **Planets** (Planetary Accretion, per the existing tier3-tier4 spec)

Stellar Forge is a new chamber component, `StellarForgeWindow.tsx`, backed by
a new physics module, `lib/stellarForgePhysics.ts`. It follows the same
shape as the existing `FusionWindow.tsx` / `fusionPhysics.ts` pair: Canvas
2D, click-to-spawn hydrogen atoms via the existing `onSpawnAtom` mechanism,
its own `requestAnimationFrame` loop. It registers in `ChamberHost.tsx`'s
`CHAMBER_COMPONENTS` map under Tier 3, alongside the Planets tab.

## Physics model

Three additive force contributions per frame, applied to every atom before
integration:

**1. Central well.** A small constant acceleration toward the chamber
center, magnitude `CENTRAL_PULL_ACCEL` (px/sec², tunable), direction always
pointing at `(0,0)` in the chamber's local coordinate space (same convention
`FusionWindow` already uses). Independent of atom mass or distance — this is
the "gentle pull," not a physically-scaled well.

**2. Pairwise gravity.** Reuses `applyNeighborGravity` from `atomPhysics.ts`
(k-nearest-neighbor approximation of full n-body, already using real `G` via
`GRAVITATIONAL_CONSTANT` plus a `gScale` amplification knob and a `softening`
term). Stellar Forge adds one new parameter on top: `MAX_ACCEL_PER_PAIR`
(px/sec², tunable) — the per-neighbor acceleration contribution is clamped to
this magnitude before being applied, so force saturates instead of diverging
as two atoms' separation approaches zero. This is independent of and
additional to the existing `softening` term (softening keeps the integrator
numerically stable at small `dt`; this cap is a deliberate gameplay/visual
choice — "attraction doesn't keep ramping past a tunable high strength").

**3. Contact / compression.** On detected overlap (same broad-phase check
`FusionWindow` already does — distance less than summed radii), atoms are
pushed apart, but only down to a floor of `MAX_OVERLAP_PCT` (default `0.15`,
tunable) of their summed radii — i.e. up to 15% overlap is allowed to
persist rather than being fully corrected out every frame. When the closing
energy between a pair would compress them tighter than that floor allows,
the portion of that energy beyond what the floor can absorb is not spent on
further positional correction — it's redirected into `heatPoolJ`, a running
chamber-wide accumulator (joules), mirroring how `resolveCollision` in
`atomPhysics.ts` already splits collision energy between elastic bounce and
an energy sink above a threshold.

```ts
// lib/stellarForgePhysics.ts — illustrative shape, not final signatures

const CENTRAL_PULL_ACCEL = 6;       // px/sec^2, tunable
const MAX_ACCEL_PER_PAIR = 4000;    // px/sec^2, tunable — gravity force cap
const MAX_OVERLAP_PCT = 0.15;       // tunable — max allowed compression depth

interface ForgeAtom {
  x: number; y: number; vx: number; vy: number;
  mass: number; // kg, hydrogen for now
}

function applyCentralPull(atoms: ForgeAtom[], dt: number): void;

// Wraps applyNeighborGravity with an added per-pair magnitude clamp.
function applyCappedGravity(atoms: ForgeAtom[], dt: number, k: number, gScale: number, softening: number, maxAccel: number): void;

// Returns joules that exceeded MAX_OVERLAP_PCT's positional-correction budget
// for this contact pair, to be added to the chamber's heatPoolJ.
function resolveCompression(a: ForgeAtom, b: ForgeAtom): { excessHeatJ: number };
```

## Temperature model

One value per frame, `coreTemperatureK`, computed as the whole-chamber
average energy per atom converted through the real ideal-gas relation:

```
E_avg = (sum of each atom's kinetic energy, via VELOCITY_SCALE like
         existing physics files, + heatPoolJ) / atomCount
T = (2/3) * E_avg / k_B          // k_B = 1.380649e-23 J/K (CODATA, exact)
```

`heatPoolJ` decays slowly each frame (`HEAT_POOL_DECAY_PER_SEC`, tunable) so
temperature reflects sustained compression, not a permanent ratchet from one
past spike.

Two thresholds, both tunable:

- `GLOW_THRESHOLD_K` — well below ignition. Once `coreTemperatureK` exceeds
  this, every atom's render alpha/bloom radius scales continuously from 0 to
  1 as temperature climbs from `GLOW_THRESHOLD_K` toward
  `IGNITION_THRESHOLD_K`. This is the "molecules start glowing as if heating
  up" cue — purely visual, no state change.
- `IGNITION_THRESHOLD_K` (~1×10⁷ K, the real proton-proton chain ignition
  temperature) — the frame this is crossed, ignition fires. No sustain timer:
  a real fusion feedback loop is self-reinforcing once started, which is why
  this differs from the sustain-timer idea sketched (as a placeholder, for a
  different chamber) in `fusionChain.ts`.

## Ignition & lock

On the frame `coreTemperatureK >= IGNITION_THRESHOLD_K`:

1. Snapshot `finalMassKg` (sum of all atom masses present) and `composition`
   (all-hydrogen for now; isotopic tracking, e.g. incidental He, is future
   scope and not blocking).
2. Freeze the physics loop — atoms stop integrating; the canvas renders a
   static glowing star sprite in their place.
3. Set `locked: true` in game state for this chamber; disable click-to-spawn.
4. Emit `IgnitedStar { finalMassKg, composition, coreTemperatureK }` — the
   contract consumed by the (separate, follow-up) system-generation/output
   spec to pick a stellar class and energy rate. The Forge does not compute
   energy output itself.

```ts
interface IgnitedStar {
  finalMassKg: number;
  composition: { element: string; fraction: number }[]; // [{ element: 'H', fraction: 1 }] for now
  coreTemperatureK: number;
}
```

## "New Star" reset

A "New Star" button is visible whenever the Forge tab is active. Disabled
only when the chamber is empty and unignited (nothing to discard). Clicking
it while a star exists (mid-build or already ignited) opens a confirm
dialog: *"This will discard the current star and reroll new system
requirements."* On confirm:

- Clear all atoms, clear `heatPoolJ`, reset `coreTemperatureK` to 0.
- Set `locked: false`, re-enable click-to-spawn.
- Call `rerollTarget()` (owned by the system-generation follow-up spec) and
  display whatever `targetMassKg` it returns. The Forge treats this value as
  opaque — it is shown to the player as a goal but does not gate ignition,
  which remains purely a function of `coreTemperatureK` per the user's
  explicit instruction that the Kelvin threshold matters more than hitting
  an exact mass.

## Testing

- **Unit tests** for `stellarForgePhysics.ts`'s pure functions — central
  pull, capped pairwise gravity (verify the clamp actually caps magnitude),
  compression → heat conversion (verify overlap beyond `MAX_OVERLAP_PCT`
  produces `excessHeatJ` and overlap within it doesn't), and the temperature
  formula/threshold checks — mirroring the existing `atomPhysics.test.ts` /
  `fusionPhysics.test.ts` style (no canvas/React needed for the physics
  core, if such tests exist; otherwise this establishes the pattern).
- **Component smoke test** for `StellarForgeWindow`/`CreationWindow`:
  click-to-spawn adds atoms, tab switching preserves each tab's state, and
  reaching ignition (mockable by injecting a high `coreTemperatureK`) flips
  the locked state and disables spawning.

---

## Summary of what's confirmed vs. still placeholder

**Confirmed (do not re-litigate):**
- Stellar Forge is a new chamber, sibling to the Fusion Chamber, living as a
  tab in Tier 3's Creation Window alongside a Planets tab.
- Physics: constant central pull + capped pairwise n-body gravity (reusing
  `applyNeighborGravity`) + a 15%-max-overlap compression model where excess
  compression energy becomes heat. All three forces are additive, not
  exclusive.
- Temperature: whole-chamber average energy → Kelvin via the real ideal-gas
  relation; ignition is instantaneous at threshold crossing, no sustain
  timer.
- Two-stage visual: continuous glow ramp from `GLOW_THRESHOLD_K`, hard
  ignition at `IGNITION_THRESHOLD_K` (~1×10⁷ K).
- Post-ignition: physics freezes, chamber locks and becomes uninteractable,
  final mass/composition snapshot exposed as `IgnitedStar` for a separate
  spec to consume.
- "New Star" reset requires confirmation, then rerolls target mass via a
  hook owned elsewhere; Forge itself never gates ignition on hitting that
  target — Kelvin threshold is the only gate.
- Energy output calculation, stellar classification brackets, and
  system-generation's mass roll are explicitly out of scope for this spec.

**Explicitly placeholder (tune later, don't block implementation):**
- `CENTRAL_PULL_ACCEL`, `MAX_ACCEL_PER_PAIR`, `MAX_OVERLAP_PCT`,
  `HEAT_POOL_DECAY_PER_SEC`, `GLOW_THRESHOLD_K`, `IGNITION_THRESHOLD_K`
  (exact value near real ~1×10⁷ K, but game-balance tunable), gravity's `k`/
  `gScale`/`softening` values for this chamber specifically (may differ from
  Fusion Chamber's tuned values).
- Exact composition tracking beyond all-hydrogen (e.g. incidental helium
  from stray fusion events during accretion) — noted as future scope, not a
  blocker.
