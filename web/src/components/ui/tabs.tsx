// shadcn/ui Tabs (new-york-v4), restyled as Spock's Segmented control
// (design-system/components/SegmentedControl). The list scrolls sideways when
// its options do not fit, as the Core family tabs do on a phone.
import { Tabs as TabsPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-2", className)} {...props} />;
}

// The pill (the track) and the row that scrolls are two boxes: a box that scrolls clips what
// sticks out of it, so the row reaches 5 px above and below the track (7 px on a phone) to
// hold its options' 40 px hit areas (44 px on a phone; README, Polish).
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <div data-slot="tabs-track" className="inline-flex w-fit max-w-full rounded-full bg-muted p-[3px]">
      <TabsPrimitive.List
        data-slot="tabs-list"
        className={cn(
          "-my-[5px] flex min-w-0 gap-0.5 overflow-x-auto py-[5px] [scrollbar-width:none] max-md:-my-[7px] max-md:py-[7px]",
          className,
        )}
        {...props}
      />
    </div>
  );
}

// The focus ring sits inside the option: a list that scrolls would clip one drawn outside it.
function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "hit-area relative inline-flex h-[30px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-[15px] font-medium text-foreground transition-[background-color,box-shadow] duration-150 data-[state=active]:bg-white data-[state=active]:shadow-tab data-[state=inactive]:hover:bg-white/50 active:bg-white focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn("flex-1 outline-none", className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
