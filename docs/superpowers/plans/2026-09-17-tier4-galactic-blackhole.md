# Tier 4 Galactic — Black Hole Chamber Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Tier 4's Black Hole Chamber — a dashboard-style sink that consumes energy and completed solar systems to grow a black hole toward "supermassive," gates the existing Prestige action on that threshold, and introduces a `universeMassKg` ledger that survives every prestige cycle and eventually triggers a terminal "Big Bang" ending screen.

**Architecture:** New pure-data/logic module (`lib/blackHole.ts`) holds black hole physics (E=mc² feed conversion, decay, supermassive check) and the cross-prestige universe-mass ledger math — mirrors the existing `lib/solarSystem.ts` split (pure logic, no React/store imports). `useGameState.ts` gains `blackHole`, `unfedSystemsCount`, `prestigedBlackHoles`, `universeMassKg`, `bigBangTriggered` plus feed/tick actions, following the established zustand pattern. One new dashboard chamber component (`BlackHoleWindow.tsx`) registers into `ChamberHost` under the already-reserved `blackhole` id. `PrestigePanel.tsx` is updated in place to gate on the black hole's mass instead of the current placeholder `tier >= 4` check, and to display the new mass-based stardust formula. A new `BigBangScreen.tsx` replaces the whole app UI once the universe-mass threshold is crossed.

**Tech Stack:** React + TypeScript, zustand (existing `useGameState` store), plain `<canvas>` for the black hole's pixel-art-style render (low internal resolution scaled up with `image-rendering: pixelated`, matching the spec's "simple pixelated placeholder now" recommendation — no WebGL, no click-to-spawn physics; this chamber is a dashboard). **Vitest now exists in this repo** (`npm test` runs `vitest run`, colocated `*.test.ts` files, see `lib/solarSystem.test.ts` for style) — unlike the Tier 3 plan, this plan uses real unit tests for `lib/blackHole.ts`'s pure functions.

**Spec:** `docs/superpowers/specs/2026-08-20-tier3-tier4-design.md` (Tier 4 section)

## Design decisions made during scoping (not fully pinned in the spec — confirmed with the user before writing this plan)

- **Stardust formula:** once Tier 4 exists, stardust earned on prestige is based **entirely** on the black hole's mass at prestige time (`stardustFromBlackHoleMass(massKg)`), replacing the old `calculateCosmicDust(lifetimeEnergy)` call. This is a clean cutover, not additive/floor — the old function and its `DUST_ENERGY_DIVISOR` constant become dead code (Task 8 removes them). This is safe because `prestige()` was already unreachable before Tier 4 (gated on `tier >= 4`), so there's no code path where the old formula needs to coexist with the new one.
- **Feed mechanic:** manual buttons, not automatic. `BlackHoleWindow.tsx` has a "Feed Energy" button (spends a fixed placeholder chunk of the player's current `energy` via E=mc²) and a "Feed System" button (consumes one completed-but-not-yet-fed system for a flat placeholder mass boost) — matches this codebase's existing fixed-cost-per-click convention (`SEED_PLANET_MATTER_COST`, `FEED_BURST_MATTER_COST`). Both require `completedSystemsCount >= 1` (the spec's "at least 1 completed system to begin feeding at all" gate applies to both feed types, not just system-feed).
- **Accretion disk:** dropped as independent persisted state (the spec's "earlier design pass" that supposedly defined its growth rule doesn't actually exist anywhere in the written spec). `isSupermassive` is a pure mass threshold; `accretionDiskFraction` becomes a display-only value derived from mass (`min(1, massKg / SUPERMASSIVE_THRESHOLD_KG)`), used only for the dashboard's visual ring — no separate game-state field, no separate growth mechanic to invent.
- **Big Bang ending:** a dedicated full-screen `BigBangScreen.tsx` (final stats + a single "Begin Anew" button that performs the same full wipe as the existing Reset Save action) replaces the entire app once `universeMassKg >= BIG_BANG_THRESHOLD_KG`. Not just a flag/banner.
- **`resetSave` vs. `prestige` and the new persistent fields:** `prestigedBlackHoles` / `universeMassKg` / `bigBangTriggered` are meant to survive *prestige* resets (per spec, explicitly). They live in `initialState` with empty/zero defaults like everything else, and `prestige()` explicitly re-adds/preserves them after the `{...initialState, ...}` spread (same pattern already used for `stardust`/`prestigeMultiplier`/`clickPower`). `resetSave()` does **not** get this special treatment — it is the pre-existing "Wipe save? This cannot be undone" trash-can action, a full irreversible wipe, so it correctly nukes these fields back to their `initialState` defaults along with everything else. This is a plan-level ruling, not re-litigated with the user, since `resetSave` already behaves this way for every other piece of state and the spec only discusses survival across *prestige*.
- **Universe-mass trickle math:** the spec's formula (`contribution_i/sec = (massKg_i / maxMassKg) * UNIVERSE_MASS_BASE_RATE`) is implemented as an **incremental per-tick accumulation** (`tickUniverseMass`, called every 200ms game-loop tick alongside the other tick actions) rather than a closed-form "recompute from elapsed time since each entry's `prestigedAt`" function. This matches the codebase's existing tick-based architecture (`tick`, `tickSystemGrowth`) and correctly handles `maxMassKg` changing as new, possibly-larger entries get added over time — a closed-form recompute would need to re-derive rate-changes at each entry's insertion point, which is unnecessary complexity for a value that already accrues on a live tick loop.
- **No save-migration backfill needed for the new fields.** `merge()`'s `{...currentState, ...persisted}` only overwrites keys that exist in the persisted JSON; old saves simply lack `blackHole`/`unfedSystemsCount`/`prestigedBlackHoles`/`universeMassKg`/`bigBangTriggered` entirely, so the freshly-initialized defaults from `currentState` (i.e. `initialState`) pass through untouched. (Contrast with the earlier `currentSystem.targetMassKg` backfill, which was needed only because `currentSystem` is a *nested* object that old saves already had in a different shape — spreading it wholesale from `persisted` would have overwritten the new field with `undefined`. None of this plan's new fields are nested inside an already-existing persisted object, so no equivalent hazard exists.)

## Global Constraints

- All balance numbers (mass scale conversion, decay rate, decay-energy conversion, supermassive threshold, feed costs, universe-mass base rate, Big Bang threshold) are placeholders per the spec — implement them as named constants in `lib/blackHole.ts`, never inline magic numbers. Two of them (`BLACKHOLE_DECAY_RATE_PER_SEC = 0.0001`, `BLACKHOLE_DECAY_ENERGY_SCALE = 1`) have literal values already given in the spec itself — use those exact values, don't invent different placeholders for them.
- Energy→mass conversion must use the real `E = mc²` relationship as its base (real constants: `EV_TO_J` already exported from `lib/atomPhysics.ts`, real speed of light `299792458` m/s), then apply a single named placeholder scale constant on top — same pattern as `FUSION_ENERGY_SCALE` in the Fusion Chamber and `BLACKHOLE_MASS_SCALE` as named in the spec itself.
- Follow the existing code style: no comments explaining *what* code does, only *why* when non-obvious.
- Verify with `npm run typecheck`, `npm test`, and `npm run build`. Write real Vitest unit tests for every pure function in `lib/blackHole.ts` (TDD: failing test → minimal implementation → passing test), matching `lib/solarSystem.test.ts`'s style. UI-only pieces (dashboard rendering, buttons) are verified by typecheck/build plus a manual check via the user's own live dev server — don't invent component-rendering tests where none of the existing chamber components have any.
- Never run `git add`/`git commit` — the user manages all git commits themselves. Never start, stop, or interact with a dev server — the user runs their own live one.

---

### Task 1: Black hole physics and universe-mass ledger module

**Files:**
- Create: `artifacts/genesis/src/lib/blackHole.ts`
- Create: `artifacts/genesis/src/lib/blackHole.test.ts`

**Interfaces:**
- Consumes: `EV_TO_J` from `../lib/atomPhysics` (real eV→Joule conversion, already exists — do not redefine it).
- Produces: `interface BlackHole { massKg: number }`, `createBlackHole(): BlackHole`, `energyToMassKg(energyEv: number): number`, `feedEnergy(bh: BlackHole, energyEv: number): BlackHole`, `feedSystem(bh: BlackHole): BlackHole`, `tickBlackHoleDecay(bh: BlackHole, dt: number): { blackHole: BlackHole; energyEv: number }`, `isSupermassive(bh: BlackHole): boolean`, `accretionDiskFraction(bh: BlackHole): number`, `stardustFromBlackHoleMass(massKg: number): number`, `interface PrestigedBlackHoleEntry { massKg: number; prestigedAt: number }`, `tickUniverseMass(entries: PrestigedBlackHoleEntry[], currentUniverseMassKg: number, dt: number): number`, `isBigBangTriggered(universeMassKg: number): boolean`, and the constants `FEED_ENERGY_COST_EV`, `SYSTEM_FEED_MASS_KG`, `SUPERMASSIVE_THRESHOLD_KG`, `BLACKHOLE_DECAY_RATE_PER_SEC`, `BLACKHOLE_DECAY_ENERGY_SCALE`, `STARDUST_MASS_DIVISOR`, `UNIVERSE_MASS_BASE_RATE`, `BIG_BANG_THRESHOLD_KG`.

- [ ] **Step 1: Write the failing tests for feed/decay/supermassive**

```typescript
import { describe, it, expect } from "vitest";
import {
  createBlackHole, energyToMassKg, feedEnergy, feedSystem, tickBlackHoleDecay,
  isSupermassive, accretionDiskFraction, SUPERMASSIVE_THRESHOLD_KG, SYSTEM_FEED_MASS_KG,
  BLACKHOLE_DECAY_RATE_PER_SEC, BLACKHOLE_DECAY_ENERGY_SCALE,
} from "./blackHole";

describe("createBlackHole", () => {
  it("starts at zero mass", () => {
    expect(createBlackHole().massKg).toBe(0);
  });
});

describe("energyToMassKg", () => {
  it("is zero for zero energy", () => {
    expect(energyToMassKg(0)).toBe(0);
  });
  it("scales linearly with energy (E=mc^2 is linear in E)", () => {
    const one = energyToMassKg(1_000_000);
    const ten = energyToMassKg(10_000_000);
    expect(ten).toBeCloseTo(one * 10, 6);
  });
});

describe("feedEnergy", () => {
  it("increases mass by energyToMassKg(energyEv)", () => {
    const bh = createBlackHole();
    const fed = feedEnergy(bh, 5_000_000);
    expect(fed.massKg).toBeCloseTo(energyToMassKg(5_000_000), 10);
  });
});

describe("feedSystem", () => {
  it("adds a flat SYSTEM_FEED_MASS_KG boost", () => {
    const bh = createBlackHole();
    const fed = feedSystem(bh);
    expect(fed.massKg).toBe(SYSTEM_FEED_MASS_KG);
  });
});

describe("tickBlackHoleDecay", () => {
  it("does nothing at zero mass", () => {
    const { blackHole, energyEv } = tickBlackHoleDecay(createBlackHole(), 1);
    expect(blackHole.massKg).toBe(0);
    expect(energyEv).toBe(0);
  });

  it("decays mass proportionally and emits collectible energy", () => {
    const bh: import("./blackHole").BlackHole = { massKg: 1000 };
    const { blackHole, energyEv } = tickBlackHoleDecay(bh, 1);
    const expectedDecay = 1000 * BLACKHOLE_DECAY_RATE_PER_SEC * 1;
    expect(blackHole.massKg).toBeCloseTo(1000 - expectedDecay, 10);
    expect(energyEv).toBeCloseTo(expectedDecay * BLACKHOLE_DECAY_ENERGY_SCALE, 10);
  });

  it("never decays below zero", () => {
    const bh: import("./blackHole").BlackHole = { massKg: 0.00001 };
    const { blackHole } = tickBlackHoleDecay(bh, 1_000_000);
    expect(blackHole.massKg).toBe(0);
  });
});

describe("isSupermassive", () => {
  it("is false below the threshold and true at/above it", () => {
    expect(isSupermassive({ massKg: SUPERMASSIVE_THRESHOLD_KG - 1 })).toBe(false);
    expect(isSupermassive({ massKg: SUPERMASSIVE_THRESHOLD_KG })).toBe(true);
  });
});

describe("accretionDiskFraction", () => {
  it("is 0 at zero mass and saturates at 1 at/above the supermassive threshold", () => {
    expect(accretionDiskFraction({ massKg: 0 })).toBe(0);
    expect(accretionDiskFraction({ massKg: SUPERMASSIVE_THRESHOLD_KG })).toBe(1);
    expect(accretionDiskFraction({ massKg: SUPERMASSIVE_THRESHOLD_KG * 10 })).toBe(1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd artifacts/genesis && npx vitest run src/lib/blackHole.test.ts`
Expected: FAIL — `./blackHole` doesn't exist yet.

- [ ] **Step 3: Write `blackHole.ts` (feed/decay/supermassive half)**

```typescript
/**
 * Tier 4 black hole physics. Energy feed uses the real E=mc^2 relationship
 * (via EV_TO_J, the same real eV->Joule conversion the rest of the game
 * uses) scaled by a single placeholder constant — same pattern as
 * FUSION_ENERGY_SCALE in the Fusion Chamber. Decay rate/energy-scale values
 * below are copied verbatim from the design spec's own placeholder sketch,
 * not invented here.
 */

import { EV_TO_J } from "./atomPhysics";

const C_LIGHT_M_S = 299792458; // real, not a placeholder

export interface BlackHole {
  massKg: number;
}

export function createBlackHole(): BlackHole {
  return { massKg: 0 };
}

/**
 * PLACEHOLDER — bridges the real (astronomically tiny) E=mc^2 mass-per-eV
 * to a game-perceptible growth rate. Tune freely; the real physics ratio
 * (energyToMassKg without this scale) is many orders of magnitude too small
 * to matter at the eV-MeV scale the player's energy pool lives at.
 */
export const BLACKHOLE_MASS_SCALE = 1e60;

export function energyToMassKg(energyEv: number): number {
  const joules = energyEv * EV_TO_J;
  const realMassKg = joules / (C_LIGHT_M_S * C_LIGHT_M_S);
  return realMassKg * BLACKHOLE_MASS_SCALE;
}

/** PLACEHOLDER — fixed eV cost per "Feed Energy" click, tune freely. */
export const FEED_ENERGY_COST_EV = 1_000_000;

export function feedEnergy(bh: BlackHole, energyEv: number): BlackHole {
  return { massKg: bh.massKg + energyToMassKg(energyEv) };
}

/** PLACEHOLDER — flat mass boost per completed system fed, tune freely. */
export const SYSTEM_FEED_MASS_KG = 1e33;

export function feedSystem(bh: BlackHole): BlackHole {
  return { massKg: bh.massKg + SYSTEM_FEED_MASS_KG };
}

// Placeholder constants — copied verbatim from the design spec's own sketch.
export const BLACKHOLE_DECAY_RATE_PER_SEC = 0.0001;
export const BLACKHOLE_DECAY_ENERGY_SCALE = 1;

export function tickBlackHoleDecay(bh: BlackHole, dt: number): { blackHole: BlackHole; energyEv: number } {
  const decayedKg = bh.massKg * BLACKHOLE_DECAY_RATE_PER_SEC * dt;
  const massKg = Math.max(0, bh.massKg - decayedKg);
  const energyEv = decayedKg * BLACKHOLE_DECAY_ENERGY_SCALE;
  return { blackHole: { massKg }, energyEv };
}

/** PLACEHOLDER — real supermassive black holes range ~1e35-1e41 kg; this is a tunable game threshold, not a physical claim. */
export const SUPERMASSIVE_THRESHOLD_KG = 1e37;

export function isSupermassive(bh: BlackHole): boolean {
  return bh.massKg >= SUPERMASSIVE_THRESHOLD_KG;
}

/** Display-only — no independent growth mechanic exists for this (see plan's Design Decisions section). */
export function accretionDiskFraction(bh: BlackHole): number {
  return Math.min(1, bh.massKg / SUPERMASSIVE_THRESHOLD_KG);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd artifacts/genesis && npx vitest run src/lib/blackHole.test.ts`
Expected: PASS (all tests from Step 1).

- [ ] **Step 5: Write the failing tests for stardust and universe-mass ledger**

Append to `artifacts/genesis/src/lib/blackHole.test.ts`:

```typescript
import { stardustFromBlackHoleMass, tickUniverseMass, isBigBangTriggered, STARDUST_MASS_DIVISOR, UNIVERSE_MASS_BASE_RATE, BIG_BANG_THRESHOLD_KG, type PrestigedBlackHoleEntry } from "./blackHole";

describe("stardustFromBlackHoleMass", () => {
  it("is 0 below one divisor of mass", () => {
    expect(stardustFromBlackHoleMass(STARDUST_MASS_DIVISOR - 1)).toBe(0);
  });
  it("matches the sqrt-of-ratio shape", () => {
    expect(stardustFromBlackHoleMass(STARDUST_MASS_DIVISOR * 4)).toBe(2);
  });
});

describe("tickUniverseMass", () => {
  it("does not accrue trickle with 0 or 1 entries", () => {
    expect(tickUniverseMass([], 500, 1)).toBe(500);
    const one: PrestigedBlackHoleEntry[] = [{ massKg: 1000, prestigedAt: 0 }];
    expect(tickUniverseMass(one, 500, 1)).toBe(500);
  });

  it("accrues trickle proportional to each entry's share of the largest entry once there are 2+", () => {
    const entries: PrestigedBlackHoleEntry[] = [
      { massKg: 1000, prestigedAt: 0 },
      { massKg: 500, prestigedAt: 0 },
    ];
    const dt = 1;
    const expectedTrickle = (1000 / 1000) * UNIVERSE_MASS_BASE_RATE * dt + (500 / 1000) * UNIVERSE_MASS_BASE_RATE * dt;
    expect(tickUniverseMass(entries, 0, dt)).toBeCloseTo(expectedTrickle, 6);
  });

  it("is a no-op when the largest recorded mass is 0", () => {
    const entries: PrestigedBlackHoleEntry[] = [{ massKg: 0, prestigedAt: 0 }, { massKg: 0, prestigedAt: 0 }];
    expect(tickUniverseMass(entries, 42, 1)).toBe(42);
  });
});

describe("isBigBangTriggered", () => {
  it("is false below the threshold and true at/above it", () => {
    expect(isBigBangTriggered(BIG_BANG_THRESHOLD_KG - 1)).toBe(false);
    expect(isBigBangTriggered(BIG_BANG_THRESHOLD_KG)).toBe(true);
  });
});
```

- [ ] **Step 6: Run tests to verify they fail**

Run: `cd artifacts/genesis && npx vitest run src/lib/blackHole.test.ts`
Expected: FAIL — the new exports don't exist yet.

- [ ] **Step 7: Append stardust and universe-mass ledger logic to `blackHole.ts`**

```typescript
/** PLACEHOLDER — mirrors DUST_ENERGY_DIVISOR's role (see lib/gameLogic.ts) but for black-hole mass instead of lifetime energy. Tune freely. */
export const STARDUST_MASS_DIVISOR = 1e34;

export function stardustFromBlackHoleMass(massKg: number): number {
  return Math.floor(Math.sqrt(massKg / STARDUST_MASS_DIVISOR));
}

export interface PrestigedBlackHoleEntry {
  massKg: number;
  prestigedAt: number;
}

/** PLACEHOLDER — kg/sec trickle rate scaling factor. Tune freely. */
export const UNIVERSE_MASS_BASE_RATE = 1e30;

/**
 * Incremental per-tick accrual (see plan's "Universe-mass trickle math"
 * design decision for why this is a running accumulation rather than a
 * closed-form recompute from elapsed time).
 */
export function tickUniverseMass(entries: PrestigedBlackHoleEntry[], currentUniverseMassKg: number, dt: number): number {
  if (entries.length <= 1) return currentUniverseMassKg;
  const maxMassKg = Math.max(...entries.map(e => e.massKg));
  if (maxMassKg <= 0) return currentUniverseMassKg;
  const trickleKg = entries.reduce((sum, e) => sum + (e.massKg / maxMassKg) * UNIVERSE_MASS_BASE_RATE * dt, 0);
  return currentUniverseMassKg + trickleKg;
}

/** PLACEHOLDER — intentionally astronomical, tuned by the user later. */
export const BIG_BANG_THRESHOLD_KG = 1e42;

export function isBigBangTriggered(universeMassKg: number): boolean {
  return universeMassKg >= BIG_BANG_THRESHOLD_KG;
}
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `cd artifacts/genesis && npx vitest run src/lib/blackHole.test.ts`
Expected: PASS (all tests).

- [ ] **Step 9: Typecheck**

Run: `cd artifacts/genesis && npm run typecheck`
Expected: no errors.

- [ ] **Step 10: Commit**

```bash
git add artifacts/genesis/src/lib/blackHole.ts artifacts/genesis/src/lib/blackHole.test.ts
git commit -m "Add Tier 4 black hole physics and universe-mass ledger module"
```

---

### Task 2: Game state — black hole, feed actions, prestige rewrite

**Files:**
- Modify: `artifacts/genesis/src/hooks/useGameState.ts`

**Interfaces:**
- Consumes from Task 1 (`../lib/blackHole`): `type BlackHole`, `createBlackHole`, `feedEnergy`, `feedSystem`, `tickBlackHoleDecay`, `isSupermassive`, `stardustFromBlackHoleMass`, `type PrestigedBlackHoleEntry`, `tickUniverseMass`, `isBigBangTriggered`, `FEED_ENERGY_COST_EV`.
- Produces: `GameState.blackHole: BlackHole`, `GameState.unfedSystemsCount: number`, `GameState.prestigedBlackHoles: PrestigedBlackHoleEntry[]`, `GameState.universeMassKg: number`, `GameState.bigBangTriggered: boolean`, `feedBlackHoleEnergy(): void`, `feedBlackHoleSystem(): void`, `tickBlackHole: (dt: number) => void`, `tickUniverseMass: (dt: number) => void`, `beginAnew(): void` — `BlackHoleWindow.tsx` (Task 4) reads `blackHole`/`unfedSystemsCount` and calls the two feed actions; `useGameLoop.ts` (Task 3) calls `tickBlackHole`/`tickUniverseMass` every tick; `BigBangScreen.tsx` (Task 7) reads `bigBangTriggered`/`prestigedBlackHoles`/`universeMassKg` and calls `beginAnew`; `PrestigePanel.tsx` (Task 6) reads `blackHole`/`isSupermassive(state.blackHole)` and calls the rewritten `prestige()`.

**Note on naming collision:** this store already has a `tickSystemGrowth: (dt: number) => void` action — the new `tickUniverseMass` action name does not collide with anything existing, but double-check no other `tick*` name is reused before wiring Task 3.

- [ ] **Step 1: Import from the new module**

Edit `artifacts/genesis/src/hooks/useGameState.ts`, add to the imports:

```typescript
import {
  createBlackHole, feedEnergy, feedSystem, tickBlackHoleDecay, isSupermassive,
  stardustFromBlackHoleMass, tickUniverseMass as tickUniverseMassLedger, isBigBangTriggered,
  FEED_ENERGY_COST_EV, type BlackHole, type PrestigedBlackHoleEntry,
} from "../lib/blackHole";
```

(Aliased to `tickUniverseMassLedger` on import since the store action of the same conceptual name is defined below — avoids shadowing inside the store body.)

- [ ] **Step 2: Extend the `GameState` interface**

Add after the Tier 3 solar system fields/actions block:

```typescript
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
```

- [ ] **Step 3: Extend `initialState`**

```typescript
  blackHole: createBlackHole(),
  unfedSystemsCount: 0,
  prestigedBlackHoles: [] as PrestigedBlackHoleEntry[],
  universeMassKg: 0,
  bigBangTriggered: false,
```

- [ ] **Step 4: Increment `unfedSystemsCount` when a system completes**

Edit `tickSystemGrowth`'s completion branch (the `if (isSystemComplete(updatedSystem))` block) to also bump `unfedSystemsCount`:

```typescript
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
```

- [ ] **Step 5: Implement the feed and tick actions**

Add inside the store body, after `tickSystemGrowth`:

```typescript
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
```

- [ ] **Step 6: Rewrite `prestige()` to gate on supermassive mass and record the universe-mass ledger entry**

Replace the existing `prestige` action body entirely:

```typescript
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
```

(`beginAnew` is defined via `get().resetSave()` above — `resetSave` is defined later in the same store body, which is fine since `get()` is only invoked inside the closure at call time, not at store-construction time, same pattern already used elsewhere in this file.)

- [ ] **Step 7: Typecheck and build**

Run: `cd artifacts/genesis && npm run typecheck && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 8: Commit**

```bash
git add artifacts/genesis/src/hooks/useGameState.ts
git commit -m "Add Tier 4 black hole state, feed actions, and mass-gated prestige"
```

---

### Task 3: Wire black hole and universe-mass ticks into the game loop

**Files:**
- Modify: `artifacts/genesis/src/hooks/useGameLoop.ts`

**Interfaces:**
- Consumes: `state.tickBlackHole`, `state.tickUniverseMass` (Task 2).

**Context:** Both run unconditionally every 200ms tick, same as `tickSystemGrowth` — `tickBlackHole` is a no-op at `massKg === 0` (nothing to decay), and `tickUniverseMass` is a no-op with 0 or 1 ledger entries, so calling them regardless of current tier is safe and matches this file's existing pattern of never gating ticks on tier.

- [ ] **Step 1: Add the two calls**

```typescript
    const interval = setInterval(() => {
      const rates = computeRates(state);
      state.tick(rates.energyDelta, rates.matterDelta);
      state.tickSystemGrowth(0.2);
      state.tickBlackHole(0.2);
      state.tickUniverseMass(0.2);
    }, 200);
```

- [ ] **Step 2: Typecheck and build**

Run: `cd artifacts/genesis && npm run typecheck && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/hooks/useGameLoop.ts
git commit -m "Wire black hole decay and universe-mass ticks into the game loop"
```

---

### Task 4: Black Hole Chamber dashboard component

**Files:**
- Create: `artifacts/genesis/src/components/BlackHoleWindow.tsx`

**Interfaces:**
- Consumes: `useGameState` (`blackHole`, `unfedSystemsCount`, `completedSystemsCount`, `energy`, `feedBlackHoleEnergy`, `feedBlackHoleSystem`), `isSupermassive`, `accretionDiskFraction`, `FEED_ENERGY_COST_EV` from `../lib/blackHole`.
- Produces: `BlackHoleWindow` component, registered in Task 5.

**Context:** Dashboard-style, no click-to-spawn physics (per spec). Mass is displayed in scientific notation (kg values here are astronomically large placeholders — `toExponential`, not `formatNumber`, which is tuned for the game's other, much smaller resource counters). The pixel-art rendering is a simple procedural low-res canvas upscaled with CSS `image-rendering: pixelated`, per the spec's explicitly-flagged "ship a functional simple pixelated placeholder now" recommendation — not hand-authored sprite art.

- [ ] **Step 1: Write the component**

```typescript
import { useRef, useEffect } from "react";
import { useGameState } from "../hooks/useGameState";
import { isSupermassive, accretionDiskFraction, FEED_ENERGY_COST_EV } from "../lib/blackHole";

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

// Internal pixel-canvas resolution — upscaled via CSS for a chunky pixel-art look.
const PIXEL_RES = 64;

export function BlackHoleWindow() {
  const blackHole = useGameState(s => s.blackHole);
  const unfedSystemsCount = useGameState(s => s.unfedSystemsCount);
  const completedSystemsCount = useGameState(s => s.completedSystemsCount);
  const energy = useGameState(s => s.energy);
  const feedBlackHoleEnergy = useGameState(s => s.feedBlackHoleEnergy);
  const feedBlackHoleSystem = useGameState(s => s.feedBlackHoleSystem);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const supermassive = isSupermassive(blackHole);
  const diskFraction = accretionDiskFraction(blackHole);
  const canFeedAtAll = completedSystemsCount >= 1;
  const canFeedEnergy = canFeedAtAll && energy >= FEED_ENERGY_COST_EV;
  const canFeedSystem = canFeedAtAll && unfedSystemsCount >= 1;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, PIXEL_RES, PIXEL_RES);
    const cx = PIXEL_RES / 2, cy = PIXEL_RES / 2;

    const diskRadius = 6 + diskFraction * 20;
    const diskAlpha = 0.25 + diskFraction * 0.5;
    ctx.fillStyle = `rgba(255,170,80,${diskAlpha})`;
    ctx.beginPath();
    ctx.arc(cx, cy, diskRadius, 0, Math.PI * 2);
    ctx.fill();

    const coreRadius = 3 + Math.min(6, blackHole.massKg > 0 ? Math.log10(blackHole.massKg + 1) / 6 : 0);
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    ctx.fill();
  }, [blackHole.massKg, diskFraction]);

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        data-testid="blackhole-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS }}
        className="relative overflow-hidden bg-black border border-white/10 flex items-center justify-center"
      >
        <canvas
          ref={canvasRef}
          width={PIXEL_RES}
          height={PIXEL_RES}
          style={{ width: 220, height: 220, imageRendering: "pixelated" }}
        />
        <div className="absolute top-3 left-3 font-mono text-xs text-muted-foreground">
          Mass: {blackHole.massKg.toExponential(2)} kg
        </div>
        {supermassive && (
          <div className="absolute top-3 right-3 font-mono text-xs text-accent uppercase tracking-widest">
            Supermassive
          </div>
        )}
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          BLACK HOLE CHAMBER
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-1 w-full items-center">
        <button
          onClick={feedBlackHoleEnergy}
          disabled={!canFeedEnergy}
          data-testid="button-feed-energy"
          className={`px-3 py-1.5 rounded-md font-mono text-xs font-bold border ${
            canFeedEnergy ? "bg-primary/20 text-primary border-primary/30 hover:bg-primary/30" : "bg-muted text-muted-foreground border-border cursor-not-allowed"
          }`}
        >
          Feed Energy ({FEED_ENERGY_COST_EV.toExponential(0)} eV)
        </button>
        <button
          onClick={feedBlackHoleSystem}
          disabled={!canFeedSystem}
          data-testid="button-feed-system"
          className={`px-3 py-1.5 rounded-md font-mono text-xs font-bold border ${
            canFeedSystem ? "bg-accent/20 text-accent border-accent/30 hover:bg-accent/30" : "bg-muted text-muted-foreground border-border cursor-not-allowed"
          }`}
        >
          Feed System ({unfedSystemsCount} available)
        </button>
        {!canFeedAtAll && (
          <span className="font-mono text-xs text-muted-foreground">
            Complete a solar system to begin feeding.
          </span>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `cd artifacts/genesis && npm run typecheck`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/components/BlackHoleWindow.tsx
git commit -m "Add Black Hole Chamber dashboard"
```

---

### Task 5: Register the Black Hole Chamber

**Files:**
- Modify: `artifacts/genesis/src/components/ChamberHost.tsx`

**Interfaces:**
- Consumes: `BlackHoleWindow` (Task 4).
- Produces: `"blackhole"` entry in `CHAMBER_COMPONENTS` (the id is already reserved in `config/tiers.ts`'s Tier 4 config — no change needed there).

- [ ] **Step 1: Add the import and registry entry**

```typescript
import { BlackHoleWindow } from "./BlackHoleWindow";

const CHAMBER_COMPONENTS: Record<string, ComponentType> = {
  reaction: ReactionWindow,
  fusion: FusionWindow,
  "solar-progress": SolarProgressWindow,
  "solar-creation": CreationWindow,
  blackhole: BlackHoleWindow,
};
```

- [ ] **Step 2: Typecheck and build**

Run: `cd artifacts/genesis && npm run typecheck && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/components/ChamberHost.tsx
git commit -m "Register Black Hole Chamber in ChamberHost"
```

---

### Task 6: Update Prestige Panel for mass-based gating and dust

**Files:**
- Modify: `artifacts/genesis/src/components/PrestigePanel.tsx`

**Interfaces:**
- Consumes: `isSupermassive`, `stardustFromBlackHoleMass`, `SUPERMASSIVE_THRESHOLD_KG` from `../lib/blackHole` (replaces `calculateCosmicDust`/`DUST_ENERGY_DIVISOR` from `../lib/gameLogic`, which Task 8 removes).

**Context:** The panel's overall shape (dust/multiplier cards, confirm-dialog flow) is unaffected — only the eligibility check and the "why can't I prestige yet" messaging change from tier/lifetime-energy-based to black-hole-mass-based.

- [ ] **Step 1: Replace the gating logic and messaging**

Edit `artifacts/genesis/src/components/PrestigePanel.tsx`:

```typescript
import { useGameState } from "../hooks/useGameState";
import { isSupermassive, stardustFromBlackHoleMass, SUPERMASSIVE_THRESHOLD_KG } from "../lib/blackHole";
import { formatNumber } from "../lib/formatNumber";
import { motion } from "framer-motion";
import { useState } from "react";

export function PrestigePanel() {
  const state = useGameState();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const potentialDust = stardustFromBlackHoleMass(state.blackHole.massKg);
  const isEligible = state.tier >= 4 && isSupermassive(state.blackHole);
  const canPrestige = isEligible && potentialDust >= 1;
  ...
```

Replace the ineligibility messaging block:

```typescript
        {!isEligible ? (
          <p className="text-xs text-muted-foreground text-center font-mono">
            Requires a supermassive black hole.<br/>
            Current: {state.blackHole.massKg.toExponential(2)} kg / {SUPERMASSIVE_THRESHOLD_KG.toExponential(2)} kg
          </p>
        ) : !canPrestige ? (
```

(Everything below the `!canPrestige` branch — the confirm dialog, the collapse button, the stardust-multiplier footer note — is unchanged; only the two variables it reads, `potentialDust`/`isEligible`, now come from black-hole mass instead of lifetime energy.) Remove the now-unused `import { calculateCosmicDust, DUST_ENERGY_DIVISOR } from "../lib/gameLogic";` and `import { formatEnergy } from "../lib/energyUnits";` lines (the latter was only used in the old "Reach X lifetime energy" message this replaces) — confirm no other reference to `formatEnergy` remains in this file before deleting the import.

- [ ] **Step 2: Typecheck and build**

Run: `cd artifacts/genesis && npm run typecheck && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/components/PrestigePanel.tsx
git commit -m "Gate Prestige on black hole supermassive threshold, mass-based dust"
```

---

### Task 7: Big Bang ending screen

**Files:**
- Create: `artifacts/genesis/src/components/BigBangScreen.tsx`
- Modify: `artifacts/genesis/src/pages/Game.tsx`

**Interfaces:**
- Consumes: `useGameState` (`bigBangTriggered`, `prestigedBlackHoles`, `universeMassKg`, `beginAnew`).
- Produces: `BigBangScreen` component, rendered by `Game.tsx` in place of the normal UI when `bigBangTriggered` is true.

- [ ] **Step 1: Write the ending screen**

```typescript
import { useGameState } from "../hooks/useGameState";

export function BigBangScreen() {
  const prestigedBlackHoles = useGameState(s => s.prestigedBlackHoles);
  const universeMassKg = useGameState(s => s.universeMassKg);
  const beginAnew = useGameState(s => s.beginAnew);

  const handleBeginAnew = () => {
    if (confirm("This permanently ends this universe and starts a brand new save. Continue?")) {
      beginAnew();
    }
  };

  return (
    <div className="h-[100dvh] w-full bg-black text-foreground font-sans flex flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-3xl font-light tracking-[0.3em] text-accent uppercase">The Universe Ends</h1>
      <div className="flex gap-8 font-mono text-sm text-muted-foreground">
        <div className="flex flex-col items-center gap-1">
          <span className="uppercase tracking-widest text-xs">Prestiges</span>
          <span className="text-2xl text-foreground">{prestigedBlackHoles.length}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="uppercase tracking-widest text-xs">Final Universe Mass</span>
          <span className="text-2xl text-foreground">{universeMassKg.toExponential(2)} kg</span>
        </div>
      </div>
      <button
        onClick={handleBeginAnew}
        data-testid="button-begin-anew"
        className="px-8 py-4 rounded-lg bg-accent text-white font-bold tracking-widest shadow-[0_0_20px_rgba(255,20,147,0.4)]"
      >
        Begin Anew
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Render it from `Game.tsx` when triggered**

Edit `artifacts/genesis/src/pages/Game.tsx` — add the import and an early return:

```typescript
import { BigBangScreen } from "../components/BigBangScreen";
```

Inside the `Game` function, before the existing `return (...)`:

```typescript
export default function Game() {
  useGameLoop();
  const state = useGameState();

  if (state.bigBangTriggered) {
    return <BigBangScreen />;
  }

  return (
    ...
```

(`useGameLoop()` still runs even on the ending screen — harmless, since every tick action it drives is already a no-op once `bigBangTriggered` is true and the player has no buildings/energy left post-wipe-eligibility; this avoids conditionally calling a hook, which would violate the Rules of Hooks.)

- [ ] **Step 3: Typecheck and build**

Run: `cd artifacts/genesis && npm run typecheck && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 4: Commit**

```bash
git add artifacts/genesis/src/components/BigBangScreen.tsx artifacts/genesis/src/pages/Game.tsx
git commit -m "Add Big Bang terminal ending screen"
```

---

### Task 8: Remove dead lifetime-energy-based dust code

**Files:**
- Modify: `artifacts/genesis/src/lib/gameLogic.ts`
- Modify: `artifacts/genesis/src/hooks/useGameState.ts` (import line only)

**Interfaces:**
- Removes: `calculateCosmicDust`, `DUST_ENERGY_DIVISOR` — confirmed unused everywhere else in the codebase after Task 6 rewrote `PrestigePanel.tsx`'s only other call site (grep for both names across `artifacts/genesis/src` before deleting, to be sure no other file was missed).

**Known leftover from Task 2:** Task 2's rewritten `prestige()` no longer calls `calculateCosmicDust`, but `useGameState.ts`'s import line (`import { getBuildingCost, computeRates, calculateCosmicDust } from "../lib/gameLogic";`) still imports it — left in place by Task 2's implementer as out-of-scope for that task (correct call). This task's Step 1 grep will surface that leftover import; when it does, drop `calculateCosmicDust` from that import line (keep `getBuildingCost`, `computeRates`) as part of this task, not a separate one — otherwise deleting the export from `gameLogic.ts` breaks `useGameState.ts`'s typecheck.

**Context:** `prestige()` (Task 2) and `PrestigePanel.tsx` (Task 6) no longer use the lifetime-energy-based dust formula — leaving it in place would be dead, misleading code (per this codebase's own no-half-finished-implementations convention).

- [ ] **Step 1: Confirm no remaining references**

Run: `cd artifacts/genesis && grep -rn "calculateCosmicDust\|DUST_ENERGY_DIVISOR" src/`
Expected: no output (both tasks 2 and 6 have already removed the only call sites).

- [ ] **Step 2: Delete the dead code**

Remove from `artifacts/genesis/src/lib/gameLogic.ts`:

```typescript
/**
 * Lifetime energy (eV) that must be earned per point of Cosmic Dust.
 * Dust = floor(sqrt(lifetimeEnergy / this)), so the first point lands at 4 MeV.
 */
export const DUST_ENERGY_DIVISOR = 4_000_000;
```

and, at the end of the file:

```typescript
export function calculateCosmicDust(lifetimeEnergy: number): number {
  return Math.floor(Math.sqrt(lifetimeEnergy / DUST_ENERGY_DIVISOR));
}
```

- [ ] **Step 3: Typecheck and build**

Run: `cd artifacts/genesis && npm run typecheck && npm run build`
Expected: no errors; build succeeds.

- [ ] **Step 4: Commit**

```bash
git add artifacts/genesis/src/lib/gameLogic.ts
git commit -m "Remove dead lifetime-energy dust calculation"
```

---

### Task 9: Manual verification

**Files:** none (verification only)

- [ ] **Step 1: Confirm build and tests are clean**

Run: `cd artifacts/genesis && npm run typecheck && npm test && npm run build`
Expected: no errors; all tests pass.

- [ ] **Step 2: Ask the user to check the running dev server**

The user runs their own dev server live — don't start a competing one. Report what to check: reach Tier 4 (via the debug panel's tier jump, or by earning enough lifetime energy), confirm the Black Hole Chamber renders with the pixelated canvas dot/disk, confirm "Feed Energy"/"Feed System" are disabled until at least one solar system has completed, confirm feeding grows the mass readout and the accretion-disk ring visually brightens/enlarges, confirm the "Supermassive" badge appears once mass crosses the threshold, confirm the Prestige panel's eligibility message and dust-on-collapse figure now track black hole mass rather than lifetime energy, confirm prestiging resets buildings/energy/tier but keeps stardust/multiplier and records a `prestigedBlackHoles` entry (not directly visible in UI yet, but confirm prestige doesn't crash and Tier 4 becomes reachable again on the next cycle), and — if feasible to reach in testing — confirm `bigBangTriggered` renders `BigBangScreen` and "Begin Anew" performs a full wipe back to Tier 1.

- [ ] **Step 3: Fix any issues found, following the existing task structure above for whichever file needs the fix**

No commit template here — fixes get their own commit once confirmed working, following the same `git add <files> && git commit -m "..."` pattern as every task above.
