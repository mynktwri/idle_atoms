import * as TabsPrimitive from "@radix-ui/react-tabs";
import { StellarForgeWindow } from "./StellarForgeWindow";
import { PlanetaryAccretionPanel } from "./PlanetaryAccretionPanel";

export function CreationWindow() {
  return (
    <TabsPrimitive.Root defaultValue="forge" className="flex flex-col">
      <TabsPrimitive.List className="flex border-b border-border/50">
        <TabsPrimitive.Trigger
          value="forge"
          className="flex-1 py-2 text-xs font-mono uppercase tracking-widest
                     text-muted-foreground data-[state=active]:text-primary
                     data-[state=active]:border-b-2 data-[state=active]:border-primary
                     transition-colors"
        >
          Stellar Forge
        </TabsPrimitive.Trigger>
        <TabsPrimitive.Trigger
          value="planets"
          className="flex-1 py-2 text-xs font-mono uppercase tracking-widest
                     text-muted-foreground data-[state=active]:text-accent
                     data-[state=active]:border-b-2 data-[state=active]:border-accent
                     transition-colors"
        >
          Planets
        </TabsPrimitive.Trigger>
      </TabsPrimitive.List>
      <TabsPrimitive.Content value="forge" className="outline-none">
        <StellarForgeWindow />
      </TabsPrimitive.Content>
      <TabsPrimitive.Content value="planets" className="outline-none">
        <PlanetaryAccretionPanel />
      </TabsPrimitive.Content>
    </TabsPrimitive.Root>
  );
}
