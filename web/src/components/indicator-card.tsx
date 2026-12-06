// One Indicator's Chart card on the Data dashboard (spec #71, stories 15, 17,
// 19–23, 72 and 73; design-system/components/ChartCard). Each card loads its
// own data, so "Reload data" reloads this card only.
import { ArrowsOutSimple, Info } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useId, useState } from "react";
import { CHART_HEIGHT, IndicatorChart, type Labelling } from "@/components/indicator-chart";
import { Card } from "@/components/ui/card";
import { Cta } from "@/components/ui/cta";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { formatChange, formatCheckedOn, formatPeriod, formatValue, type Frequency } from "@/lib/format";
import { loadIndicatorFigures, type Region, type RegionFigures } from "@/lib/indicator-data";
import { cn } from "@/lib/utils";

// Every state of the card (loading, failed, loaded) has the same size, so the grid never jumps.
const CARD_SIZE = "h-[29.5rem] max-md:p-5";

const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: "Daily",
  every_two_weeks: "Every two weeks",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

// Region tags double as the chart's legend (Region tag): each shows a sample of its line,
// so EU's tag shows the black dashed line the chart draws, not a silver square.
function LineSample({ region }: { region: Region }) {
  const stroke = region === "FR" ? "var(--color-series-fr)" : "var(--color-series-us)";
  return (
    <svg aria-hidden="true" width="16" height="10" viewBox="0 0 16 10" className="shrink-0">
      <line
        x1="0"
        y1="5"
        x2="16"
        y2="5"
        stroke={stroke}
        strokeWidth={region === "EU" ? 1.5 : 2}
        strokeDasharray={region === "EU" ? "5 4" : undefined}
      />
    </svg>
  );
}

export function IndicatorCard({
  indicatorNumber,
  name,
  years,
  labelling = "A",
}: { indicatorNumber: number; name: string; years: number; labelling?: Labelling }) {
  const titleId = useId();
  // PROTOTYPE, variant B: the Region the Visitor points at; the other lines lighten.
  const [focusRegion, setFocusRegion] = useState<Region | null>(null);
  const figures = useQuery({
    queryKey: ["indicator", indicatorNumber, years],
    queryFn: () => loadIndicatorFigures(indicatorNumber, years),
    retry: 1,
  });
  // The card stays calm; the reason it failed goes to the browser's console, for diagnosis.
  useEffect(() => {
    if (figures.error) console.error(`Couldn't load ${name}:`, figures.error);
  }, [figures.error, name]);

  if (figures.isPending) return <CardSkeleton name={name} />;

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      // The skeleton fades into the card (data-visualisation.md, First load).
      className={cn(CARD_SIZE, "transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none")}
    >
      <header className="flex items-start justify-between gap-3">
        <h3 id={titleId} className="font-display text-heading-3">
          {name}
        </h3>
        <div className="flex shrink-0 items-center gap-1">
          {figures.data && (
            <span className="mr-2 text-label-2 text-muted-foreground">{FREQUENCY_LABEL[figures.data.frequency]}</span>
          )}
          {/* The "i" panel (#83) and the large view (#85) come later. */}
          <IconButton label={`About ${name}`} icon={<Info size={20} weight="bold" aria-hidden="true" />} />
          <IconButton label={`Expand ${name}`} icon={<ArrowsOutSimple size={20} weight="bold" aria-hidden="true" />} />
        </div>
      </header>

      {figures.isError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-md text-center">
          <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
          <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
            Reload data
          </Cta>
        </div>
      ) : (
        <>
          {labelling === "C" ? (
            // PROTOTYPE, variant C: names and latest values sit at the line ends; only a slim key stays here.
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-label-2 text-muted-foreground">
              {figures.data.regions.map((r) => (
                <li key={r.region} className="inline-flex items-center gap-1.5">
                  <LineSample region={r.region} />
                  {r.region}
                  {r.latest && <span>· {formatPeriod(r.latest.period, r.frequency)}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="grid grid-cols-3 gap-3">
              {figures.data.regions.map((r) => (
                <LatestValue
                  key={r.region}
                  regionFigures={r}
                  onFocusRegion={labelling === "B" ? setFocusRegion : undefined}
                />
              ))}
            </ul>
          )}
          <div className={labelling === "C" ? "mt-auto" : undefined}>
            <IndicatorChart name={name} figures={figures.data} labelling={labelling} focusRegion={focusRegion} />
          </div>
        </>
      )}
    </Card>
  );
}

function IconButton({ label, icon }: { label: string; icon: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled
      className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground disabled:cursor-not-allowed"
    >
      {icon}
    </button>
  );
}

/** A Region's latest value, its period and its change over a year; "Checked on…" on pointing or tapping. */
function LatestValue({
  regionFigures,
  onFocusRegion,
}: { regionFigures: RegionFigures; onFocusRegion?: (region: Region | null) => void }) {
  const [open, setOpen] = useState(false);
  const { region, latest, yearBefore, unit, decimals, frequency, checkedAt } = regionFigures;
  const body = (
    <>
      <span className="inline-flex h-7 w-fit items-center gap-1.5 rounded-full bg-chip px-3 text-[15px] font-medium text-foreground">
        <LineSample region={region} />
        {region}
      </span>
      {latest && (
        <>
          <span className="font-display text-metric-1">{formatValue(latest.value, unit, decimals)}</span>
          <span className="flex flex-col gap-0.5 text-label-2">
            <span className="text-muted-foreground">{formatPeriod(latest.period, frequency)}</span>
            {yearBefore !== null && <span>{formatChange(latest.value, yearBefore, unit, decimals)}</span>}
          </span>
        </>
      )}
    </>
  );
  const column = "flex flex-col items-start gap-2 text-left";
  if (!checkedAt) return <li className={column}>{body}</li>;
  return (
    <li>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          className={cn(column, "rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
          // Pointing opens it on a computer; tapping (the trigger's own click) on a phone.
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setOpen(true);
            onFocusRegion?.(region);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setOpen(false);
            onFocusRegion?.(null);
          }}
          onFocus={() => onFocusRegion?.(region)}
          onBlur={() => onFocusRegion?.(null)}
        >
          {body}
        </PopoverTrigger>
        <PopoverContent onOpenAutoFocus={(e) => e.preventDefault()}>Checked on {formatCheckedOn(checkedAt)}</PopoverContent>
      </Popover>
    </li>
  );
}

/** The card's exact shape while its data loads (Loading skeleton). */
function CardSkeleton({ name }: { name: string }) {
  return (
    <Card className={CARD_SIZE} aria-busy="true">
      <span className="sr-only">Loading {name}</span>
      <Skeleton className="h-[22px] w-3/5" />
      <div className="flex gap-3">
        <Skeleton className="h-7 w-13 rounded-full" />
        <Skeleton className="h-7 w-13 rounded-full" />
        <Skeleton className="h-7 w-13 rounded-full" />
      </div>
      <Skeleton className="w-full rounded-md" style={{ height: CHART_HEIGHT }} />
    </Card>
  );
}
