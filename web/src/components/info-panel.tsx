// What a card opens on demand, by a click, a tap or the keyboard, never by hover (spec #71, story 43): a pop-over on
// a computer, a sheet from the bottom on a phone, so the card never changes height. The "i" button of the Indicator
// and Watched relationship cards opens one, and so does the Detection banner (issue #199).
import { Info } from "@phosphor-icons/react";
import { type ComponentProps, type ReactElement, type ReactNode, useId } from "react";
import { ICON_BUTTON } from "@/components/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsPhone } from "@/lib/use-is-phone";

/** The "i" button and its panel. `title` is what the panel is about: its heading, and the button's name ("About [title]"). */
export function InfoPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DetailsPanel
      title={title}
      trigger={
        <button type="button" aria-label={`About ${title}`} className={ICON_BUTTON}>
          <Info size={20} weight="bold" aria-hidden="true" />
        </button>
      }
    >
      {children}
    </DetailsPanel>
  );
}

/** The panel `trigger`, a button, opens; `title` is its heading. */
export function DetailsPanel({
  title,
  trigger,
  align,
  children,
}: {
  title: string;
  trigger: ReactElement;
  /** The side of the button a pop-over lines up with: its end unless said otherwise. */
  align?: ComponentProps<typeof PopoverContent>["align"];
  children: ReactNode;
}) {
  const isPhone = useIsPhone();
  const titleId = useId();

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
      <PopoverContent align={align} aria-labelledby={titleId} className="flex flex-col gap-4">
        <h4 id={titleId} className="font-display text-heading-3">
          {title}
        </h4>
        {children}
      </PopoverContent>
    </Popover>
  );
}
