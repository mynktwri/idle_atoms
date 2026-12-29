# Stellar Forge Chamber Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Stellar Forge chamber — a gravity/pressure/heat physics
sim where the player grows a hydrogen "star," gravity and collisions
compress it toward a real ~10,000,000 K ignition threshold, and crossing
that threshold locks the chamber into a stable, self-sustaining ignited
state.

**Architecture:** A new pure-function physics module
(`lib/stellarForgePhysics.ts`) extends the existing `atomPhysics.ts`
gravity helper with a per-pair acceleration cap, adds a compression→heat
conversion and a whole-chamber temperature model, and exposes threshold
checks. A new Canvas-2D chamber component (`StellarForgeWindow.tsx`,
mirroring `FusionWindow.tsx`'s shape) runs this physics in a
`requestAnimationFrame` loop, renders glow intensity from temperature, and
freezes/locks on ignition by calling the already-built `igniteCurrentSystem`
action.

**Amendment (integration reconciliation, before Task 1):** a concurrent
effort (`docs/superpowers/plans/2026-08-20-tier3-solar-system.md`) already
built the consumer side of this spec's `IgnitedStar` contract —
`lib/solarSystem.ts` (`IgnitedStar`, `SolarSystem`, `applyIgnitedStar`,
spectral classification by real mass), and `useGameState.ts`'s
`currentSystem` / `igniteCurrentSystem(ignitedStar)` — and explicitly
deferred `lib/stellarForgePhysics.ts` and `StellarForgeWindow.tsx` to this
plan. It also owns and will build `CreationWindow.tsx` (the tab container)
and the `ChamberHost.tsx` registration once this plan's files exist — **this
plan does not create or touch either of those**. Consequently:
- `IgnitedStar` is imported from `../lib/solarSystem`, not redeclared here
  (Task 6).
- There is no separate `forgeLocked`/`forgeIgnitedStar` state — the chamber
  reads `currentSystem.star` (locked once non-null) and calls the existing
  `igniteCurrentSystem` action directly (Task 9).
- A target-mass goal is still wanted (confirmed) but doesn't exist in the
  built system (`applyIgnitedStar` classifies reactively, after the fact) —
  this plan adds a minimal `targetMassKg` field to `SolarSystem` and a
  `rerollForgeTarget()` action as new Task 7/8, additive to the concurrent
  effort's files, not a restructure of them.

**Tech Stack:** React, TypeScript, Canvas 2D, Zustand (`useGameState`),
Radix/shadcn `AlertDialog`, Vitest (newly added — this repo has no test
runner yet).

**Spec:** `docs/superpowers/specs/2026-08-20-stellar-forge-design.md`

## Global Constraints

- All numeric constants are named, exported, tunable knobs — never inline
  magic numbers (matches `FUSION_ENERGY_SCALE` / `fusionChain.ts` convention).
- Real physical constants (`G`, `k_B`, AMU-to-kg) are exact CODATA values;
  only game-balance scale factors (`GRAVITY_SCALE`, `MAX_ACCEL_PER_PAIR`,
  thresholds, etc.) are tunable placeholders.
- Ignition is gated purely on `coreTemperatureK` crossing
  `IGNITION_THRESHOLD_K` — never on hitting the target mass. The target is
  display-only guidance; `applyIgnitedStar` (already built) classifies
  whatever `finalMassKg` is actually reached, not the target.
- The Forge does not compute energy output or a spectral class itself. It
  only produces an `IgnitedStar { finalMassKg, composition, coreTemperatureK
  }` snapshot (type owned by `lib/solarSystem.ts`) and hands it to
  `igniteCurrentSystem`.
- In-canvas atom physics state (positions/velocities) is **not** persisted
  across reloads, matching the existing Reaction/Fusion Chamber convention.
  Persistence of the ignition outcome and target mass is already covered by
  `currentSystem` in the existing zustand `persist` store — this plan adds
  nothing new to persist beyond the `targetMassKg` field on `SolarSystem`.

---

### Task 1: Add Vitest to the genesis app

**Files:**
- Modify: `artifacts/genesis/package.json`
- Modify: `artifacts/genesis/vite.config.ts`
- Test: `artifacts/genesis/src/lib/smoke.test.ts` (temporary, deleted in this same task once real tests exist elsewhere — see step 5)

**Interfaces:**
- Produces: a working `pnpm test` command any later task can rely on.

- [ ] **Step 1: Add the `vitest` dev dependency and `test` script**

Edit `artifacts/genesis/package.json`. Add to `"devDependencies"` (alphabetical, matching the existing list's ordering):

```json
    "vitest": "^3.2.4",
```

Add a `"test"` script to `"scripts"`:

```json
    "test": "vitest run",
```

- [ ] **Step 2: Install**

Run: `cd artifacts/genesis && pnpm install`
Expected: installs `vitest` with no errors.

- [ ] **Step 3: Wire vitest into the existing Vite config**

Edit `artifacts/genesis/vite.config.ts`. Add a triple-slash reference at the very top (before the other imports) so TypeScript recognizes the `test` key on `defineConfig`'s return value, and add a `test` block to the exported config:

```ts
/// <reference types="vitest/config" />
import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
```

Then, inside the `defineConfig({ ... })` object (after the existing `preview` block, before the closing `});`), add:

```ts
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
```

- [ ] **Step 4: Write a trivial smoke test to confirm the runner works**

Create `artifacts/genesis/src/lib/smoke.test.ts`:

```ts
import { describe, it, expect } from "vitest";

describe("vitest setup", () => {
  it("runs a basic assertion", () => {
    expect(1 + 1).toBe(2);
  });
});
```

Run: `cd artifacts/genesis && pnpm test`
Expected: PASS, 1 test.

- [ ] **Step 5: Delete the smoke test**

It's served its purpose (confirming the runner works); real tests start in Task 2.

Run: `rm artifacts/genesis/src/lib/smoke.test.ts`

- [ ] **Step 6: Commit**

```bash
git add artifacts/genesis/package.json artifacts/genesis/pnpm-lock.yaml artifacts/genesis/vite.config.ts
git commit -m "chore: add vitest to genesis app"
```

---

### Task 2: `atomPhysics.ts` — add an optional acceleration cap to `applyNeighborGravity`

**Files:**
- Modify: `artifacts/genesis/src/lib/atomPhysics.ts:146-188`
- Test: `artifacts/genesis/src/lib/atomPhysics.test.ts` (new)

**Interfaces:**
- Consumes: nothing new — extends the existing exported
  `applyNeighborGravity(atoms, dt, k, gScale, softening)`.
- Produces: `applyNeighborGravity(atoms, dt, k, gScale, softening, maxAccel = Infinity)` — the new 6th parameter is optional and defaults to `Infinity`, so every existing call site (`FusionWindow.tsx:102`) is unaffected. Task 3's `applyForgeGravity` wrapper depends on this new parameter existing.

- [ ] **Step 1: Write the failing tests**

Create `artifacts/genesis/src/lib/atomPhysics.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { applyNeighborGravity, HYDROGEN_MASS_KG, type CollidingAtom } from "./atomPhysics";

function atom(x: number, y: number): CollidingAtom {
  return { x, y, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG, ionized: false };
}

describe("applyNeighborGravity", () => {
  it("leaves acceleration uncapped by default", () => {
    const a = atom(0, 0);
    const b = atom(0.001, 0);
    applyNeighborGravity([a, b], 1, 1, 1e42, 4);
    // Uncapped accel at this separation is ~6927 px/sec^2 (see spec worksheet) — well above 4000.
    expect(Math.abs(a.vx)).toBeGreaterThan(4000);
  });

  it("clamps acceleration to maxAccel when provided", () => {
    const a = atom(0, 0);
    const b = atom(0.001, 0);
    applyNeighborGravity([a, b], 1, 1, 1e42, 4, 4000);
    expect(a.vx).toBeCloseTo(4000, 5);
  });

  it("does not clamp accelerations already below maxAccel", () => {
    const a = atom(0, 0);
    const b = atom(200, 0);
    applyNeighborGravity([a, b], 1, 1, 1e42, 4, 4000);
    expect(a.vx).toBeCloseTo(2.769626121602309, 5);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd artifacts/genesis && pnpm test src/lib/atomPhysics.test.ts`
Expected: FAIL — `applyNeighborGravity` doesn't accept a 6th argument yet (first two tests pass by coincidence since default behavior is unchanged; the "clamps" test fails because nothing clamps).

- [ ] **Step 3: Add the `maxAccel` parameter**

In `artifacts/genesis/src/lib/atomPhysics.ts`, change the function signature (around line 146-152):

```ts
export function applyNeighborGravity(
  atoms: CollidingAtom[],
  dt: number,
  k: number,
  gScale: number,
  softening: number,
  maxAccel: number = Infinity,
): void {
```

And change the acceleration line inside the neighbor loop (around line 183) from:

```ts
      const accel = (G * bj.mass) / (d2 + soft2);
```

to:

```ts
      const accel = Math.min((G * bj.mass) / (d2 + soft2), maxAccel);
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd artifacts/genesis && pnpm test src/lib/atomPhysics.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/lib/atomPhysics.ts artifacts/genesis/src/lib/atomPhysics.test.ts
git commit -m "feat: add optional acceleration cap to applyNeighborGravity"
```

---

### Task 3: `stellarForgePhysics.ts` — atom type, spawning, central pull, capped gravity

**Files:**
- Create: `artifacts/genesis/src/lib/stellarForgePhysics.ts`
- Test: `artifacts/genesis/src/lib/stellarForgePhysics.test.ts` (new)

**Interfaces:**
- Consumes: `applyNeighborGravity` from `./atomPhysics` (Task 2's new signature), `GRAVITATIONAL_CONSTANT` is not needed directly (already baked into `applyNeighborGravity`).
- Produces: `ForgeAtom`, `makeForgeAtom(x, y): ForgeAtom`, `applyCentralPull(atoms, dt, pullAccel?)`, `applyForgeGravity(atoms, dt)`, and the constants `HYDROGEN_MASS_KG`, `CENTRAL_PULL_ACCEL`, `GRAVITY_NEIGHBORS`, `GRAVITY_SCALE`, `GRAVITY_SOFTENING`, `MAX_ACCEL_PER_PAIR` — all consumed by Task 4 (compression), Task 5 (temperature), and Task 8 (the component).

- [ ] **Step 1: Write the failing tests**

Create `artifacts/genesis/src/lib/stellarForgePhysics.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  applyCentralPull,
  applyForgeGravity,
  HYDROGEN_MASS_KG,
  MAX_ACCEL_PER_PAIR,
  type ForgeAtom,
} from "./stellarForgePhysics";

function forgeAtom(x: number, y: number): ForgeAtom {
  return { x, y, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG };
}

describe("applyCentralPull", () => {
  it("pulls an atom toward the origin", () => {
    const a = forgeAtom(100, 0);
    applyCentralPull([a], 1, 6);
    expect(a.vx).toBeCloseTo(-6, 10);
    expect(a.vy).toBeCloseTo(0, 10);
  });

  it("does nothing to an atom exactly at the origin", () => {
    const a = forgeAtom(0, 0);
    applyCentralPull([a], 1, 6);
    expect(a.vx).toBe(0);
    expect(a.vy).toBe(0);
  });
});

describe("applyForgeGravity", () => {
  it("caps acceleration between very close atoms at MAX_ACCEL_PER_PAIR", () => {
    const a = forgeAtom(0, 0);
    const b = forgeAtom(0.001, 0);
    applyForgeGravity([a, b], 1);
    expect(a.vx).toBeCloseTo(MAX_ACCEL_PER_PAIR, 5);
  });

  it("leaves distant atoms well under the cap", () => {
    const a = forgeAtom(0, 0);
    const b = forgeAtom(200, 0);
    applyForgeGravity([a, b], 1);
    expect(a.vx).toBeGreaterThan(0);
    expect(a.vx).toBeLessThan(MAX_ACCEL_PER_PAIR);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: FAIL — module doesn't exist yet.

- [ ] **Step 3: Implement**

Create `artifacts/genesis/src/lib/stellarForgePhysics.ts`:

```ts
/**
 * Stellar Forge Chamber physics — a constant central pull plus capped
 * pairwise n-body gravity drive hydrogen atoms toward a compressed core;
 * see stellarForgePhysics's companion functions (Task 4/5) for how that
 * compression becomes heat and crosses a real ignition temperature.
 * See docs/superpowers/specs/2026-08-20-stellar-forge-design.md.
 */
import { applyNeighborGravity, type CollidingAtom } from "./atomPhysics";

const AMU_KG = 1.660539066e-27;
export const HYDROGEN_MASS_KG = 1 * AMU_KG;

// sim px/sec -> m/s, same convention as atomPhysics.ts / fusionPhysics.ts.
export const VELOCITY_SCALE = 300;

export interface ForgeAtom {
  x: number; y: number; vx: number; vy: number;
  mass: number; // kg
}

export function makeForgeAtom(x: number, y: number): ForgeAtom {
  const angle = Math.random() * Math.PI * 2;
  const speed = 20; // px/sec ambient drift, tunable
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    mass: HYDROGEN_MASS_KG,
  };
}

// ---------------------------------------------------------------------------
// CENTRAL WELL — a small constant pull toward chamber center, independent of
// mass/distance ("gently pulls all atoms to the center").
// ---------------------------------------------------------------------------
export const CENTRAL_PULL_ACCEL = 6; // px/sec^2, tunable

export function applyCentralPull(
  atoms: ForgeAtom[],
  dt: number,
  pullAccel: number = CENTRAL_PULL_ACCEL,
): void {
  for (const a of atoms) {
    const dist = Math.hypot(a.x, a.y);
    if (dist === 0) continue; // exactly centered — no defined direction
    a.vx += (-a.x / dist) * pullAccel * dt;
    a.vy += (-a.y / dist) * pullAccel * dt;
  }
}

// ---------------------------------------------------------------------------
// PAIRWISE GRAVITY — reuses atomPhysics.ts's k-nearest-neighbor
// approximation, with an added per-pair acceleration cap so attraction
// saturates at a tunable "high strength" instead of diverging as atoms close
// in (independent of the existing softening term, which exists purely for
// integrator stability).
// ---------------------------------------------------------------------------
export const GRAVITY_NEIGHBORS = 4;      // tunable
export const GRAVITY_SCALE = 1e42;       // tunable — amplifies real G to be visible at sim scale
export const GRAVITY_SOFTENING = 4;      // px, tunable
export const MAX_ACCEL_PER_PAIR = 4000;  // px/sec^2, tunable — the gravity force cap

export function applyForgeGravity(atoms: ForgeAtom[], dt: number): void {
  applyNeighborGravity(
    atoms as unknown as CollidingAtom[],
    dt,
    GRAVITY_NEIGHBORS,
    GRAVITY_SCALE,
    GRAVITY_SOFTENING,
    MAX_ACCEL_PER_PAIR,
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/lib/stellarForgePhysics.ts artifacts/genesis/src/lib/stellarForgePhysics.test.ts
git commit -m "feat: add Stellar Forge central pull and capped gravity"
```

---

### Task 4: `stellarForgePhysics.ts` — compression / overlap-cap heat conversion

**Files:**
- Modify: `artifacts/genesis/src/lib/stellarForgePhysics.ts`
- Modify: `artifacts/genesis/src/lib/stellarForgePhysics.test.ts`

**Interfaces:**
- Consumes: `ForgeAtom`, `VELOCITY_SCALE` (from Task 3, same file).
- Produces: `FORGE_ATOM_RADIUS`, `MAX_OVERLAP_PCT`, `CompressionResult`,
  `resolveCompression(a, b, radius?): CompressionResult` — consumed by
  Task 8 (the component's collision loop, which accumulates `excessHeatJ`
  into the chamber's heat pool) and by Task 5's temperature tests.

- [ ] **Step 1: Add the failing tests**

Append to `artifacts/genesis/src/lib/stellarForgePhysics.test.ts`:

```ts
import { resolveCompression, FORGE_ATOM_RADIUS } from "./stellarForgePhysics";

describe("resolveCompression", () => {
  it("does nothing when atoms aren't touching", () => {
    const a: ForgeAtom = { x: 0, y: 0, vx: 5, vy: 0, mass: 1 };
    const b: ForgeAtom = { x: 10, y: 0, vx: -5, vy: 0, mass: 1 };
    const result = resolveCompression(a, b, 2.5);
    expect(result.excessHeatJ).toBe(0);
    expect(a.x).toBe(0);
    expect(a.vx).toBe(5);
  });

  it("bounces elastically within the allowed overlap (no heat)", () => {
    const a: ForgeAtom = { x: 0, y: 0, vx: 5, vy: 0, mass: 1 };
    const b: ForgeAtom = { x: 4.5, y: 0, vx: -5, vy: 0, mass: 1 };
    const result = resolveCompression(a, b, 2.5);
    expect(result.excessHeatJ).toBe(0);
    expect(a.vx).toBeCloseTo(-5, 10);
    expect(b.vx).toBeCloseTo(5, 10);
    expect(a.x).toBeCloseTo(-0.25, 10);
    expect(b.x).toBeCloseTo(4.75, 10);
  });

  it("caps position at the overlap floor and converts excess closing energy to heat", () => {
    const a: ForgeAtom = { x: 0, y: 0, vx: 5, vy: 0, mass: 1 };
    const b: ForgeAtom = { x: 3, y: 0, vx: -5, vy: 0, mass: 1 };
    const result = resolveCompression(a, b, 2.5);
    expect(result.excessHeatJ).toBeCloseTo(2250000, 0);
    expect(a.vx).toBeCloseTo(0, 10);
    expect(b.vx).toBeCloseTo(0, 10);
    expect(a.x).toBeCloseTo(-0.625, 10);
    expect(b.x).toBeCloseTo(3.625, 10);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: FAIL — `resolveCompression`/`FORGE_ATOM_RADIUS` don't exist yet.

- [ ] **Step 3: Implement**

Append to `artifacts/genesis/src/lib/stellarForgePhysics.ts`:

```ts
// ---------------------------------------------------------------------------
// CONTACT / COMPRESSION — atoms are allowed to overlap up to MAX_OVERLAP_PCT
// of their summed radii. Within that zone, contact is an ordinary elastic
// bounce. Beyond it, position holds at the floor instead of separating
// further, and the closing energy that would have pushed them tighter is
// converted to heat instead of a bounce (a perfectly-inelastic-along-normal
// impulse, e=0, same impulse formula shape as atomPhysics.ts's ionize case).
// ---------------------------------------------------------------------------
export const FORGE_ATOM_RADIUS = 2.5; // px, tunable — all atoms are hydrogen for now
export const MAX_OVERLAP_PCT = 0.15;  // tunable — max allowed compression depth

export interface CompressionResult {
  /** Joules that exceeded the MAX_OVERLAP_PCT positional-correction budget for this pair. */
  excessHeatJ: number;
}

export function resolveCompression(
  a: ForgeAtom,
  b: ForgeAtom,
  radius: number = FORGE_ATOM_RADIUS,
): CompressionResult {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minD = radius * 2;
  if (dist >= minD || dist === 0) return { excessHeatJ: 0 };

  const nx = dx / dist, ny = dy / dist;
  const overlapPct = (minD - dist) / minD;
  const invA = 1 / a.mass, invB = 1 / b.mass;
  const vNGame = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;

  if (overlapPct <= MAX_OVERLAP_PCT) {
    // Within the allowed compression zone: ordinary elastic separation.
    const overlap = minD - dist;
    a.x -= nx * overlap * 0.5; a.y -= ny * overlap * 0.5;
    b.x += nx * overlap * 0.5; b.y += ny * overlap * 0.5;
    if (vNGame < 0) {
      const jGame = (-2 * vNGame) / (invA + invB);
      a.vx -= jGame * invA * nx; a.vy -= jGame * invA * ny;
      b.vx += jGame * invB * nx; b.vy += jGame * invB * ny;
    }
    return { excessHeatJ: 0 };
  }

  // Beyond the allowed compression floor: hold position at the floor instead
  // of separating further.
  const floorDist = minD * (1 - MAX_OVERLAP_PCT);
  const correction = (floorDist - dist) / 2;
  a.x -= nx * correction; a.y -= ny * correction;
  b.x += nx * correction; b.y += ny * correction;

  let excessHeatJ = 0;
  if (vNGame < 0) {
    const vNMps = vNGame * VELOCITY_SCALE;
    const mu = 1 / (invA + invB);
    excessHeatJ = 0.5 * mu * vNMps * vNMps; // KE removed from the normal component
    const jMps = -vNMps / (invA + invB);    // e=0 impulse: brings vN to zero
    const jGame = jMps / VELOCITY_SCALE;
    a.vx -= jGame * invA * nx; a.vy -= jGame * invA * ny;
    b.vx += jGame * invB * nx; b.vy += jGame * invB * ny;
  }
  return { excessHeatJ };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/lib/stellarForgePhysics.ts artifacts/genesis/src/lib/stellarForgePhysics.test.ts
git commit -m "feat: convert excess Stellar Forge compression into heat"
```

---

### Task 5: `stellarForgePhysics.ts` — temperature, glow, ignition thresholds

**Files:**
- Modify: `artifacts/genesis/src/lib/stellarForgePhysics.ts`
- Modify: `artifacts/genesis/src/lib/stellarForgePhysics.test.ts`

**Interfaces:**
- Consumes: `ForgeAtom`, `VELOCITY_SCALE` (Task 3).
- Produces: `BOLTZMANN_CONSTANT`, `HEAT_POOL_DECAY_PER_SEC`,
  `GLOW_THRESHOLD_K`, `IGNITION_THRESHOLD_K`, `decayHeatPool(heatPoolJ, dt)`,
  `computeCoreTemperatureK(atoms, heatPoolJ)`,
  `glowIntensity(coreTemperatureK)`, `hasIgnited(coreTemperatureK)` — all
  consumed by Task 8 (the component's per-frame loop and rendering).

- [ ] **Step 1: Add the failing tests**

Append to `artifacts/genesis/src/lib/stellarForgePhysics.test.ts`:

```ts
import {
  decayHeatPool,
  computeCoreTemperatureK,
  glowIntensity,
  hasIgnited,
  GLOW_THRESHOLD_K,
  IGNITION_THRESHOLD_K,
} from "./stellarForgePhysics";

describe("decayHeatPool", () => {
  it("reduces the pool proportionally to dt", () => {
    expect(decayHeatPool(100, 1)).toBeCloseTo(50, 10);
  });

  it("never goes negative", () => {
    expect(decayHeatPool(100, 10)).toBe(0);
  });
});

describe("computeCoreTemperatureK", () => {
  it("is zero with no atoms", () => {
    expect(computeCoreTemperatureK([], 0)).toBe(0);
  });

  it("averages kinetic energy plus heat pool across all atoms", () => {
    const atoms: ForgeAtom[] = [
      { x: 0, y: 0, vx: 1, vy: 0, mass: HYDROGEN_MASS_KG },
      { x: 0, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
    ];
    expect(computeCoreTemperatureK(atoms, 1e-20)).toBeCloseTo(243.236, 2);
  });
});

describe("glowIntensity", () => {
  it("is 0 at or below the glow threshold", () => {
    expect(glowIntensity(GLOW_THRESHOLD_K)).toBe(0);
    expect(glowIntensity(0)).toBe(0);
  });

  it("is 1 at or above the ignition threshold", () => {
    expect(glowIntensity(IGNITION_THRESHOLD_K)).toBe(1);
    expect(glowIntensity(IGNITION_THRESHOLD_K * 2)).toBe(1);
  });

  it("ramps linearly between the two thresholds", () => {
    const mid = (GLOW_THRESHOLD_K + IGNITION_THRESHOLD_K) / 2;
    expect(glowIntensity(mid)).toBeCloseTo(0.5, 10);
  });
});

describe("hasIgnited", () => {
  it("is false below the ignition threshold", () => {
    expect(hasIgnited(IGNITION_THRESHOLD_K - 1)).toBe(false);
  });

  it("is true at or above the ignition threshold", () => {
    expect(hasIgnited(IGNITION_THRESHOLD_K)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: FAIL — the new exports don't exist yet.

- [ ] **Step 3: Implement**

Append to `artifacts/genesis/src/lib/stellarForgePhysics.ts`:

```ts
// ---------------------------------------------------------------------------
// TEMPERATURE — whole-chamber average energy per atom, converted to Kelvin
// via the real ideal-gas relation E_avg = (3/2) k_B T. heatPoolJ (from
// resolveCompression) is spread evenly across all atoms present.
// ---------------------------------------------------------------------------
export const BOLTZMANN_CONSTANT = 1.380649e-23; // J/K, CODATA exact
export const HEAT_POOL_DECAY_PER_SEC = 0.5;     // tunable — fraction of heatPoolJ lost per second
export const GLOW_THRESHOLD_K = 2_000_000;      // tunable
export const IGNITION_THRESHOLD_K = 10_000_000; // ~1e7 K, real H-fusion ignition temperature, tunable

export function decayHeatPool(heatPoolJ: number, dt: number): number {
  return Math.max(0, heatPoolJ * (1 - HEAT_POOL_DECAY_PER_SEC * dt));
}

export function computeCoreTemperatureK(atoms: ForgeAtom[], heatPoolJ: number): number {
  if (atoms.length === 0) return 0;
  let keJ = 0;
  for (const a of atoms) {
    const vMps = Math.hypot(a.vx, a.vy) * VELOCITY_SCALE;
    keJ += 0.5 * a.mass * vMps * vMps;
  }
  const avgJ = (keJ + heatPoolJ) / atoms.length;
  return (2 / 3) * avgJ / BOLTZMANN_CONSTANT;
}

/** 0 at/below GLOW_THRESHOLD_K, 1 at/above IGNITION_THRESHOLD_K, linear between. */
export function glowIntensity(coreTemperatureK: number): number {
  if (coreTemperatureK <= GLOW_THRESHOLD_K) return 0;
  if (coreTemperatureK >= IGNITION_THRESHOLD_K) return 1;
  return (coreTemperatureK - GLOW_THRESHOLD_K) / (IGNITION_THRESHOLD_K - GLOW_THRESHOLD_K);
}

export function hasIgnited(coreTemperatureK: number): boolean {
  return coreTemperatureK >= IGNITION_THRESHOLD_K;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: PASS, 16 tests (4 from Task 3 + 3 from Task 4 + 9 new).

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/lib/stellarForgePhysics.ts artifacts/genesis/src/lib/stellarForgePhysics.test.ts
git commit -m "feat: add Stellar Forge temperature and ignition thresholds"
```

---

### Task 6: `stellarForgePhysics.ts` — ignition snapshot

**Files:**
- Modify: `artifacts/genesis/src/lib/stellarForgePhysics.ts`
- Modify: `artifacts/genesis/src/lib/stellarForgePhysics.test.ts`

**Interfaces:**
- Consumes: `ForgeAtom` (Task 3), `IgnitedStar` from `../lib/solarSystem`
  (already built by the concurrent tier3-solar-system effort — see the
  plan header's Amendment; its shape is `{ finalMassKg, composition,
  coreTemperatureK }`, exactly this spec's contract).
- Produces: `snapshotIgnition(atoms, coreTemperatureK): IgnitedStar` —
  consumed by Task 9 (the component, on the ignition frame, feeding
  `igniteCurrentSystem`).

- [ ] **Step 1: Add the failing test**

Append to `artifacts/genesis/src/lib/stellarForgePhysics.test.ts`:

```ts
import { snapshotIgnition } from "./stellarForgePhysics";

describe("snapshotIgnition", () => {
  it("sums atom masses and records all-hydrogen composition", () => {
    const atoms: ForgeAtom[] = [
      { x: 0, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
      { x: 1, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
      { x: 2, y: 0, vx: 0, vy: 0, mass: HYDROGEN_MASS_KG },
    ];
    const star = snapshotIgnition(atoms, 12_000_000);
    expect(star.finalMassKg).toBeCloseTo(3 * HYDROGEN_MASS_KG, 30);
    expect(star.composition).toEqual([{ element: "H", fraction: 1 }]);
    expect(star.coreTemperatureK).toBe(12_000_000);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: FAIL — `snapshotIgnition` doesn't exist yet.

- [ ] **Step 3: Implement**

Append to `artifacts/genesis/src/lib/stellarForgePhysics.ts`. Add the import
at the top of the file, alongside the existing `atomPhysics` import:

```ts
import type { IgnitedStar } from "./solarSystem";
```

Then append:

```ts
// ---------------------------------------------------------------------------
// IGNITION SNAPSHOT — the handoff to lib/solarSystem.ts's
// igniteCurrentSystem (already built). The Forge only reports what it made;
// it does not compute energy output or a stellar class itself.
// ---------------------------------------------------------------------------
export function snapshotIgnition(atoms: ForgeAtom[], coreTemperatureK: number): IgnitedStar {
  const finalMassKg = atoms.reduce((sum, a) => sum + a.mass, 0);
  return {
    finalMassKg,
    composition: [{ element: "H", fraction: 1 }], // isotopic tracking is future scope
    coreTemperatureK,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd artifacts/genesis && pnpm test src/lib/stellarForgePhysics.test.ts`
Expected: PASS, 17 tests (16 from Tasks 3-5 + 1 new).

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/lib/stellarForgePhysics.ts artifacts/genesis/src/lib/stellarForgePhysics.test.ts
git commit -m "feat: add Stellar Forge ignition snapshot"
```

---

### Task 7: `solarSystem.ts` — target mass roll on `SolarSystem`

**Files:**
- Modify: `artifacts/genesis/src/lib/solarSystem.ts`
- Test: `artifacts/genesis/src/lib/solarSystem.test.ts` (new — no test file
  exists for this module yet)

**Interfaces:**
- Consumes: nothing new.
- Produces: `MIN_TARGET_MASS_KG`, `MAX_TARGET_MASS_KG`,
  `rollTargetMassKg(): number`, and a new `SolarSystem.targetMassKg: number`
  field, set by `createSolarSystem`. Consumed by Task 8
  (`rerollForgeTarget`) and Task 9 (the component's target display).

This is an additive change to a file the concurrent tier3-solar-system
effort also touches — it adds one field and one function, doesn't rename or
remove anything that effort's own tasks rely on (`IgnitedStar`,
`applyIgnitedStar`, `SpectralClass`, etc. are untouched).

- [ ] **Step 1: Write the failing tests**

Create `artifacts/genesis/src/lib/solarSystem.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { createSolarSystem, rollTargetMassKg, MIN_TARGET_MASS_KG, MAX_TARGET_MASS_KG } from "./solarSystem";

describe("rollTargetMassKg", () => {
  it("returns a value within the placeholder mass range", () => {
    for (let i = 0; i < 20; i++) {
      const mass = rollTargetMassKg();
      expect(mass).toBeGreaterThanOrEqual(MIN_TARGET_MASS_KG);
      expect(mass).toBeLessThan(MAX_TARGET_MASS_KG);
    }
  });
});

describe("createSolarSystem", () => {
  it("rolls a target mass within range for a new system", () => {
    const system = createSolarSystem("system-1", 0);
    expect(system.targetMassKg).toBeGreaterThanOrEqual(MIN_TARGET_MASS_KG);
    expect(system.targetMassKg).toBeLessThan(MAX_TARGET_MASS_KG);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd artifacts/genesis && pnpm test src/lib/solarSystem.test.ts`
Expected: FAIL — `rollTargetMassKg`/`MIN_TARGET_MASS_KG`/`MAX_TARGET_MASS_KG` don't exist, and `targetMassKg` is not on the returned system.

- [ ] **Step 3: Implement**

In `artifacts/genesis/src/lib/solarSystem.ts`, add to the `SolarSystem` interface (after `star: IgnitedStar | null;`):

```ts
  /** Display-only goal for the Stellar Forge — rolled at system creation, re-rolled by "New Star". Ignition is gated on core temperature, never on hitting this. */
  targetMassKg: number;
```

Add near the top of the file, alongside the other exported constants (after `SOLAR_MASS_KG`):

```ts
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
```

Update `createSolarSystem` to roll it in:

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd artifacts/genesis && pnpm test src/lib/solarSystem.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add artifacts/genesis/src/lib/solarSystem.ts artifacts/genesis/src/lib/solarSystem.test.ts
git commit -m "feat: add target mass roll to SolarSystem"
```

---

### Task 8: `useGameState.ts` — reroll the Forge target

**Files:**
- Modify: `artifacts/genesis/src/hooks/useGameState.ts`
- Test: `artifacts/genesis/src/hooks/useGameState.forge.test.ts` (new)

**Interfaces:**
- Consumes: `rollTargetMassKg` from `../lib/solarSystem` (Task 7). The
  chamber-lock/ignition path itself needs nothing new here —
  `currentSystem.star` and `igniteCurrentSystem` already exist.
- Produces: `rerollForgeTarget(): void` — consumed by Task 9
  (`StellarForgeWindow.tsx`'s "New Star" confirm handler).

- [ ] **Step 1: Write the failing tests**

Create `artifacts/genesis/src/hooks/useGameState.forge.test.ts`:

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { useGameState } from "./useGameState";
import { MIN_TARGET_MASS_KG, MAX_TARGET_MASS_KG } from "../lib/solarSystem";

describe("rerollForgeTarget", () => {
  beforeEach(() => {
    useGameState.getState().resetSave();
  });

  it("changes the current system's target mass, within range", () => {
    const before = useGameState.getState().currentSystem.targetMassKg;
    useGameState.getState().rerollForgeTarget();
    const after = useGameState.getState().currentSystem.targetMassKg;
    expect(after).toBeGreaterThanOrEqual(MIN_TARGET_MASS_KG);
    expect(after).toBeLessThan(MAX_TARGET_MASS_KG);
    // Not a strict inequality check against `before` — a reroll landing on
    // the same value by chance is valid; this just confirms the action runs
    // and produces an in-range value.
  });

  it("is a no-op once the current system's star has ignited", () => {
    useGameState.setState((state) => ({
      currentSystem: { ...state.currentSystem, star: { finalMassKg: 1, composition: [], coreTemperatureK: 1e7 } },
    }));
    const before = useGameState.getState().currentSystem.targetMassKg;
    useGameState.getState().rerollForgeTarget();
    expect(useGameState.getState().currentSystem.targetMassKg).toBe(before);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd artifacts/genesis && pnpm test src/hooks/useGameState.forge.test.ts`
Expected: FAIL — `rerollForgeTarget` doesn't exist yet.

- [ ] **Step 3: Implement**

In `artifacts/genesis/src/hooks/useGameState.ts`, the existing import from
`../lib/solarSystem` (line 11) is:

```ts
import { createSolarSystem, applyIgnitedStar, isSystemComplete, stageForMass, MAX_PLANET_MASS_JUPITER, type SolarSystem, type IgnitedStar } from "../lib/solarSystem";
```

Add `rollTargetMassKg` to that same import list (do not add a second import
line for this module):

```ts
import { createSolarSystem, applyIgnitedStar, isSystemComplete, stageForMass, MAX_PLANET_MASS_JUPITER, rollTargetMassKg, type SolarSystem, type IgnitedStar } from "../lib/solarSystem";
```

Add to the `GameState` interface, near `igniteCurrentSystem`:

```ts
  rerollForgeTarget: () => void;
```

Add the action inside the store body, alongside `igniteCurrentSystem`:

```ts
      rerollForgeTarget: () => {
        set((state) => {
          if (state.currentSystem.star !== null) return state; // already ignited — nothing to reroll
          return { currentSystem: { ...state.currentSystem, targetMassKg: rollTargetMassKg() } };
        });
      },
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd artifacts/genesis && pnpm test src/hooks/useGameState.forge.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Run the full test suite to confirm nothing else broke**

Run: `cd artifacts/genesis && pnpm test`
Expected: PASS, all 24 tests (3 in `atomPhysics.test.ts` from Task 2, 17 in `stellarForgePhysics.test.ts` from Tasks 3-6, 2 in `solarSystem.test.ts` from Task 7, 2 in `useGameState.forge.test.ts` from this task).

- [ ] **Step 6: Commit**

```bash
git add artifacts/genesis/src/hooks/useGameState.ts artifacts/genesis/src/hooks/useGameState.forge.test.ts
git commit -m "feat: add Stellar Forge target reroll action"
```

---

### Task 9: `StellarForgeWindow.tsx` — the chamber component

**Files:**
- Create: `artifacts/genesis/src/components/StellarForgeWindow.tsx`

**Interfaces:**
- Consumes: everything from `lib/stellarForgePhysics.ts` (Tasks 3-6),
  `useGameState`'s existing `currentSystem`/`igniteCurrentSystem` plus
  Task 8's `rerollForgeTarget`, `onSpawnAtom` from `../lib/atomSpawner`
  (existing), `AlertDialog*` from `@/components/ui/alert-dialog`
  (existing), `Button` from `@/components/ui/button` (existing).
- Produces: `StellarForgeWindow` component. **Not** consumed by anything in
  this plan — the concurrent tier3-solar-system effort's own Task 6 imports
  it into `CreationWindow.tsx` once this file exists (see that plan's
  Amendment/precondition note). This plan does not create
  `CreationWindow.tsx` or touch `ChamberHost.tsx`.

No automated test for this task (Canvas/rAF component, matching how
`FusionWindow.tsx`/`ReactionWindow.tsx` have no tests today) — verified
manually in Task 10.

- [ ] **Step 1: Implement**

Create `artifacts/genesis/src/components/StellarForgeWindow.tsx`:

```tsx
import { useRef, useEffect, useCallback, useState } from "react";
import { useGameState } from "../hooks/useGameState";
import { onSpawnAtom } from "../lib/atomSpawner";
import {
  applyCentralPull,
  applyForgeGravity,
  resolveCompression,
  decayHeatPool,
  computeCoreTemperatureK,
  glowIntensity,
  hasIgnited,
  snapshotIgnition,
  makeForgeAtom,
  FORGE_ATOM_RADIUS,
  type ForgeAtom,
} from "../lib/stellarForgePhysics";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/**
 * The Stellar Forge, one tab of Tier 3's Creation Window. Player spawns
 * hydrogen atoms; a constant central pull plus capped pairwise gravity
 * (lib/stellarForgePhysics.ts) compresses them toward the center. Atoms glow
 * as core temperature climbs, and crossing the real ~1e7 K ignition
 * threshold freezes the sim into a locked, stable star.
 */

const WINDOW_WIDTH = 560;
const WINDOW_HEIGHT = 380;
const WINDOW_RADIUS = 20;

function randomSpawnPoint(hw: number, hh: number): { x: number; y: number } {
  return {
    x: (Math.random() - 0.5) * (hw * 2 - FORGE_ATOM_RADIUS * 4),
    y: (Math.random() - 0.5) * (hh * 2 - FORGE_ATOM_RADIUS * 4),
  };
}

export function StellarForgeWindow() {
  const mountRef = useRef<HTMLDivElement>(null);
  const star = useGameState(s => s.currentSystem.star);
  const targetMassKg = useGameState(s => s.currentSystem.targetMassKg);
  const igniteCurrentSystem = useGameState(s => s.igniteCurrentSystem);
  const rerollForgeTarget = useGameState(s => s.rerollForgeTarget);
  const igniteCurrentSystemRef = useRef(igniteCurrentSystem);
  igniteCurrentSystemRef.current = igniteCurrentSystem;

  const atomsRef = useRef<ForgeAtom[]>([]);
  const heatPoolJRef = useRef(0);
  const halfWRef = useRef(280);
  const halfHRef = useRef(190);
  const rafRef = useRef(0);
  const prevTRef = useRef(0);
  const forgeLocked = star !== null;
  const lockedRef = useRef(forgeLocked);
  lockedRef.current = forgeLocked;
  const [displayTempK, setDisplayTempK] = useState(0);
  const lastDisplayPushRef = useRef(0);

  const spawnAtom = useCallback((x: number, y: number) => {
    if (lockedRef.current) return;
    atomsRef.current.push(makeForgeAtom(x, y));
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    mount.appendChild(canvas);

    const applySize = (w: number, h: number) => {
      halfWRef.current = w / 2; halfHRef.current = h / 2;
      const dpr = window.devicePixelRatio;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    };

    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      if (width > 0 && height > 0) applySize(width, height);
    });
    ro.observe(mount);
    applySize(mount.clientWidth || 560, mount.clientHeight || 380);

    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);
      if (prevTRef.current === 0) { prevTRef.current = now; return; }
      const dt = Math.min((now - prevTRef.current) / 1000, 0.033);
      prevTRef.current = now;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const hw = halfWRef.current, hh = halfHRef.current;
      const dpr = window.devicePixelRatio;
      const atoms = atomsRef.current;

      if (!lockedRef.current) {
        applyCentralPull(atoms, dt);
        applyForgeGravity(atoms, dt);

        for (const a of atoms) {
          a.x += a.vx * dt; a.y += a.vy * dt;
        }

        // Wall reflection
        for (const a of atoms) {
          if (a.x - FORGE_ATOM_RADIUS < -hw) { a.x = -hw + FORGE_ATOM_RADIUS; if (a.vx < 0) a.vx = -a.vx; }
          if (a.x + FORGE_ATOM_RADIUS > hw) { a.x = hw - FORGE_ATOM_RADIUS; if (a.vx > 0) a.vx = -a.vx; }
          if (a.y - FORGE_ATOM_RADIUS < -hh) { a.y = -hh + FORGE_ATOM_RADIUS; if (a.vy < 0) a.vy = -a.vy; }
          if (a.y + FORGE_ATOM_RADIUS > hh) { a.y = hh - FORGE_ATOM_RADIUS; if (a.vy > 0) a.vy = -a.vy; }
        }

        // Contact / compression
        let frameHeatJ = 0;
        for (let i = 0; i < atoms.length; i++) {
          for (let j = i + 1; j < atoms.length; j++) {
            const result = resolveCompression(atoms[i], atoms[j]);
            frameHeatJ += result.excessHeatJ;
          }
        }
        heatPoolJRef.current = decayHeatPool(heatPoolJRef.current, dt) + frameHeatJ;

        const coreTemperatureK = computeCoreTemperatureK(atoms, heatPoolJRef.current);

        if (now - lastDisplayPushRef.current > 100) {
          lastDisplayPushRef.current = now;
          setDisplayTempK(coreTemperatureK);
        }

        if (atoms.length > 0 && hasIgnited(coreTemperatureK)) {
          const ignitedStar = snapshotIgnition(atoms, coreTemperatureK);
          igniteCurrentSystemRef.current(ignitedStar);
        }
      }

      // Render
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const glow = lockedRef.current ? 1 : glowIntensity(computeCoreTemperatureK(atoms, heatPoolJRef.current));
      for (const a of atomsRef.current) {
        const sx = (a.x + hw) * dpr, sy = (hh - a.y) * dpr;
        const r = FORGE_ATOM_RADIUS * dpr;

        if (glow > 0) {
          const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3);
          gr.addColorStop(0, `rgba(255,180,80,${0.5 * glow})`);
          gr.addColorStop(1, "rgba(255,180,80,0)");
          ctx.beginPath();
          ctx.arc(sx, sy, r * 3, 0, Math.PI * 2);
          ctx.fillStyle = gr;
          ctx.fill();
        }

        const coreColor = glow > 0
          ? `rgb(${Math.round(120 + 135 * glow)},${Math.round(160 - 60 * glow)},${Math.round(255 - 175 * glow)})`
          : "rgb(120,160,255)";
        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      if (mount.contains(canvas)) mount.removeChild(canvas);
    };
  }, []);

  useEffect(() => onSpawnAtom(pos => {
    const p = pos ?? randomSpawnPoint(halfWRef.current, halfHRef.current);
    spawnAtom(p.x, p.y);
  }), [spawnAtom]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const mount = mountRef.current;
    if (!mount) return;
    const rect = mount.getBoundingClientRect();
    const wx = e.clientX - rect.left - rect.width / 2;
    const wy = -(e.clientY - rect.top - rect.height / 2);
    spawnAtom(wx, wy);
  }, [spawnAtom]);

  const handleConfirmNewStar = useCallback(() => {
    atomsRef.current = [];
    heatPoolJRef.current = 0;
    setDisplayTempK(0);
    rerollForgeTarget();
  }, [rerollForgeTarget]);

  return (
    <div className="flex flex-col gap-2" style={{ width: WINDOW_WIDTH }}>
      <div
        ref={mountRef}
        onClick={handleClick}
        data-testid="stellar-forge-canvas"
        style={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT, borderRadius: WINDOW_RADIUS, flexShrink: 0 }}
        className="relative overflow-hidden bg-black cursor-crosshair border border-white/10"
      >
        <div className="absolute bottom-3 left-3 pointer-events-none select-none opacity-35 font-mono text-[10px] text-muted-foreground tracking-widest">
          STELLAR FORGE
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-1" data-testid="stellar-forge-status">
        <div className="font-mono text-xs text-muted-foreground">
          {forgeLocked
            ? `IGNITED — ${star?.coreTemperatureK.toExponential(2)} K`
            : `Core: ${displayTempK.toExponential(2)} K · Target: ${targetMassKg.toExponential(2)} kg`}
        </div>

        {/* Pre-ignition only. Once a star exists it's locked into the current
            system's planet-building flow (owned by Planetary Accretion) —
            tossing an already-ignited star out is a bigger, separate
            feature, not in scope here. */}
        {!forgeLocked && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" data-testid="button-new-star">New Star</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Start a new star?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will discard the current star and reroll new system requirements.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmNewStar}>Confirm</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `cd artifacts/genesis && pnpm typecheck`
Expected: no new errors from this file.

- [ ] **Step 3: Commit**

```bash
git add artifacts/genesis/src/components/StellarForgeWindow.tsx
git commit -m "feat: add StellarForgeWindow chamber component"
```

---

### Task 10: Manual playtest and tuning pass

**Files:**
- Modify (if tuning needed): `artifacts/genesis/src/lib/stellarForgePhysics.ts`

No new automated tests — this task exercises the real browser behavior the
unit tests can't reach (visual glow ramp, actual time-to-ignition feel,
click-to-spawn responsiveness). `CreationWindow.tsx`/`ChamberHost.tsx`
wiring is owned by the concurrent tier3-solar-system effort and may not
exist yet, so this task verifies `StellarForgeWindow` via a **temporary,
uncommitted** local mount rather than waiting on that.

- [ ] **Step 1: Run the full test suite once more**

Run: `cd artifacts/genesis && pnpm test && pnpm typecheck`
Expected: PASS.

- [ ] **Step 2: Temporarily mount the component for visual testing**

Check first whether `CreationWindow.tsx` already exists (the concurrent
effort may have landed it by now):

Run: `ls artifacts/genesis/src/components/CreationWindow.tsx`

If it exists and is already wired into `ChamberHost.tsx`, skip straight to
Step 3 — jump to Tier 3 via the existing debug panel (top-right bug icon,
already built — `DebugPanel.tsx` / `debugSetTier`) and the real tabs will
show it.

If it does **not** exist yet, temporarily edit
`artifacts/genesis/src/components/ChamberHost.tsx` to register
`StellarForgeWindow` directly under the existing `"solar-creation"` chamber
id, just for this manual check:

```ts
import { StellarForgeWindow } from "./StellarForgeWindow";
// ...
const CHAMBER_COMPONENTS: Record<string, ComponentType> = {
  reaction: ReactionWindow,
  fusion: FusionWindow,
  "solar-creation": StellarForgeWindow, // TEMPORARY — revert before finishing this task
};
```

- [ ] **Step 3: Start the dev server and reach Tier 3**

Use the `run` skill (or `cd artifacts/genesis && pnpm dev`) to launch the
app. Click the debug panel's bug icon (top-right) and select Tier 3 —
`debugSetTier(3)` is already built for exactly this, no need to fake it via
devtools console or lower energy thresholds.

- [ ] **Step 4: Verify the Stellar Forge chamber**

Confirm:
- Clicking inside the canvas spawns atoms.
- Atoms visibly drift toward the center over time (central pull) and pull
  toward each other at close range (pairwise gravity), without ever fully
  overlapping past a small amount.
- Spawning many atoms near the center raises the displayed core
  temperature; atoms begin visibly glowing (orange tint) as it climbs.
- Continuing to add atoms eventually crosses the ignition threshold: the
  canvas locks (status text shows "IGNITED"), atoms stop moving, and
  clicking the canvas no longer spawns new atoms.
- Clicking "New Star" before ignition shows the confirm dialog; confirming
  clears the canvas and shows a new target mass. The button is hidden once
  a star has ignited.

- [ ] **Step 5: Revert the temporary `ChamberHost.tsx` edit, if made**

Run: `cd /home/mayank/idle_atoms && git diff --stat artifacts/genesis/src/components/ChamberHost.tsx`

If Step 2 modified this file, revert it — it's not this plan's file to
change:

Run: `git checkout -- artifacts/genesis/src/components/ChamberHost.tsx`

- [ ] **Step 6: Tune constants if the feel is off**

If ignition happens too fast/slow, or the glow ramp is invisible/abrupt,
adjust the tunable constants in `lib/stellarForgePhysics.ts`
(`CENTRAL_PULL_ACCEL`, `MAX_ACCEL_PER_PAIR`, `GRAVITY_SCALE`,
`HEAT_POOL_DECAY_PER_SEC`, `GLOW_THRESHOLD_K`, `IGNITION_THRESHOLD_K`) —
they're all named exports specifically so this doesn't require touching
logic. Re-run `pnpm test` after any change, since Task 2-6's tests assert
exact values derived from some of these constants (e.g. the
`MAX_ACCEL_PER_PAIR`-based cap tests in Task 3) — update the corresponding
expected values in the same commit if a tuned constant changes a test's
expected output.

- [ ] **Step 7: Commit any tuning changes**

```bash
git add artifacts/genesis/src/lib/stellarForgePhysics.ts artifacts/genesis/src/lib/stellarForgePhysics.test.ts
git commit -m "tune: adjust Stellar Forge physics constants after playtest"
```

(Skip this commit if no tuning was needed.)
