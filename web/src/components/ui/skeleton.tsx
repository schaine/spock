// shadcn/ui Skeleton (new-york-v4), restyled to Spock's design system: muted
// fill, a subtle pulse that stops when the device asks for reduced motion.
import type * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("animate-pulse rounded-sm bg-muted motion-reduce:animate-none", className)} {...props} />;
}

export { Skeleton };
