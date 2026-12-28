// The Region and period choices (spec #71, stories 8 and 9): side by side, as
// Segmented controls, on the Data dashboard for every card, on a large view
// for its Indicator only (story 45), and on the Insights dashboard for every
// chart, without All regions (ADR 0009).
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { isPeriod, isRegion, PERIODS, type Period, type Region, REGION_CHOICES, type RegionChoice } from "@/lib/indicator-data";

export function RegionAndPeriod({
  region,
  period,
  onChange,
  regionChoices = REGION_CHOICES,
  defaultRegion = "All regions",
}: {
  region: RegionChoice;
  period: Period;
  /** Called with the new choice, defaults left out (the default Region and 10Y are `undefined`). */
  onChange: (change: { region?: Region; period?: Period }) => void;
  /** The Region options, in order: All regions and the three Regions unless a page says otherwise. */
  regionChoices?: readonly RegionChoice[];
  /** The Region a page opens on, left out of its address. */
  defaultRegion?: RegionChoice;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      <ToggleGroup
        type="single"
        aria-label="Region"
        value={region}
        // Choosing the selected option again keeps it: a choice is never empty.
        onValueChange={(value: string) =>
          value && onChange({ region: isRegion(value) && value !== defaultRegion ? value : undefined })
        }
      >
        {regionChoices.map((choice) => (
          <ToggleGroupItem key={choice} value={choice}>
            {choice}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <PeriodChoice period={period} onChange={onChange} />
    </div>
  );
}

/** The Period choice alone, for the large view of a company Indicator, which has no Region to choose (issue #86). */
export function PeriodChoice({ period, onChange }: { period: Period; onChange: (change: { period?: Period }) => void }) {
  return (
    <ToggleGroup
      type="single"
      aria-label="Period"
      value={period}
      onValueChange={(value: string) => isPeriod(value) && onChange({ period: value === "10Y" ? undefined : value })}
    >
      {PERIODS.map((choice) => (
        <ToggleGroupItem key={choice} value={choice}>
          {choice}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
