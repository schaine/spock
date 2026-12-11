// The "i" panel of an Indicator card (spec #71, stories 40 to 43 and 65; issue
// #83): what the Indicator measures, why it matters for AI, Leading or Lagging,
// what rebasing means when the chart is Rebased, which Regions are not updated
// (issue #81), and a link to its section of the Sources page. A pop-over on a computer, a sheet from the bottom on a phone.
import { Info } from "@phosphor-icons/react";
import { useId, useSyncExternalStore } from "react";
import { PageLink } from "@/components/text-link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatDay } from "@/lib/format";
import type { Region } from "@/lib/indicator-data";
import { INDICATOR_NOTES, sourcesAnchor, TIMING_MEANING, type Timing } from "@/lib/indicator-notes";

// Under Tailwind's `md` breakpoint, as the rest of the card's phone layout.
const PHONE = "(max-width: 767.98px)";

function useIsPhone(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(PHONE).matches,
    // The server cannot know the screen: the panel is closed until a tap, by which time the browser knows.
    () => false,
  );
}

const TRIGGER =
  "hit-area relative inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground active:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** A Region shown on the card whose Series is failing for more than a week or late, and when its last new value came. */
export interface NotUpdated {
  region: Region;
  since: Date;
}

interface PanelProps {
  number: number;
  name: string;
  timing: Timing;
  /** The date the chart sets every Region to 100 ("Jan 2017"), or null when it is not Rebased. */
  rebasedOn: string | null;
  notUpdated: NotUpdated[];
}

export function IndicatorInfo(props: PanelProps) {
  const { name } = props;
  const isPhone = useIsPhone();
  const titleId = useId();
  const trigger = (
    <button type="button" aria-label={`About ${name}`} className={TRIGGER}>
      <Info size={20} weight="bold" aria-hidden="true" />
    </button>
  );

  if (isPhone) {
    return (
      <Sheet>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom">
          <SheetTitle>{name}</SheetTitle>
          <SheetDescription asChild>
            <div>
              <PanelBody {...props} />
            </div>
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
          {name}
        </h4>
        <PanelBody {...props} />
      </PopoverContent>
    </Popover>
  );
}

function PanelBody({ number, name, timing, rebasedOn, notUpdated }: PanelProps) {
  const note = INDICATOR_NOTES[number];
  const { label, meaning } = TIMING_MEANING[timing];
  return (
    <div className="flex flex-col gap-4 text-p-md">
      {note && (
        <>
          <p>{note.measures}</p>
          <p>{note.whyItMatters}</p>
        </>
      )}
      <p>
        <span className="font-medium">{label}.</span> <span className="text-muted-foreground">{meaning}</span>
      </p>
      {/* Only a Rebased chart needs it, so the card itself stays uncluttered (spec #71, story 41). */}
      {rebasedOn && (
        <p>
          <span className="font-medium">Rebased.</span>{" "}
          <span className="text-muted-foreground">
            The Regions' values cannot be compared as they are (different units or very different sizes), so each line is set to 100 in {rebasedOn}, the first date they
            all share. The chart shows how far each Region moved since: 110 means 10% higher than in {rebasedOn}. The
            latest values above the chart stay in their real unit.
          </span>
        </p>
      )}
      {/* Here rather than on the card, so the card stays calm (Owner, 2026-12-10); Regions sharing a date share a line. */}
      {notUpdatedLines(notUpdated).map(({ day, regions }) => (
        <p key={day}>
          <span className="font-medium">Not updated since {day}.</span>{" "}
          <span className="text-muted-foreground">
            Spock has had no new value for {regions} since that day.
          </span>
        </p>
      ))}
      <p className="text-label-2">
        <PageLink standalone to="/sources" hash={sourcesAnchor(name)}>
          Sources for {name}
        </PageLink>
      </p>
    </div>
  );
}

/** One line per day, naming its Regions in the card's order: "FR and EU". */
function notUpdatedLines(notUpdated: NotUpdated[]): { day: string; regions: string }[] {
  const byDay = new Map<string, Region[]>();
  for (const { region, since } of notUpdated) {
    const day = formatDay(since);
    byDay.set(day, [...(byDay.get(day) ?? []), region]);
  }
  return [...byDay].map(([day, regions]) => ({
    day,
    regions: regions.length > 1 ? `${regions.slice(0, -1).join(", ")} and ${regions.at(-1)}` : regions[0],
  }));
}
