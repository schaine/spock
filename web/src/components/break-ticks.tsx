// Major Breaks on a chart (spec #71, stories 32, 33 and 35; issue #82): a discreet
// tick on the time axis in its Region's line style. Pointing at it (computer) or
// tapping it (phone) shows its date and one-line explanation under "Method change",
// a word Visitors know, rather than "Break". The ticks are buttons laid over the
// chart, so they can be tapped and reached by keyboard, apart from the chart's own
// date-by-date tooltip.
import { useId, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatPeriod } from "@/lib/format";
import type { Region, RegionFigures } from "@/lib/indicator-data";
import { cn } from "@/lib/utils";

/** Where the chart drew its time axis, in pixels from the chart's top left corner. */
export interface TimeAxis {
  /** The x of each date, as the chart's own scale places it. */
  x: (date: Date) => number;
  /** The y of the axis line, at the bottom of the plot. */
  bottom: number;
}

/** The tick's height above the axis line: short, so it never reaches into the lines. */
const TICK_LENGTH = 10;
/** The hit area around the tick: 40 × 40 px, as every control (README, Polish). */
const TAP_TARGET = 40;
/** How far the hit area reaches above the tick; the rest lies over the axis's year labels, away from the lines. */
const ABOVE_TICK = 6;
/** Ticks closer than this are moved apart, so two Regions' Breaks on one date stay apart. */
const MIN_GAP = 6;

interface Tick {
  key: string;
  region: Region;
  date: string;
  explanation: string;
  x: number;
  /** The hit area's left and right edges: 40 px wide, or up to halfway to a closer neighbour, so two never overlap. */
  left: number;
  right: number;
}

/** Each Region's major Breaks as ticks, left to right, pushed apart where they would overlap. */
function ticksOf(regions: RegionFigures[], axis: TimeAxis): Tick[] {
  const ticks = regions
    .flatMap((r) =>
      r.breaks.map((b) => ({
        key: `${r.region}-${b.period.toISOString()}`,
        region: r.region,
        date: formatPeriod(b.period, r.frequency),
        explanation: b.explanation,
        x: axis.x(b.period),
      })),
    )
    .sort((a, b) => a.x - b.x);
  for (let i = 1; i < ticks.length; i++) {
    if (ticks[i].x - ticks[i - 1].x < MIN_GAP) ticks[i] = { ...ticks[i], x: ticks[i - 1].x + MIN_GAP };
  }
  return ticks.map((tick, i) => {
    const previous = ticks[i - 1];
    const next = ticks[i + 1];
    return {
      ...tick,
      left: Math.max(tick.x - TAP_TARGET / 2, previous ? (previous.x + tick.x) / 2 : Number.NEGATIVE_INFINITY),
      right: Math.min(tick.x + TAP_TARGET / 2, next ? (tick.x + next.x) / 2 : Number.POSITIVE_INFINITY),
    };
  });
}

export function BreakTicks({
  regions,
  axis,
  focusRegion,
}: {
  regions: RegionFigures[];
  axis: TimeAxis;
  /** The line the mouse is on: the other Regions' ticks fade with their lines. */
  focusRegion: Region | null;
}) {
  return ticksOf(regions, axis).map((tick) => (
    <BreakTick key={tick.key} tick={tick} bottom={axis.bottom} faded={focusRegion !== null && focusRegion !== tick.region} />
  ));
}

function BreakTick({ tick, bottom, faded }: { tick: Tick; bottom: number; faded: boolean }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  // Pointing opens and leaving closes; a click under the mouse must not close what pointing opened.
  const mouseOn = useRef(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next && mouseOn.current) return;
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Method change in ${tick.region}, ${tick.date}`}
          className={cn(
            "absolute focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            "transition-opacity duration-150 ease-in-out motion-reduce:transition-none",
            faded && "opacity-20 duration-250 ease-out",
          )}
          style={{
            left: tick.left,
            top: bottom - TICK_LENGTH - ABOVE_TICK,
            width: tick.right - tick.left,
            height: TAP_TARGET,
          }}
          onPointerEnter={(e) => {
            if (e.pointerType !== "mouse") return;
            mouseOn.current = true;
            setOpen(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "mouse") return;
            mouseOn.current = false;
            setOpen(false);
          }}
        >
          <TickMark region={tick.region} x={tick.x - tick.left} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        aria-labelledby={titleId}
        className="flex w-72 flex-col gap-2 p-4"
        // Pointing must not move the keyboard's place on the page.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <h4 id={titleId} className="text-label-1 font-semibold">
          Method change
        </h4>
        <p className="text-label-2 text-muted-foreground">
          {tick.region} · {tick.date}
        </p>
        <p className="text-p-md">{tick.explanation}</p>
      </PopoverContent>
    </Popover>
  );
}

/** The tick in its Region's line style: US solid black, FR solid grey, EU dashed black (data-visualisation.md). */
function TickMark({ region, x }: { region: Region; x: number }) {
  // EU's line is black, as the chart draws it: its silver token is too faint for a line.
  const stroke = { US: "var(--color-series-us)", FR: "var(--color-series-fr)", EU: "var(--color-black)" }[region];
  const top = ABOVE_TICK;
  return (
    <svg aria-hidden="true" width="4" height={TAP_TARGET} viewBox={`0 0 4 ${TAP_TARGET}`} className="absolute top-0" style={{ left: x - 2 }}>
      <line
        x1="2"
        y1={top}
        x2="2"
        y2={top + TICK_LENGTH}
        stroke={stroke}
        strokeWidth={region === "EU" ? 1.5 : 2}
        // The line's 5/4 dash would leave one dash on so short a tick; 4/2 still reads as dashed.
        strokeDasharray={region === "EU" ? "4 2" : undefined}
      />
    </svg>
  );
}
