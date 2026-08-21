import { ComponentType } from "react";
import { TIERS } from "../config/tiers";
import { ReactionWindow } from "./ReactionWindow";
import { FusionWindow } from "./FusionWindow";

/**
 * Maps a chamber id (from config/tiers.ts) to the component that renders it.
 * Chambers without an entry here (not built yet) are silently skipped, so
 * unlocking a tier ahead of its chamber's implementation doesn't crash.
 */
const CHAMBER_COMPONENTS: Record<string, ComponentType> = {
  reaction: ReactionWindow,
  fusion: FusionWindow,
};

/**
 * Renders every chamber unlocked so far, not just the current tier's — earlier
 * chambers keep running once unlocked, feeding energy upward alongside newer
 * ones.
 */
export function ChamberHost({ tier }: { tier: number }) {
  const unlockedChambers = TIERS
    .filter(t => t.level <= tier)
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
