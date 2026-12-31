// The "i" panel of an Indicator card (spec #71, stories 40 to 43 and 65; issue
// #83): what the Indicator measures, why it matters for AI, Leading or Lagging,
// what the chart's Measure means when it is not Level (issue #134), which Regions are not updated
// (issue #81), and a link to its section of the Sources page.
import { InfoPanel } from "@/components/info-panel";
import { PageLink } from "@/components/text-link";
import { formatDay } from "@/lib/format";
import { INDICATOR_NOTES, sourcesAnchor, TIMING_MEANING, type Timing } from "@/lib/indicator-notes";

/** A Region or a company shown on the card whose Series is failing for more than a week or late, and when its last new value came. */
export interface NotUpdated {
  name: string;
  since: Date;
}

/** A chart that does not show the values as they are: Rebased, or a 12-month change. */
export type ChartExplained =
  | {
      measure: "Index 100";
      /** The date every line is set to 100 ("Jan 2017"). */
      date: string;
      /** Whether one line is drawn, so nothing is compared. */
      oneLine: boolean;
      /** Whether it is Rebased because the Regions are not on the Same scale, rather than by the Visitor's choice. */
      notOnSameScale: boolean;
    }
  | { measure: "12-month change"; inPoints: boolean };

interface PanelProps {
  number: number;
  name: string;
  timing: Timing;
  /** What the chart shows instead of the values as they are, or null when it shows them. */
  chart: ChartExplained | null;
  notUpdated: NotUpdated[];
}

export function IndicatorInfo(props: PanelProps) {
  return (
    <InfoPanel title={props.name}>
      <PanelBody {...props} />
    </InfoPanel>
  );
}

function PanelBody({ number, name, timing, chart, notUpdated }: PanelProps) {
  const note = INDICATOR_NOTES[number];
  const { label, meaning } = TIMING_MEANING[timing];
  return (
    <div className="flex flex-col gap-4 text-body">
      {note && (
        <>
          <p>{note.measures}</p>
          <p>{note.whyItMatters}</p>
        </>
      )}
      <p>
        <span className="font-medium">{label}.</span> <span className="text-muted-foreground">{meaning}</span>
      </p>
      {/* Only a chart in another Measure than Level needs it, so the card itself stays uncluttered (spec #71, story 41). */}
      {chart && <MeasureExplained chart={chart} />}
      {/* Here rather than on the card, so the card stays calm (Owner, 2026-12-10); Regions sharing a date share a line. */}
      {notUpdatedLines(notUpdated).map(({ day, names }) => (
        <p key={day}>
          <span className="font-medium">Not updated since {day}.</span>{" "}
          <span className="text-muted-foreground">
            Spock has had no new value for {names} since that day.
          </span>
        </p>
      ))}
      <p className="text-label-1">
        <PageLink alone to="/sources" hash={sourcesAnchor(name)}>
          Sources for {name}
        </PageLink>
      </p>
    </div>
  );
}

function MeasureExplained({ chart }: { chart: ChartExplained }) {
  if (chart.measure === "12-month change") {
    return (
      <p>
        <span className="font-medium">12-month change.</span>{" "}
        <span className="text-muted-foreground">
          Each point is the change from the same period a year before,{" "}
          {chart.inPoints ? "in points: from 4% to 5% is 1 point" : "in per cent"}. Above zero, the figure is higher than
          a year before; below zero, it is lower. The latest values above the chart stay in their real unit.
        </span>
      </p>
    );
  }
  const { date, oneLine, notOnSameScale } = chart;
  const setTo100 = oneLine
    ? `The line is set to 100 in ${date}, the first date shown.`
    : `${notOnSameScale ? "The Regions' values cannot be compared as they are (different units or very different sizes), so each" : "Each"} line is set to 100 in ${date}, the first date they all share.`;
  return (
    <p>
      <span className="font-medium">Rebased.</span>{" "}
      <span className="text-muted-foreground">
        {setTo100} The chart shows how far {oneLine ? "it" : "each Region"} moved since: 110 means 10% higher than in {date}. The
        latest values above the chart stay in their real unit.
      </span>
    </p>
  );
}

/** One line per day, naming its Regions or companies in the card's order: "FR and EU". */
function notUpdatedLines(notUpdated: NotUpdated[]): { day: string; names: string }[] {
  const byDay = new Map<string, string[]>();
  for (const { name, since } of notUpdated) {
    const day = formatDay(since);
    byDay.set(day, [...(byDay.get(day) ?? []), name]);
  }
  return [...byDay].map(([day, names]) => ({
    day,
    names: names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0],
  }));
}
