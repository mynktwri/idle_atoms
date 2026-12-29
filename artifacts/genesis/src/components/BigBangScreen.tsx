import { useGameState } from "../hooks/useGameState";

export function BigBangScreen() {
  const prestigedBlackHoles = useGameState(s => s.prestigedBlackHoles);
  const universeMassKg = useGameState(s => s.universeMassKg);
  const beginAnew = useGameState(s => s.beginAnew);

  const handleBeginAnew = () => {
    if (confirm("This permanently ends this universe and starts a brand new save. Continue?")) {
      beginAnew();
    }
  };

  return (
    <div className="h-[100dvh] w-full bg-black text-foreground font-sans flex flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-3xl font-light tracking-[0.3em] text-accent uppercase">The Universe Ends</h1>
      <div className="flex gap-8 font-mono text-sm text-muted-foreground">
        <div className="flex flex-col items-center gap-1">
          <span className="uppercase tracking-widest text-xs">Prestiges</span>
          <span className="text-2xl text-foreground">{prestigedBlackHoles.length}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="uppercase tracking-widest text-xs">Final Universe Mass</span>
          <span className="text-2xl text-foreground">{universeMassKg.toExponential(2)} kg</span>
        </div>
      </div>
      <button
        onClick={handleBeginAnew}
        data-testid="button-begin-anew"
        className="px-8 py-4 rounded-lg bg-accent text-white font-bold tracking-widest shadow-[0_0_20px_rgba(255,20,147,0.4)]"
      >
        Begin Anew
      </button>
    </div>
  );
}
