import { useSyncExternalStore } from "react";
import { getAutoRelease, setAutoRelease, onAutoReleaseChange, type ChamberId } from "../lib/atomSpawner";

/**
 * Sits beside ClearChamberButton. When on, the ADD ATOM button releases an atom
 * into this chamber; when off, it does nothing for this chamber only.
 */
export function ReleaseToggleButton({ chamber }: { chamber: ChamberId }) {
  const on = useSyncExternalStore(onAutoReleaseChange, () => getAutoRelease(chamber));

  return (
    <button
      type="button"
      title={on ? "Auto-release: on" : "Auto-release: off"}
      aria-label="Toggle auto-release"
      aria-pressed={on}
      data-testid="button-toggle-auto-release"
      onClick={e => { e.stopPropagation(); setAutoRelease(chamber, !on); }}
      className={`absolute top-3 left-11 z-10 p-1.5 rounded-md transition-colors cursor-pointer
                  ${on ? "bg-primary/30 hover:bg-primary/40" : "bg-white/10 hover:bg-white/20"}`}
    >
      <img
        src={`${import.meta.env.BASE_URL}atom_inv.png`}
        alt=""
        width={14}
        height={14}
        className={`block transition-opacity ${on ? "opacity-100" : "opacity-40"}`}
      />
    </button>
  );
}
