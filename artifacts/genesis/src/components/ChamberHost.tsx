import { ComponentType } from "react";
import { TIERS } from "../config/tiers";
import { ReactionWindow } from "./ReactionWindow";
import { FusionWindow } from "./FusionWindow";
import { SolarProgressWindow } from "./SolarProgressWindow";
import { CreationWindow } from "./CreationWindow";
import { BlackHoleWindow } from "./BlackHoleWindow";

/**
 * Maps a chamber id (from config/tiers.ts) to the component that renders it.
 * Chambers without an entry here (not built yet) are silently skipped, so
 * unlocking a tier ahead of its chamber's implementation doesn't crash.
 */
const CHAMBER_COMPONENTS: Record<string, ComponentType> = {
  reaction: ReactionWindow,
  fusion: FusionWindow,
  "solar-progress": SolarProgressWindow,
  "solar-creation": CreationWindow,
  blackhole: BlackHoleWindow,
};

/**
 * Renders every chamber unlocked so far, not just the current tier's — earlier
 * chambers keep running once unlocked, feeding energy upward alongside newer
 * ones. Newest tier's chamber(s) first — the caller stacks these top to
 * bottom, and the newest unlock should be the one you see without scrolling.
 */
export function ChamberHost({ tier }: { tier: number }) {
  const unlockedChambers = [...TIERS]
    .filter(t => t.level <= tier)
    .reverse()
    .flatMap(t => t.chambers);

  return (
    <>
      {unlockedChambers.map(chamber => {
        const Chamber = CHAMBER_COMPONENTS[chamber.id];
        return Chamber ? <Chamber key={chamber.id} /> : null;
      })}
    </>
  );
}
