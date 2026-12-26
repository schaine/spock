// One Watched relationship's card on the Signals dashboard (design-system/components/WatchedRelationshipPanel):
// its question and, for the Region chosen for the whole page, its chart (ADR 0009). Its id, its kind and its status,
// the same as in the Status grid, are behind its "i" (issue #153), so the card stays calm. A Divergence draws its chart (#156), a
// Pattern the bars that count its Indicators (#185); until its chart arrives, W8 (#158) reads "Chart coming soon".
// Its Large view (routes/signals.$relationship.tsx) is made of the same parts, so both always say the same thing (#184).
import { ArrowsOutSimple, CaretDown } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { DivergenceFiguresView } from "@/components/divergence-chart";
import { PatternFiguresView } from "@/components/pattern-chart";
import { ICON_BUTTON } from "@/components/icon-button";
import { InfoPanel } from "@/components/info-panel";
import { CHART_HEIGHT } from "@/components/indicator-chart";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { dataChoicesFor, signalsChoicesFrom } from "@/lib/dashboard-choices";
import { drawsDivergence } from "@/lib/divergence-figures";
import type { Period, Region } from "@/lib/indicator-data";
import { checkedDay, type PastFinding, pastDates, statusWords, type WatchedRelationshipStatus } from "@/lib/watched-relationship-statuses";
import { hasLargeView, relationshipSlug, type WatchedRelationship } from "@/lib/watched-relationships";

const KIND_LABEL = { divergence: "Divergence", pattern: "Pattern" } as const;

/** W9 uses worldwide figures only: the same chart whatever the Region (ADR 0009). */
const WORLDWIDE = new Set([9]);

const CHIP = "inline-flex h-7 w-fit items-center rounded-full bg-chip px-3 text-[15px] font-medium text-foreground";

export function WatchedRelationshipCard({
  relationship,
  region,
  period,
  status,
  past,
}: {
  relationship: WatchedRelationship;
  region: Region;
  period: Period;
  /** Its status in the chosen Region. */
  status: WatchedRelationshipStatus;
  /** Its Divergences or Patterns no longer Open in the chosen Region, newest first. */
  past: PastFinding[];
}) {
  const titleId = useId();
  return (
    <Card role="region" aria-labelledby={titleId} className="h-full max-md:p-5">
      <header className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <h3 id={titleId} className="font-display text-heading-2">
            {relationship.question}
          </h3>
          <div className="flex shrink-0 items-center gap-1">
            <WatchedRelationshipInfo relationship={relationship} status={status} past={past} />
            {hasLargeView(relationship) && <ExpandLink relationship={relationship} region={region} period={period} />}
          </div>
        </div>
        {/* As tall as W9's chip, so a card without one lines up with its neighbour. */}
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-3">
          <LinkedIndicators relationship={relationship} region={region} period={period} />
          <WorldwideChip relationship={relationship} />
        </div>
      </header>
      <WatchedRelationshipChart relationship={relationship} region={region} period={period} />
    </Card>
  );
}

/** Its "i" panel, on its card and on its Large view: its id and kind, its status in full, then its Past list. */
export function WatchedRelationshipInfo({
  relationship,
  status,
  past,
}: {
  relationship: WatchedRelationship;
  status: WatchedRelationshipStatus;
  past: PastFinding[];
}) {
  return (
    <InfoPanel title={relationship.question}>
      <div className="flex items-center gap-2">
        <span className={CHIP}>W{relationship.number}</span>
        <span className={CHIP}>{KIND_LABEL[relationship.kind]}</span>
      </div>
      <FullStatus status={status} />
      <PastList past={past} />
    </InfoPanel>
  );
}

/** Every Divergence or Pattern that is no longer Open, newest first, so the record stays public (issue #154). */
function PastList({ past }: { past: PastFinding[] }) {
  const headingId = useId();
  return (
    <div className="flex flex-col gap-4 border-t border-dashed border-border pt-4">
      <h5 id={headingId} className="text-label-1">
        Past
      </h5>
      {past.length === 0 && <p className="text-label-2 text-muted-foreground">Nothing has ended yet.</p>}
      <ul aria-labelledby={headingId} className="flex flex-col gap-5 empty:hidden">
        {past.map((finding) => (
          // A W8 pair can open in the same period as another; their sentences name different Regions.
          <li key={finding.sentence} className="flex flex-col gap-2">
            <p className="text-label-2 text-muted-foreground">{pastDates(finding)}</p>
            <p className="text-label-1 leading-[1.3]">{finding.sentence}</p>
            {finding.noLongerMetMark && <p className="text-label-2">{finding.noLongerMetMark}</p>}
            {finding.foundLabel && <p className="text-label-2 text-muted-foreground">{finding.foundLabel}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Its Large view, starting from the page's Region and period; the history remembers them, so the link back returns to them. */
function ExpandLink({ relationship, region, period }: { relationship: WatchedRelationship; region: Region; period: Period }) {
  const choices = signalsChoicesFrom({ region, period });
  return (
    <Link
      to="/signals/$relationship"
      params={{ relationship: relationshipSlug(relationship.number) }}
      search={choices}
      state={{ signals: choices }}
      aria-label={`Expand ${relationship.question}`}
      className={ICON_BUTTON}
    >
      <ArrowsOutSimple size={20} weight="bold" aria-hidden="true" />
    </Link>
  );
}

/** "Worldwide" on W9, since it explains why the Region choice does not change its chart. */
export function WorldwideChip({ relationship }: { relationship: WatchedRelationship }) {
  return WORLDWIDE.has(relationship.number) ? <span className={CHIP}>Worldwide</span> : null;
}

/**
 * The chart of a Watched relationship for one Region, or why there is none. On a card its place keeps one height,
 * with or without data, so the page never jumps; on its Large view (`large`) the same chart is drawn larger.
 */
export function WatchedRelationshipChart({
  relationship,
  region,
  period,
  large = false,
}: {
  relationship: WatchedRelationship;
  region: Region;
  period: Period;
  large?: boolean;
}) {
  const hasData = relationship.regionsWithData.includes(region);
  if (drawsDivergence(relationship.number)) {
    return (
      <DivergenceFiguresView
        relationship={relationship.number}
        question={relationship.question}
        region={region}
        chartRegion={WORLDWIDE.has(relationship.number) ? null : region}
        period={period}
        large={large}
      />
    );
  }
  if (relationship.kind === "pattern" && hasData) {
    return (
      <PatternFiguresView
        relationship={relationship.number}
        question={relationship.question}
        region={region}
        period={period}
        rowCount={relationship.indicators.length}
        large={large}
      />
    );
  }
  return (
    <div className="mt-auto flex items-center justify-center rounded-md text-center" style={{ height: CHART_HEIGHT }}>
      <p className="text-label-1 text-muted-foreground">{hasData ? "Chart coming soon" : `No data for ${region}`}</p>
    </div>
  );
}

/**
 * A Watched relationship's status in full, always exactly one: for an Open Divergence or Pattern, its opening date,
 * its factual sentence and, when it was found looking back, when; otherwise one quiet line.
 */
export function FullStatus({ status }: { status: WatchedRelationshipStatus }) {
  const { words, since } = statusWords(status);
  if (status.status !== "open") {
    return (
      <p className="text-label-2 text-muted-foreground">
        {status.status === "nothing_detected" ? `${words} · checked ${checkedDay(status.checkedAt)}` : words}
      </p>
    );
  }
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <p className="text-label-2">
        {words} <span className="text-muted-foreground">· {since}</span>
      </p>
      <p className="text-label-1 leading-[1.3]">{status.sentence}</p>
      {status.foundLabel && <p className="text-label-2 text-muted-foreground">{status.foundLabel}</p>}
    </div>
  );
}

/**
 * "Linked to [X] Indicators": a list of the Indicators the card compares, each opening the Data dashboard on
 * that Indicator's card with the same Region and period (issue #150).
 */
export function LinkedIndicators({ relationship, region, period }: { relationship: WatchedRelationship; region: Region; period: Period }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex w-fit items-center gap-1 text-label-1 text-tertiary-ink underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        Linked to {relationship.indicators.length} Indicators
        <CaretDown size={14} weight="bold" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {relationship.indicators.map((indicator) => (
          <DropdownMenuItem key={indicator.number} asChild>
            <Link to="/data" search={dataChoicesFor(region, period)} hash={indicator.slug}>
              {indicator.name}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
