// Major Breaks on a chart (spec #71, stories 32, 33 and 35; issue #82): a discreet
// tick on the time axis in its Region's line style. Pointing at it (computer) or
// tapping it (phone) shows its date and one-line explanation under "Method change",
// a word Visitors know, rather than "Break". The ticks are buttons laid over the
// chart, so they can be tapped and reached by keyboard, apart from the chart's own
// date-by-date tooltip.
import { useId, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatPeriod } from "@/lib/format";
import type { LineFigures, LineStyle } from "@/lib/indicator-data";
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
/** The tap target around the tick (24 px, the smallest WCAG 2.2 allows). */
const TAP_TARGET = 24;
/** Ticks closer than this are moved apart, so two Regions' Breaks on one date stay apart. */
const MIN_GAP = 6;

interface Tick {
  key: string;
  line: string;
  style: LineStyle;
  date: string;
  explanation: string;
  x: number;
}

/** Each line's major Breaks as ticks, left to right, pushed apart where they would overlap. */
function ticksOf(lines: LineFigures[], axis: TimeAxis): Tick[] {
  const ticks = lines
    .flatMap((line) =>
      line.breaks.map((b) => ({
        key: `${line.name}-${b.period.toISOString()}`,
        line: line.name,
        style: line.style,
        date: formatPeriod(b.period, line.frequency),
        explanation: b.explanation,
        x: axis.x(b.period),
      })),
    )
    .sort((a, b) => a.x - b.x);
  for (let i = 1; i < ticks.length; i++) {
    if (ticks[i].x - ticks[i - 1].x < MIN_GAP) ticks[i] = { ...ticks[i], x: ticks[i - 1].x + MIN_GAP };
  }
  return ticks;
}

export function BreakTicks({
  lines,
  axis,
  focusLine,
}: {
  lines: LineFigures[];
  axis: TimeAxis;
  /** The line the mouse is on: the other lines' ticks fade with their lines. */
  focusLine: string | null;
}) {
  return ticksOf(lines, axis).map((tick) => (
    <BreakTick key={tick.key} tick={tick} bottom={axis.bottom} faded={focusLine !== null && focusLine !== tick.line} />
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
          aria-label={`Method change in ${tick.line}, ${tick.date}`}
          className={cn(
            "absolute flex items-start justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            "transition-opacity duration-150 ease-in-out motion-reduce:transition-none",
            faded && "opacity-20 duration-250 ease-out",
          )}
          style={{
            left: tick.x - TAP_TARGET / 2,
            top: bottom - TICK_LENGTH - (TAP_TARGET - TICK_LENGTH) / 2,
            width: TAP_TARGET,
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
          <TickMark style={tick.style} />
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
          {tick.line} · {tick.date}
        </p>
        <p className="text-p-md">{tick.explanation}</p>
      </PopoverContent>
    </Popover>
  );
}

/** The tick in its line's style: US solid black, FR solid grey, EU dashed black (data-visualisation.md). */
function TickMark({ style }: { style: LineStyle }) {
  const stroke = style === "grey" || style === "thin-grey" ? "var(--color-series-fr)" : "var(--color-series-us)";
  const top = (TAP_TARGET - TICK_LENGTH) / 2;
  return (
    <svg aria-hidden="true" width="4" height={TAP_TARGET} viewBox={`0 0 4 ${TAP_TARGET}`}>
      <line
        x1="2"
        y1={top}
        x2="2"
        y2={top + TICK_LENGTH}
        stroke={stroke}
        strokeWidth={style === "dashed-black" || style === "thin-grey" ? 1.5 : 2}
        // The line's 5/4 dash would leave one dash on so short a tick; 4/2 still reads as dashed.
        strokeDasharray={style === "dashed-black" ? "4 2" : undefined}
      />
    </svg>
  );
}
