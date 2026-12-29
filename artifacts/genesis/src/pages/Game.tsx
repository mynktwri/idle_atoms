import React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { useGameLoop } from "../hooks/useGameLoop";
import { useGameState } from "../hooks/useGameState";
import { ChamberHost } from "../components/ChamberHost";
import { ResourceBar } from "../components/ResourceBar";
import { CollideButton } from "../components/CollideButton";
import { AccelerateButton } from "../components/AccelerateButton";
import { CaptureFeButton } from "../components/CaptureFeButton";
import { BuildingPanel } from "../components/BuildingPanel";
import { UpgradePanel } from "../components/UpgradePanel";
import { PrestigePanel } from "../components/PrestigePanel";
import { DebugPanel } from "../components/DebugPanel";
import { TierProgressBar } from "../components/TierProgressBar";
import { BigBangScreen } from "../components/BigBangScreen";
import { isSupermassive } from "../lib/blackHole";
import { Trash2 } from "lucide-react";

const COLUMN_WIDTH = 560; // px — both columns share this width so they line up

export default function Game() {
  useGameLoop();
  const state = useGameState();

  if (state.bigBangTriggered) {
    return <BigBangScreen />;
  }

  return (
    <div className="h-[100dvh] w-full bg-background text-foreground font-sans overflow-y-auto">
      <DebugPanel />

      <button
        onClick={() => {
          if (confirm("Wipe save? This cannot be undone.")) state.resetSave();
        }}
        className="fixed bottom-4 right-4 z-40 p-1.5 rounded-full bg-black/50
                   text-muted-foreground hover:text-destructive hover:bg-black/70
                   transition-colors backdrop-blur-sm"
        title="Reset Save"
        data-testid="button-reset-save"
      >
        <Trash2 size={14} />
      </button>

      <TierProgressBar />

      <div className="w-full flex flex-col lg:flex-row lg:justify-center gap-8 p-6">

        {/* ── Left column — resources, controls, buildings/upgrades/prestige ── */}
        <div className="flex flex-col items-start" style={{ width: COLUMN_WIDTH, flexShrink: 0 }}>
          <div className="w-full">
            <ResourceBar />
            {state.fusionDiscovered?.Fe && (
              <div className="px-6 pt-6 flex gap-3 justify-center">
                <CaptureFeButton disabled={(state.fusionElementCounts?.Fe ?? 0) === 0} />
                {state.capturedFe > 10 && (
                  <CaptureFeButton all disabled={(state.fusionElementCounts?.Fe ?? 0) === 0} />
                )}
              </div>
            )}
            <div className="p-6 flex gap-3 justify-center border-b border-border/50">
              <CollideButton />
              {state.tier >= 2 && <AccelerateButton />}
            </div>

            <TabsPrimitive.Root defaultValue="buildings" className="flex flex-col">
              <TabsPrimitive.List className="flex border-b border-border/50 px-4">
                <TabsPrimitive.Trigger
                  value="buildings"
                  className="flex-1 py-3 text-sm font-mono uppercase tracking-widest
                             text-muted-foreground data-[state=active]:text-primary
                             data-[state=active]:border-b-2 data-[state=active]:border-primary
                             transition-colors"
                >
                  Buildings
                </TabsPrimitive.Trigger>
                <TabsPrimitive.Trigger
                  value="upgrades"
                  className="flex-1 py-3 text-sm font-mono uppercase tracking-widest
                             text-muted-foreground data-[state=active]:text-accent
                             data-[state=active]:border-b-2 data-[state=active]:border-accent
                             transition-colors"
                >
                  Upgrades
                </TabsPrimitive.Trigger>
                <TabsPrimitive.Trigger
                  value="prestige"
                  className="flex-1 py-3 text-sm font-mono uppercase tracking-widest
                             text-muted-foreground data-[state=active]:text-destructive
                             data-[state=active]:border-b-2 data-[state=active]:border-destructive
                             transition-colors relative"
                >
                  Prestige
                  {state.tier >= 4 && isSupermassive(state.blackHole) && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-accent animate-pulse" />
                  )}
                </TabsPrimitive.Trigger>
              </TabsPrimitive.List>

              {/* Tab contents — full natural height, no clipping */}
              <TabsPrimitive.Content value="buildings" className="outline-none">
                <BuildingPanel />
              </TabsPrimitive.Content>
              <TabsPrimitive.Content value="upgrades" className="outline-none">
                <UpgradePanel />
              </TabsPrimitive.Content>
              <TabsPrimitive.Content value="prestige" className="outline-none">
                <PrestigePanel />
              </TabsPrimitive.Content>
            </TabsPrimitive.Root>

            {/* Bottom breathing room */}
            <div className="h-12" />
          </div>
        </div>

        {/* ── Right column — chamber windows, newest unlock on top ─────────── */}
        <div
          className="flex flex-col gap-4 lg:sticky lg:top-6 self-start"
          style={{ width: COLUMN_WIDTH, flexShrink: 0 }}
        >
          <ChamberHost tier={state.tier} />
        </div>

      </div>
    </div>
  );
}
