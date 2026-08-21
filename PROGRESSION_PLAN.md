# Progression Plan: Four-Tier Scaling

## Overview

The game currently has a single reaction chamber (`ReactionWindow`) and a 5-step
tier ladder (`config/tiers.ts`: Atomic/Molecular/Stellar/Planetary/Galactic)
derived from `lifetimeEnergy`. This plan restructures progression into **four**
tiers, each with its own dedicated chamber view(s), while keeping a single
underlying currency: **energy**.

```
Tier 1: Atomic      -> Reaction Chamber
Tier 2: Molecular   -> Fusion Chamber
Tier 3: Solar System-> Progress Window + Creation Window (two chambers, unlock together)
Tier 4: Galactic    -> Black Hole Chamber
```

Progressing a tier unlocks a new chamber; it does not replace the old ones.
Earlier chambers keep running (idle/automated) to continue feeding energy
upward, similar to how idle games keep early buildings producing after later
tiers unlock.

### Currency: one resource, sliding units

There is only ever one resource: **energy**. It is stored internally as a
single continuously-increasing number and *displayed* through the existing
sliding-unit formatter (`lib/energyUnits.ts`): eV -> keV -> MeV ... -> J -> kJ
-> MJ -> GJ -> ... The unit shown is just a function of magnitude, not a
separate currency per tier. Tier thresholds (unlocking tier 2, 3, 4) are
checkpoints along this same value, not new currencies.

This means:
- No per-tier currency types (no separate "fusion matter," no separate
  "stardust"-like resource for tier 3) unless a tier's specific mechanic
  needs a *non-currency* tracked quantity (see Tier 3 and Tier 4 below —
  both need extra state, but that state is not spendable currency, it's
  progress/structure state).
- Buildings/upgrades at every tier cost and produce the same energy value,
  just at higher magnitudes as tiers increase.
- Existing prestige currency (`stardust`) is a separate, orthogonal system
  (meta-progression) and is out of scope for this restructure unless we
  decide prestige should now trigger from Tier 4 events instead of tier 5.

### Chamber-per-tier architecture

`config/tiers.ts` needs to describe chambers, not just a name/threshold:

```ts
interface ChamberConfig {
  id: string;           // 'reaction' | 'fusion' | 'solar-progress' | 'solar-creation' | 'blackhole'
  title: string;
}

interface TierConfig {
  level: 1 | 2 | 3 | 4;
  name: 'Atomic' | 'Molecular' | 'Solar System' | 'Galactic';
  unlockReq: (state) => boolean; // usually an energy threshold, see per-tier notes
  chambers: ChamberConfig[];     // 1 chamber for tiers 1, 2, 4 — 2 for tier 3
}
```

`pages/Game.tsx` renders a chamber host that mounts every chamber unlocked so
far (not just the current tier's), likely as a stack or set of tabs, so
earlier chambers remain visible/running.

---

## Tier 1: Atomic

**Chamber:** Reaction Chamber (existing `ReactionWindow.tsx`, `lib/atomPhysics.ts`).

**Loop:** Player spawns/collides atoms; elastic/excitation/ionization
collisions generate energy; energy buys buildings/upgrades that increase
throughput (spawn rate, collision yield, click power).

**What's already built:** This tier is essentially done — real H-atom
collision physics, click-to-spawn, buildings and upgrades gated by
`unlockTier`. Mostly needs to be re-scoped as "tier 1 of 4" rather than the
whole game.

**Caveats / specifics:**
- This chamber never stops running once unlocked — it's the base income
  source for the rest of the game, similar to leaving early-game generators
  running in other idle games.
- Unlock requirement for Tier 2 should be an energy milestone reachable
  through normal Tier 1 play (e.g. lifetime energy crossing into the eV-keV
  boundary), reusing the existing `lifetimeEnergyReq` pattern.
- No black-hole-style decay here — pure accumulation, no maintenance cost.

---

## Tier 2: Molecular

**Chamber:** Fusion Chamber (new component).

**Loop:** Simple diatomic reactions (H2 formation) scale up into heavier
fusion chains (H -> He -> ... up to iron-peak, thematically), each step
unlocked by energy thresholds and/or upgrades. Output is still just energy,
at higher per-event yields than Tier 1 collisions.

**Caveats / specifics:**
- This is the first "new chamber" unlock — needs a distinct visual identity
  from the Reaction Chamber (different palette/scale), but can reuse a lot of
  the underlying collision/physics-step machinery (`stepPhysics`,
  `resolveCollision`) since fusion is still fundamentally a collision model,
  just with different reaction thresholds and yields (fusion energy release
  vs. ionization/excitation).
- Needs its own escalating fusion-chain unlock ladder (H2 -> D-T -> ... ),
  each rung likely gated by an energy threshold, mirroring how `unlockTier`
  gates buildings today, but *within* tier 2 rather than across tiers.
  This is the main open design question for this tier — how many discrete
  fusion steps, and what visually/mechanically distinguishes each.
- Self-sustaining fusion is the explicit unlock condition for Tier 3 — needs
  a concrete definition (e.g. sustained output rate above a threshold for N
  seconds, not just a one-time energy total) since "self-sustaining" implies
  a rate condition, not just a cumulative one. This is a departure from the
  purely cumulative thresholds used in tiers 1 and (probably) 4.

---

## Tier 3: Solar System

**Chambers (two, unlocked together):**
1. **Progress Window** — passive, visual. Shows a star with planets arranged
   left to right, advancing as the system develops. Currently placeholder
   visuals; layout/detail TBD later.
2. **Creation Window** — active. Player builds celestial objects (planets,
   moons, asteroids, etc.) that feed into the Progress Window.

**Loop:** Objects built in the Creation Window populate/advance the Progress
Window. Once a system reaches some completion state, it becomes a discrete,
countable "completed solar system" — the unit Tier 4 consumes.

**Caveats / specifics:**
- This tier is the most structurally different from 1 and 2: it introduces
  non-currency state that must persist per system:
  ```ts
  interface CelestialBody { id, type: 'planet'|'moon'|'asteroid'|'core', mass, slot }
  interface SolarSystem { id, starMass, bodies: CelestialBody[], completedAt? }
  ```
  These are structural/progress objects, not currency — energy still funds
  their construction (cost to build a celestial body), but the objects
  themselves aren't spendable.
- Two windows both need to be live simultaneously, unlike tiers 1/2/4 which
  are single-chamber — first tier requiring the "chamber host" to render more
  than one chamber for a single tier level.
- Undecided (flagged for later, not blocking the plan): whether the Creation
  Window is idle/automated like buildings, or a direct click/placement
  interaction like `CollideButton` today. This changes whether Tier 3 has an
  "active play" component at all or is fully passive once seeded.
- Undecided: exact completion criteria for "a solar system is done" (how many
  bodies, what mass/energy invested) — needed before Tier 4's consumption
  logic can be built, since Tier 4 treats completed systems as its input.
- Since this tier can in principle produce *multiple* solar systems (Tier 4
  requires "multiple factors of solar systems"), the Creation Window likely
  needs a way to start a new system after completing one, i.e. systems are a
  repeatable production unit, not a single one-time milestone.

---

## Tier 4: Galactic

**Chamber:** Black Hole Chamber (new).

**Loop:** This tier is a **sink, not a generator** — the first departure from
"produce energy, spend on upgrades, produce more." Energy (and/or completed
solar systems) is fed into a black hole to grow it; the payoff is a
persistent entity, not more currency.

```ts
interface BlackHole {
  mass: number;          // grows as energy/matter is fed in
  accretionDisk: number; // meter for sustained feeding, separate from raw mass
  lifespan: number;      // decays over time; feeding accretionDisk slows/reverses decay
  isSupermassive: boolean; // crossed once mass + accretionDisk clear a threshold
}
```

**Caveats / specifics:**
- No currency is generated by this tier at all — it only consumes. This
  means the normal "buy upgrade -> produce more -> buy more upgrades" loop
  ends here; Tier 4's only inputs are energy surplus from tiers 1–3 (still
  running) and/or completed `SolarSystem` objects from Tier 3.
- Needs a decay/maintenance mechanic: `lifespan` ticks down over time
  (Hawking-radiation-flavored), which is new to the game — every other tier
  is purely additive/idle-safe. This means Tier 4 is the first tier where
  *not* engaging has a negative consequence, which is a notable tonal and
  mechanical shift worth confirming intentional before implementing (idle
  games are usually safe to walk away from; this tier wouldn't be, unless
  `lifespan` decay is slow enough to be a soft pressure rather than a hard
  loss-of-progress state).
- Win/terminal condition: crossing `isSupermassive` "forms a galaxy" — needs
  a decision on what happens after: is this a hard end-state, a new prestige
  trigger (replacing or feeding into the existing `stardust` prestige
  system), or does it loop (feed more black holes to build more galaxies,
  eventually reaching galaxy-cluster scale)? Currently undefined — flagged
  as the biggest open question for this tier, and probably the last thing to
  design given it's the true endgame.
- Input conversion (energy/solar-system-mass -> black hole mass/accretion)
  needs a formula; no physics model exists for this yet in `lib/`, unlike
  tiers 1–2 which can lean on `atomPhysics.ts`.

---

## Open Questions Summary (carried forward, not blocking this doc)

1. Exact fusion-chain steps and their thresholds (Tier 2).
2. Rate-based definition of "self-sustaining fusion" (Tier 2 -> 3 unlock).
3. Creation Window interaction model: automated vs. active placement (Tier 3).
4. Solar system completion criteria (Tier 3 -> 4 input).
5. Black hole feed formula and decay rate tuning (Tier 4).
6. What happens after a galaxy forms — terminal state vs. new loop vs.
   prestige integration (Tier 4 endgame).

## Suggested Build Order

1. Refactor `config/tiers.ts` to the chamber-list shape; keep behavior
   identical (single chamber per tier) as a non-visual refactor first.
2. Build the chamber host in `pages/Game.tsx` that can mount multiple
   concurrently-running chambers.
3. Implement Tier 2 (Fusion Chamber) as the first genuinely new chamber —
   smallest scope increase, reuses existing collision machinery.
4. Design and implement Tier 3's two chambers together, since they're
   interdependent (Creation Window output must have somewhere to render in
   Progress Window before either is testable).
5. Implement Tier 4 last — it depends on Tier 3 producing completed
   `SolarSystem` objects, and its own mechanics (decay, supermassive
   threshold) are the least specified today.
