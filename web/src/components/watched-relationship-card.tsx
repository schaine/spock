// One Watched relationship's card on the Signals dashboard (design-system/components/WatchedRelationshipPanel):
// its question, its status and, for the Region chosen for the whole page, its chart (ADR 0009).
// Its status is the same as in the Status grid, in words (issue #152). A Divergence draws its chart (#156), a
// Pattern its count of Indicators pointing the worrying way (#157); until its chart arrives, W8 (#158) reads "Chart coming soon".
import { CaretDown } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { DivergenceFiguresView } from "@/components/divergence-chart";
import { PatternFiguresView } from "@/components/pattern-chart";
import { CHART_HEIGHT } from "@/components/indicator-chart";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { drawsDivergence } from "@/lib/divergence-figures";
import type { Period, Region } from "@/lib/indicator-data";
import { checkedDay, statusWords, type WatchedRelationshipStatus } from "@/lib/watched-relationship-statuses";
import type { WatchedRelationship } from "@/lib/watched-relationships";

const KIND_LABEL = { divergence: "Divergence", pattern: "Pattern" } as const;

/** W9 uses worldwide figures only: the same chart whatever the Region (ADR 0009). */
const WORLDWIDE = new Set([9]);

const CHIP = "inline-flex h-7 w-fit items-center rounded-full bg-chip px-3 text-[15px] font-medium text-foreground";

export function WatchedRelationshipCard({
  relationship,
  region,
  period,
  status,
}: {
  relationship: WatchedRelationship;
  region: Region;
  period: Period;
  /** Its status in the chosen Region. */
  status: WatchedRelationshipStatus;
}) {
  const titleId = useId();
  const hasData = relationship.regionsWithData.includes(region);
  return (
    <Card role="region" aria-labelledby={titleId} className="h-full max-md:p-5">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className={CHIP}>W{relationship.number}</span>
          <span className={CHIP}>{KIND_LABEL[relationship.kind]}</span>
          {WORLDWIDE.has(relationship.number) && <span className={CHIP}>Worldwide</span>}
        </div>
        <h3 id={titleId} className="font-display text-heading-2">
          {relationship.question}
        </h3>
        <LinkedIndicators relationship={relationship} region={region} period={period} />
      </header>
      {/* The status slot: always exactly one status, so a card is never silent. */}
      <StatusSlot status={status} />
      {/* The chart's place keeps one height, with or without data, so the page never jumps. */}
      {drawsDivergence(relationship.number) ? (
        <DivergenceFiguresView
          relationship={relationship.number}
          question={relationship.question}
          region={region}
          chartRegion={WORLDWIDE.has(relationship.number) ? null : region}
          period={period}
        />
      ) : relationship.kind === "pattern" && hasData ? (
        <PatternFiguresView
          relationship={relationship.number}
          question={relationship.question}
          region={region}
          period={period}
          rowCount={relationship.indicators.length}
        />
      ) : (
        <div className="mt-auto flex items-center justify-center rounded-md text-center" style={{ height: CHART_HEIGHT }}>
          <p className="text-label-1 text-muted-foreground">{hasData ? "Chart coming soon" : `No data for ${region}`}</p>
        </div>
      )}
    </Card>
  );
}

/**
 * The card's status in words, as in the Status grid. An Open Divergence or Pattern stands out from the calm
 * statuses until the Detection banner replaces it (#153); a calm card says when it was checked.
 */
function StatusSlot({ status }: { status: WatchedRelationshipStatus }) {
  const { words, since } = statusWords(status);
  if (status.status === "open") {
    return (
      <p className="text-label-2">
        <span className="font-medium">{words}</span> <span className="text-muted-foreground">· {since}</span>
      </p>
    );
  }
  return (
    <p className="text-label-2 text-muted-foreground">
      {status.status === "nothing_detected" ? `${words} · checked ${checkedDay(status.checkedAt)}` : words}
    </p>
  );
}

/**
 * "Linked to [X] Indicators": a list of the Indicators the card compares, each opening the Data dashboard on
 * that Indicator's card with the same Region and period (issue #150). The Region is always named, since the
 * Data dashboard opens on All regions otherwise; 10Y, the default of both, is left out.
 */
function LinkedIndicators({ relationship, region, period }: { relationship: WatchedRelationship; region: Region; period: Period }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex w-fit items-center gap-1 text-label-1 text-tertiary-ink underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        Linked to {relationship.indicators.length} Indicators
        <CaretDown size={14} weight="bold" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {relationship.indicators.map((indicator) => (
          <DropdownMenuItem key={indicator.number} asChild>
            <Link to="/data" search={{ region, ...(period !== "10Y" && { period }) }} hash={indicator.slug}>
              {indicator.name}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
