import { useEffect, useRef } from "react";
import { useGameState } from "./useGameState";
import { computeRates, computeAtomRate } from "../lib/gameLogic";
import { requestSpawnAtom } from "../lib/atomSpawner";
import { requestCaptureFe, AUTO_CAPTURE_FE_PER_SEC } from "../lib/feCapture";

export function useGameLoop() {
  const state = useGameState();
  const lastSaveTime = useRef(Date.now());
  // Fractional atoms carried between ticks, so e.g. 1.1 atoms/s still spawns steadily.
  const atomAccum = useRef(0);
  const feAccum = useRef(0);

  useEffect(() => {
    const interval = setInterval(() => {
      if (state.bigBangTriggered) return;
      const rates = computeRates(state);
      atomAccum.current += computeAtomRate(state) * 0.2;
      while (atomAccum.current >= 1) {
        atomAccum.current -= 1;
        requestSpawnAtom(); // each enabled chamber decides whether to take it
      }
      if (state.upgrades.has("auto-capture-fe")) {
        feAccum.current += AUTO_CAPTURE_FE_PER_SEC * 0.2;
        while (feAccum.current >= 1) {
          feAccum.current -= 1;
          requestCaptureFe(); // no-op if the Fusion Chamber isn't mounted or has no Fe
        }
      }
      state.tick(rates.energyDelta, rates.matterDelta);
      state.tickSystemGrowth(0.2);
      state.tickBlackHole(0.2);
      state.tickUniverseMass(0.2);
    }, 200);

    return () => clearInterval(interval);
  }, [state]);

  // We could implement autosave by leveraging Zustand persist automatically,
  // but let's manually trigger a re-render or save loop if needed, 
  // actually Zustand persist autosaves whenever state changes.
  // We can just trust Zustand to save.
}
