/** A 32 px round button for an icon in a card's header (design-system/components/ChartCard): the "i" and Expand buttons. */
export const ICON_BUTTON =
  "relative hit-area inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground active:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/**
 * Two of them side by side: their hit areas (design-system/README.md, Polish) never overlap. On a phone, where the title
 * needs the room, they sit closer and each hit area leans 4 px away from the other button.
 */
export const ICON_BUTTONS = "flex shrink-0 items-center gap-2 max-md:gap-1 max-md:[&>:first-child]:after:-ml-1 max-md:[&>:last-child]:after:ml-1";
