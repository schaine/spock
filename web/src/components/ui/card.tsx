// shadcn/ui Card (new-york-v4), restyled to Spock's design system: paper,
// 24 px radius, the card shadow (no border: the shadow carries the outline),
// 28 px padding, space between parts instead of dividers.
// Only Card and CardContent so far; add the other parts from shadcn when needed.
import type * as React from "react";
import { cn } from "@/lib/utils";

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn("flex flex-col gap-5 rounded-lg bg-card p-7 text-card-foreground shadow-card", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn(className)} {...props} />;
}

export { Card, CardContent };
