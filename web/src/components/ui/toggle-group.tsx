// shadcn/ui ToggleGroup (new-york-v4), restyled as Spock's Segmented control
// (design-system/components/SegmentedControl): the base for a choice that
// filters what is shown, such as the Region and the period.
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

function ToggleGroup({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn("inline-flex w-fit gap-0.5 rounded-full bg-muted p-[3px]", className)}
      {...props}
    />
  );
}

function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "hit-area relative inline-flex h-[30px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-[15px] font-medium text-foreground transition-[background-color,box-shadow] duration-150 data-[state=on]:bg-white data-[state=on]:shadow-tab data-[state=off]:hover:bg-white/50 active:bg-white focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
