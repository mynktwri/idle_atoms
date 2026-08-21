import { useCallback } from "react";
import { ChevronUp, ChevronDown } from "lucide-react";
import { FUSION_ELEMENTS } from "../lib/fusionChain";

interface AccelerateDialProps {
  elements: string[]; // unlocked elements, in display order
  selected: string;
  onChange: (element: string) => void;
}

/**
 * Click-to-cycle dial for picking which Fusion Chamber element the
 * Accelerate button targets. Tied to AccelerateButton — selection lives in
 * the parent so both controls share it. No scroll-wheel binding — it fought
 * with page scroll.
 */
export function AccelerateDial({ elements, selected, onChange }: AccelerateDialProps) {
  const step = useCallback((dir: 1 | -1) => {
    if (elements.length === 0) return;
    const idx = elements.indexOf(selected);
    const nextIdx = (idx + dir + elements.length) % elements.length;
    onChange(elements[nextIdx]);
  }, [elements, selected, onChange]);

  const el = FUSION_ELEMENTS[selected];

  return (
    <div
      data-testid="accelerate-dial"
      className="flex flex-col items-center justify-between py-2 px-1 w-16 rounded-xl bg-gradient-to-b from-accent/10 to-accent/5 border border-accent/30 select-none"
    >
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={elements.length < 2}
        className="text-accent/60 hover:text-accent disabled:opacity-30 disabled:cursor-not-allowed"
        data-testid="button-accelerate-dial-up"
        aria-label="Previous element"
      >
        <ChevronUp size={16} />
      </button>

      <div className="flex flex-col items-center gap-0.5 py-1">
        <span
          className="w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: el ? `#${el.coreHex.toString(16).padStart(6, "0")}` : undefined }}
        />
        <span className="font-mono text-sm font-semibold tracking-wide" data-testid="accelerate-dial-element">
          {el?.id ?? "—"}
        </span>
      </div>

      <button
        type="button"
        onClick={() => step(1)}
        disabled={elements.length < 2}
        className="text-accent/60 hover:text-accent disabled:opacity-30 disabled:cursor-not-allowed"
        data-testid="button-accelerate-dial-down"
        aria-label="Next element"
      >
        <ChevronDown size={16} />
      </button>
    </div>
  );
}
