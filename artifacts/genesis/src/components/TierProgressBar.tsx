import { TIERS } from "../config/tiers";
import { useGameState } from "../hooks/useGameState";

// Log scale: tier thresholds span 0 eV to 4 MeV, so linear would bunch tiers 1-3 together.
const pos = (ev: number) => Math.log10(1 + ev);
const MAX = pos(TIERS[TIERS.length - 1].lifetimeEnergyReq);

/** Thin grey line that turns white left-to-right with lifetime energy; one unlabeled dot per tier. */
export function TierProgressBar() {
  const lifetime = useGameState((s) => s.lifetimeEnergy);
  const tier = useGameState((s) => s.tier);
  const fill = Math.min(1, pos(lifetime) / MAX) * 100;

  return (
    <div className="w-full px-6 pt-6" data-testid="tier-progress-bar">
      <div className="relative h-3 mx-auto" style={{ maxWidth: 1180 }}>
        <div className="absolute top-1/2 left-0 right-0 h-0.5 -translate-y-1/2 bg-zinc-600" />
        <div
          className="absolute top-1/2 left-0 h-0.5 -translate-y-1/2 bg-white transition-[width] duration-500"
          style={{ width: `${fill}%` }}
        />
        {TIERS.map((t) => (
          <div
            key={t.level}
            className={`absolute top-1/2 w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${
              tier >= t.level ? "bg-white" : "bg-zinc-600"
            }`}
            style={{ left: `${(pos(t.lifetimeEnergyReq) / MAX) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}
