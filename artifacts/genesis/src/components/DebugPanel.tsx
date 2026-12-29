import { useState } from "react";
import { Bug } from "lucide-react";
import { useGameState } from "../hooks/useGameState";
import { TIERS } from "../config/tiers";
import { joulesToEv } from "../lib/energyUnits";
import { DEBUG_ENABLED } from "../config/debug";

const TEN_KEV_IN_EV = 1e4;
const ONE_GIGAJOULE_IN_EV = joulesToEv(1e9);

/**
 * Dev-only cheat panel: jump to any tier, or grant 10 keV / 1 GJ of energy.
 * Gated entirely by DEBUG_ENABLED (config/debug.ts) — flip that off to
 * remove the button from the game with no other changes needed.
 */
export function DebugPanel() {
  const [open, setOpen] = useState(false);
  const debugSetTier = useGameState((s) => s.debugSetTier);
  const addEnergy = useGameState((s) => s.addEnergy);

  if (!DEBUG_ENABLED) return null;

  return (
    <div className="fixed top-3 right-3 z-50">
      <button
        onClick={() => setOpen((v) => !v)}
        className="p-2 rounded-full bg-amber-500/90 text-black shadow-lg
                   hover:bg-amber-400 transition-colors"
        title="Debug Panel"
        data-testid="button-debug-panel-toggle"
      >
        <Bug size={16} />
      </button>

      {open && (
        <div
          className="mt-2 w-48 rounded-lg border border-amber-500/50 bg-black/90
                     backdrop-blur-sm p-3 flex flex-col gap-2 shadow-xl"
        >
          <div className="text-[10px] uppercase tracking-widest text-amber-400 font-mono mb-1">
            Debug
          </div>

          {TIERS.map((t) => (
            <button
              key={t.level}
              onClick={() => debugSetTier(t.level)}
              className="text-xs font-mono text-left px-2 py-1 rounded
                         bg-white/5 text-white hover:bg-amber-500/20 transition-colors"
              data-testid={`button-debug-tier-${t.level}`}
            >
              Tier {t.level} — {t.name}
            </button>
          ))}

          <div className="h-px bg-white/10 my-1" />

          <button
            onClick={() => addEnergy(TEN_KEV_IN_EV)}
            className="text-xs font-mono text-left px-2 py-1 rounded
                       bg-white/5 text-white hover:bg-amber-500/20 transition-colors"
            data-testid="button-debug-add-kev"
          >
            +10 keV Energy
          </button>

          <button
            onClick={() => addEnergy(ONE_GIGAJOULE_IN_EV)}
            className="text-xs font-mono text-left px-2 py-1 rounded
                       bg-white/5 text-white hover:bg-amber-500/20 transition-colors"
            data-testid="button-debug-add-energy"
          >
            +1 GJ Energy
          </button>
        </div>
      )}
    </div>
  );
}
