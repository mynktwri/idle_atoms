# Tier 3 & Tier 4 Design Spec

Status: draft, awaiting user review before implementation planning.
Builds on `PROGRESSION_PLAN.md` and the already-implemented Tier 1 (Reaction
Chamber) and Tier 2 (Fusion Chamber, `lib/fusionChain.ts` /
`lib/fusionPhysics.ts` / `components/FusionWindow.tsx`).

All numeric constants in this doc are explicitly placeholders — the user has
repeatedly asked for tunable knobs on top of physically-motivated models, not
fixed numbers. Every constant below should live in a config file, not inline
in logic, matching the `FUSION_ENERGY_SCALE` / `fusionChain.ts` pattern.

---

## Tier 3: Solar System

Two chambers (unlock together, per `config/tiers.ts`): **Progress Window**
(passive display) and **Creation Window** (active). Within the Creation
Window there are two sub-mechanics the user explicitly called out:

- **Stellar Forge** — creates a star, determines its type.
- **Planetary Accretion** — builds the planets (and incidental comets/
  asteroids) around that star.

### Matter economy

Matter becomes producible once Tier 2's self-sustaining-fusion condition is
met (existing decision). It is **not** ambient — it's supplied by new Tier 3
buildings that convert ongoing Fusion Chamber output into a matter store/
rate. The Creation Window's "drifting motes" are a visualization of this
building-driven supply, not an independent income source. (Exact
building(s)/rates: placeholder, to be added to `config/buildings.ts`
alongside a `matterOutput`-style field once this spec is approved.)

### Stellar Forge (placeholder mechanic, explicitly deferred by the user)

Produces one star per system with a `spectralClass`. Real astronomy gives a
genuine reason for tying planet-count requirements to star type: hot/massive
stars blow away their protoplanetary disk faster (shorter-lived disk →
fewer, larger planets), while cooler, longer-lived stars retain disk
material longer (more planets form). Placeholder table:

| Class | Relative temp/mass | Required planets (placeholder) |
|---|---|---|
| O/B | hottest, most massive | 2–3 |
| A/F | intermediate-hot | 3–5 |
| G (Sun-like) | intermediate | 4–10 |
| K/M | cool, low-mass | 4–10 (lumped with G for now — refine later) |

The Stellar Forge's actual gameplay mechanic (how the player "does" stellar
forging — a mini click/build interaction, a cost-gated roll, etc.) is
explicitly left as a placeholder per the user's instruction; it should be
whatever's simplest to wire up now (e.g., a matter/energy cost that rolls a
weighted-random spectral class) and can be redesigned later without
disturbing the rest of Tier 3's data model.

### Planetary Accretion

- Each system needs `requiredPlanets` (from the star's spectral class) built
  before it counts as complete.
- Each planet's mass is capped at **13 Jupiter masses** — the real
  deuterium-burning boundary between planet and brown dwarf. This is a hard
  ceiling on `CelestialBody.mass` for `type: 'planet' | 'gas-giant' |
  'ice-giant'`.
- Each system additionally gets **0–8 random comets/asteroids**, rolled at
  system start. These are flavor/bonus content, not required for
  completion.
- Frost-line logic (from the earlier design pass) still determines whether a
  given orbital slot is rocky or gas/ice, and can still gate body types on
  `fusionDiscovered` elements (Fe/Si for rocky, C/O/Ne for ice) as a callback
  to Tier 2 — this remains a nice-to-have consistent with earlier research,
  not a blocking requirement.

### Completion criteria

A system is complete when `requiredPlanets` planets have been built (each
under the 13-Jupiter-mass cap). Comets/asteroids don't gate completion.

### Data model

```ts
type SpectralClass = 'O' | 'B' | 'A' | 'F' | 'G' | 'K' | 'M';
type BodyType = 'planet' | 'gas-giant' | 'ice-giant' | 'comet' | 'asteroid';
type GrowthStage = 'seed' | 'planetesimal' | 'protoplanet' | 'differentiated' | 'cleared';

interface CelestialBody {
  id: string;
  type: BodyType;
  stage: GrowthStage;
  massJupiter: number;      // capped at 13 for planet/gas-giant/ice-giant
  createdAt: number;
}

interface SolarSystem {
  id: string;
  spectralClass: SpectralClass;
  requiredPlanets: number;         // derived from spectralClass at creation
  planets: CelestialBody[];        // grows as the player builds
  smallBodies: CelestialBody[];    // 0-8 comets/asteroids, rolled at creation
  totalMassAccreted: number;
  startedAt: number;
  completedAt?: number;
}

// useGameState additions:
// currentSystem: SolarSystem;
// completedSystemsCount: number;
// completedSystemsSummary: { id, spectralClass, planetCount, completedAt }[];  // lightweight, not full body history
```

Completed systems persist only as lightweight summaries (id, spectral class,
planet count, completion time), not full body arrays — avoids unbounded save
growth across many completed systems. (Flagged as a reasonable default, not
re-litigated with the user, since it's a technical storage concern, not a
gameplay decision.)

### Interaction model (confirmed)

Hybrid idle + active feed, matching the physics-canvas feel of Tiers 1–2:
- Matter supply (motes) flows from Tier 3 buildings, scaled by Fusion
  Chamber output (see Matter economy above).
- Clicking an empty planet slot spends matter to seed a body; seeded bodies
  passively capture nearby drifting motes to grow through `GrowthStage`s.
- Clicking an existing body spends stored matter for a manual growth burst
  (optional active-play lever).

### Progress Window

Passive, reactive-only (no independent physics loop): star sized by
spectral class, planets rendered left-to-right by creation order sized by
`massJupiter^(1/3)`, comets/asteroids as small scattered dots. Completed
systems collapse into a compact thumbnail strip.

---

## Tier 4: Galactic — Black Hole Chamber

### Unlock / feed gating

Requires **at least 1 completed solar system** to begin feeding the black
hole at all (confirmed). Beyond that first gate, it takes a large number of
completed systems to meaningfully grow a black hole toward supermassive —
exact scaling is a placeholder the user will tune later.

### Feed mechanic

Energy and completed solar systems both feed the black hole (required input,
not just an accelerant — this overrides the "accelerant-only" recommendation
from the design pass; the user confirmed required-input). Energy contributes
via a literal `E = mc²` relationship (re-normalized by a tunable
`BLACKHOLE_MASS_SCALE` constant, same pattern as `FUSION_ENERGY_SCALE`);
completed systems contribute a placeholder mass/accretion-disk boost per
system consumed.

### Decay — real mass loss, not a throttle

This overrides the design pass's "soft throttle, never erases" recommendation
per explicit user instruction:

- While unfed, black hole mass decreases over time at a rate proportional to
  current mass (placeholder rate constant, tunable).
- If mass reaches 0, **the black hole ceases to exist** — a real, permanent
  loss condition. This is the one place in the whole game where inaction has
  a hard consequence.
- Decay is not simply lost: it emits collectible energy proportional to the
  decayed amount (`blackHoleDecayEnergy(mass, dt) -> energyEv`, added to the
  player's energy pool) — a Hawking-radiation-flavored "harvest the decay"
  mechanic that must exist as a real function now even though its exact
  conversion constant is a placeholder the user will tune later.

```ts
interface BlackHole {
  massKg: number;
  accretionDisk: number; // 0..1
}

// Placeholder constants — tune later:
const BLACKHOLE_DECAY_RATE_PER_SEC = /* fraction of mass lost per second when unfed */ 0.0001;
const BLACKHOLE_DECAY_ENERGY_SCALE  = /* eV collectible per kg decayed */ 1;

function tickBlackHoleDecay(bh: BlackHole, dt: number): { massKg: number; energyEv: number } {
  const decayedKg = bh.massKg * BLACKHOLE_DECAY_RATE_PER_SEC * dt;
  const massKg = Math.max(0, bh.massKg - decayedKg);
  const energyEv = decayedKg * BLACKHOLE_DECAY_ENERGY_SCALE;
  return { massKg, energyEv };
}
```

### isSupermassive and prestige timing

`isSupermassive` (mass + accretion-disk threshold, from the earlier design
pass) marks the black hole as *eligible* to prestige — but the player
chooses when to actually do so, and can keep growing an already-supermassive
black hole arbitrarily larger first. Prestige is a deliberate player action,
not an automatic trigger the instant the threshold is crossed.

### Universe mass (persists across ALL prestiges — new persistent state)

This is the biggest architectural addition: state that must explicitly
survive the existing `prestige()` reset (today, `set({...initialState, ...})`
wipes everything except `stardust`/`prestigeMultiplier`).

- On prestige, the current black hole's mass **at the moment the player hits
  prestige** (not at the moment it crossed `isSupermassive`) is permanently
  recorded into a `prestigedBlackHoles: { massKg: number; prestigedAt: number
  }[]` list that survives resets.
- Each entry thereafter passively contributes to `universeMass` over real
  time, proportional to the largest recorded mass in the list:
  `contribution_i/sec = (massKg_i / maxMassKg) * UNIVERSE_MASS_BASE_RATE`.
- This passive accrual only starts once `prestigedBlackHoles.length > 1` (a
  single black hole alone doesn't yet generate the "sending a galaxy into
  the void" trickle — needs at least a second for the proportional-to-largest
  baseline to mean anything).
- `universeMass = sum(prestigedBlackHoles[i].massKg at record time) +
  cumulative passive trickle since each was recorded`.
- **Big Bang threshold:** `universeMass >= BIG_BANG_THRESHOLD_KG` (an
  intentionally astronomical placeholder, tuned by the user later) triggers a
  terminal "Big Bang" event — described as a game-over/explosion state,
  distinct from a normal prestige reset. This is the actual end of a
  playthrough, requiring many prestige cycles to reach.

```ts
// New persisted state, survives prestige() resets — must be explicitly
// excluded from the reset spread in prestige(), unlike buildings/upgrades/tier.
interface PersistentUniverseState {
  prestigedBlackHoles: { massKg: number; prestigedAt: number }[];
  universeMassKg: number; // cached/derived total, recomputed on each tick
}
```

**Open implementation question (not a design question, a sequencing one):**
stardust today is computed from `lifetimeEnergy` via
`calculateCosmicDust`/`DUST_ENERGY_DIVISOR`. The user separately said
"stardust gained is based on mass accumulated before prestiging" — implying
once a black hole exists, stardust's formula should shift to be based on the
black hole's mass at prestige time rather than (or alongside) lifetime
energy. This needs one more confirmation pass once Tier 4 is actually being
implemented (flagged here so it isn't lost, not re-asked now since it's a
detail of an already-decided direction).

### Visual/interaction

Dashboard-style (confirmed) — no click-to-spawn particle physics, since this
tier is a sink. The user asked for a "nice pixel canvas look" (pixel-art
aesthetic). **Flagged limitation:** I can build a simple pixelated-canvas
render (small internal resolution scaled up with `image-rendering:
pixelated`, procedural pixel shapes for the black hole/accretion disk), but
genuinely polished hand-authored pixel-art sprites are beyond what I can
produce well procedurally. Recommend: ship a functional simple pixelated
placeholder now, revisit visual polish later (possibly with the
`frontend-design` skill or real art assets) — this is a visual quality
item, not a mechanical blocker.

---

## Summary of what's confirmed vs. still placeholder

**Confirmed (do not re-litigate):**
- Tier 3: hybrid interaction, matter from Fusion-fed buildings, Stellar
  Forge + Planetary Accretion split, star-type-driven planet requirements,
  13-Jupiter-mass cap, 0–8 random small bodies (non-gating), lightweight
  completed-system persistence.
- Tier 4: solar systems required (not just accelerant) once ≥1 completed
  system exists, E=mc² energy feed, real mass-loss decay with a collectible
  decay-energy harvest, player-timed prestige, persistent universe-mass
  ledger across all prestiges, Big Bang terminal threshold, dashboard visual
  style with pixel-art aesthetic as a stretch goal.

**Explicitly placeholder (tune later, don't block implementation):**
- Exact spectral-class → planet-count numbers.
- Stellar Forge's actual interaction mechanic.
- `BLACKHOLE_MASS_SCALE`, decay rate, decay-energy conversion, supermassive
  threshold, `UNIVERSE_MASS_BASE_RATE`, `BIG_BANG_THRESHOLD_KG`, and how many
  completed systems are needed to meaningfully grow a black hole.
- Whether stardust's formula shifts to black-hole-mass-based once Tier 4
  exists (flagged for a follow-up confirmation during Tier 4 implementation).
