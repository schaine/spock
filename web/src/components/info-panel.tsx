// The "i" button of a card and the panel it opens, by a click, a tap or the keyboard, never by hover (spec #71,
// story 43): a pop-over on a computer, a sheet from the bottom on a phone. Shared by the Indicator and the
// Watched relationship cards; the card never changes height.
import { Info } from "@phosphor-icons/react";
import { type ReactNode, useId } from "react";
import { ICON_BUTTON } from "@/components/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsPhone } from "@/lib/use-is-phone";

/** `title` is what the panel is about: its heading, and the button's name ("About [title]"). */
export function InfoPanel({ title, children }: { title: string; children: ReactNode }) {
  const isPhone = useIsPhone();
  const titleId = useId();
  const trigger = (
    <button type="button" aria-label={`About ${title}`} className={ICON_BUTTON}>
      <Info size={20} weight="bold" aria-hidden="true" />
    </button>
  );

  if (isPhone) {
    return (
      <Sheet>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription asChild>
            <div className="flex flex-col gap-4">{children}</div>
          </SheetDescription>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Popover>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent aria-labelledby={titleId} className="flex flex-col gap-4">
        <h4 id={titleId} className="font-display text-heading-3">
          {title}
        </h4>
        {children}
      </PopoverContent>
    </Popover>
  );
}
