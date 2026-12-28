// shadcn/ui Tabs (new-york-v4), restyled as Spock's Segmented control
// (design-system/components/SegmentedControl). The list scrolls sideways when
// its options do not fit, as the Core family tabs do on a phone.
import { Tabs as TabsPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-2", className)} {...props} />;
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    // The track is drawn behind a taller list: one that scrolls would cut its options' hit areas at the track's edge.
    <div className="relative -my-1 flex w-fit max-w-full before:absolute before:inset-x-0 before:inset-y-1 before:rounded-full before:bg-muted">
      <TabsPrimitive.List
        data-slot="tabs-list"
        className={cn(
          "relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full px-[3px] py-[7px] [scrollbar-width:none]",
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
        "relative hit-area inline-flex h-[30px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-[15px] font-medium text-foreground transition-[background-color,box-shadow] duration-150 hover:bg-chip active:bg-hairline data-[state=active]:bg-white data-[state=active]:shadow-tab focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 motion-reduce:transition-none",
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
