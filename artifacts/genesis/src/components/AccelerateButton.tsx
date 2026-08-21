import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { useGameState } from "../hooks/useGameState";
import { FUSION_ELEMENT_ORDER, accelerationCost } from "../lib/fusionChain";
import { requestAccelerateElement } from "../lib/fusionAccelerator";
import { AccelerateDial } from "./AccelerateDial";

export function AccelerateButton() {
  const energy = useGameState((s) => s.energy);
  const fusionDiscovered = useGameState((s) => s.fusionDiscovered);
  const fusionElementCounts = useGameState((s) => s.fusionElementCounts);
  const accelerateElement = useGameState((s) => s.accelerateElement);

  const unlockedElements = useMemo(
    () => FUSION_ELEMENT_ORDER.filter((id) => fusionDiscovered[id]),
    [fusionDiscovered]
  );

  const [selected, setSelected] = useState(unlockedElements[0] ?? "H");
  const activeElement = unlockedElements.includes(selected) ? selected : unlockedElements[0];

  const count = activeElement ? (fusionElementCounts[activeElement] || 0) : 0;
  const cost = activeElement ? accelerationCost(activeElement, count) : 0;
  const affordable = !!activeElement && count > 0 && energy >= cost;

  const handleClick = () => {
    if (!activeElement || !affordable) return;
    if (accelerateElement(activeElement, cost)) {
      requestAccelerateElement(activeElement);
    }
  };

  return (
    <div className="flex gap-2 flex-1 max-w-[340px]">
      <AccelerateDial
        elements={unlockedElements}
        selected={activeElement ?? "H"}
        onChange={setSelected}
      />
      <motion.button
        whileHover={affordable ? { scale: 1.02 } : undefined}
        whileTap={affordable ? { scale: 0.95 } : undefined}
        onClick={handleClick}
        disabled={!affordable}
        className="flex-1 py-6 px-4 rounded-xl bg-gradient-to-b from-accent/20 to-accent/5 border border-accent/30 text-accent-foreground font-semibold text-lg shadow-[0_0_15px_hsl(var(--accent)/0.15)] hover:shadow-[0_0_25px_hsl(var(--accent)/0.3)] transition-shadow duration-300 group disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-[0_0_15px_hsl(var(--accent)/0.15)]"
        data-testid="button-accelerate-particle"
      >
        <span className="block mb-1 group-active:text-white transition-colors">
          ACCELERATE {activeElement ?? "—"}
        </span>
        <span className="block text-sm font-mono font-normal text-accent/70">
          -{cost.toLocaleString()} eV
        </span>
      </motion.button>
    </div>
  );
}
