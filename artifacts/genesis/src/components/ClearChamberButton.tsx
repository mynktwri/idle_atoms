import { Trash2 } from "lucide-react";

/** Top-left corner button that empties a chamber of its atoms. Native tooltip says "Clear". */
export function ClearChamberButton({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      title="Clear"
      aria-label="Clear"
      data-testid="button-clear-chamber"
      onClick={e => { e.stopPropagation(); onClear(); }}
      className="absolute top-3 left-3 z-10 p-1.5 rounded-md bg-white/10 text-white/60
                 hover:bg-white/20 hover:text-white transition-colors cursor-pointer"
    >
      <Trash2 size={14} />
    </button>
  );
}
