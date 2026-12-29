// shadcn/ui Toggle (new-york-v4), restyled as a filter chip
// (design-system/components/RegionTag): `chip` when on, an outlined muted chip
// when off. The 28 px chip sits in a 44 px hit area (pad the button, not the chip).
import { Toggle as TogglePrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Toggle({ className, children, ...props }: React.ComponentProps<typeof TogglePrimitive.Root>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn("group inline-flex h-11 items-center rounded-full focus-visible:outline-none disabled:cursor-not-allowed", className)}
      {...props}
    >
      <span
        className={cn(
          "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[15px] font-medium transition-[background-color,color,box-shadow,opacity] duration-100 motion-reduce:transition-none",
          "group-data-[state=on]:bg-chip group-data-[state=on]:text-foreground",
          "group-data-[state=off]:text-muted-foreground group-data-[state=off]:shadow-[inset_0_0_0_1px_var(--color-hairline)]",
          "group-enabled:group-hover:group-data-[state=on]:bg-hairline group-enabled:group-hover:group-data-[state=off]:text-foreground",
          "group-enabled:group-active:opacity-70 group-disabled:group-data-[state=on]:text-muted-foreground",
          "group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring",
        )}
      >
        {children}
      </span>
    </TogglePrimitive.Root>
  );
}

export { Toggle };
