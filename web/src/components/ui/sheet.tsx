// shadcn/ui Sheet (new-york-v4), built on Radix Dialog and restyled to the
// design system. The "i" panel uses its bottom side on a phone (spec #71,
// story 43).
import { X } from "@phosphor-icons/react";
import { Dialog as SheetPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Sheet(props: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger(props: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

const SIDES = {
  top: "inset-x-0 top-0 max-h-[85vh] rounded-b-lg starting:-translate-y-full",
  right: "inset-y-0 right-0 w-3/4 sm:max-w-sm rounded-l-lg starting:translate-x-full",
  bottom: "inset-x-0 bottom-0 max-h-[85vh] rounded-t-lg pb-8 starting:translate-y-full",
  left: "inset-y-0 left-0 w-3/4 sm:max-w-sm rounded-r-lg starting:-translate-x-full",
} as const;

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & { side?: keyof typeof SIDES; showCloseButton?: boolean }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay
        data-slot="sheet-overlay"
        className="fixed inset-0 z-50 bg-foreground/20 transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none"
      />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "fixed z-50 flex flex-col gap-4 overflow-y-auto bg-card p-6 text-foreground shadow-overlay outline-hidden",
          "transition-transform duration-200 ease-out motion-reduce:transition-none",
          SIDES[side],
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
        <SheetPrimitive.Close className="hit-area absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground active:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <X size={20} weight="bold" aria-hidden="true" />
          <span className="sr-only">Close</span>
        </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return <SheetPrimitive.Title data-slot="sheet-title" className={cn("pr-10 font-display text-heading-3", className)} {...props} />;
}

function SheetDescription({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return <SheetPrimitive.Description data-slot="sheet-description" className={cn(className)} {...props} />;
}

export { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger };
