// One Watched relationship's card on the Insights dashboard (design-system/components/WatchedRelationshipPanel):
// its question and, for the Region chosen for the whole page, its chart (ADR 0009). Its id, its kind, its status,
// the same as in the Status grid, and its Past list are behind its "i" (issues #153 and #154), so the card stays calm.
// A Divergence draws its lines (#156), across the three Regions for W8 (#158); a Pattern the bars that count its Indicators (#185).
// Its Large view (routes/insights.$relationship.tsx) is made of the same parts, so both always say the same thing (#184).
import { ArrowsOutSimple, CaretDown } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { DivergenceFiguresView } from "@/components/divergence-chart";
import { PatternFiguresView } from "@/components/pattern-chart";
import { ICON_BUTTON, ICON_BUTTONS_GAP } from "@/components/icon-button";
import { InfoPanel } from "@/components/info-panel";
import { CHART_HEIGHT } from "@/components/indicator-chart";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { dataChoicesFor, insightsChoicesFrom } from "@/lib/dashboard-choices";
import type { Period, Region } from "@/lib/indicator-data";
import { checkedDay, type PastOpening, pastDates, statusWords, type WatchedRelationshipStatus } from "@/lib/watched-relationship-statuses";
import { isWorldwide, relationshipSlug, sameInEveryRegion, type WatchedRelationship } from "@/lib/watched-relationships";

const KIND_LABEL = { divergence: "Divergence", pattern: "Pattern" } as const;

const CHIP = "inline-flex h-7 w-fit items-center rounded-full bg-chip px-3 text-[15px] font-medium text-foreground";

export function WatchedRelationshipCard({
  relationship,
  region,
  period,
  statuses,
  past,
}: {
  relationship: WatchedRelationship;
  region: Region;
  period: Period;
  /** Its status in the chosen Region; for W8, one for each pair of Regions Open. */
  statuses: WatchedRelationshipStatus[];
  /** Its Divergences or Patterns no longer Open in the chosen Region, newest first. */
  past: PastOpening[];
}) {
  const titleId = useId();
  return (
    <Card role="region" aria-labelledby={titleId} className="h-full max-md:p-5">
      <header className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <h3 id={titleId} className="font-display text-heading-2">
            {relationship.question}
          </h3>
          <div className={`flex shrink-0 items-center ${ICON_BUTTONS_GAP}`}>
            <WatchedRelationshipInfo relationship={relationship} statuses={statuses} past={past} />
            <ExpandLink relationship={relationship} region={region} period={period} />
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
  statuses,
  past,
}: {
  relationship: WatchedRelationship;
  statuses: WatchedRelationshipStatus[];
  past: PastOpening[];
}) {
  return (
    <InfoPanel title={relationship.question}>
      <div className="flex items-center gap-2">
        <span className={CHIP}>W{relationship.number}</span>
        <span className={CHIP}>{KIND_LABEL[relationship.kind]}</span>
      </div>
      <FullStatus statuses={statuses} />
      <PastList past={past} />
    </InfoPanel>
  );
}

/** Every Divergence or Pattern that is no longer Open, newest first, so the record stays public (issue #154). */
function PastList({ past }: { past: PastOpening[] }) {
  const headingId = useId();
  return (
    <div className="flex flex-col gap-4 border-t border-dashed border-border pt-4">
      <h5 id={headingId} className="text-label-1">
        Past
      </h5>
      {past.length === 0 && <p className="text-label-2 text-muted-foreground">Nothing has ended yet.</p>}
      <ul aria-labelledby={headingId} className="flex flex-col gap-5 empty:hidden">
        {past.map((opening) => (
          <li key={opening.id} className="flex flex-col gap-2">
            <p className="text-label-2 text-muted-foreground">{pastDates(opening)}</p>
            <p className="text-label-1 leading-[1.3]">{opening.sentence}</p>
            {opening.noLongerMetMark && <p className="text-label-2">{opening.noLongerMetMark}</p>}
            {opening.foundLabel && <p className="text-label-2 text-muted-foreground">{opening.foundLabel}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Its Large view, starting from the page's Region and period; the history remembers them, so the link back returns to them. */
function ExpandLink({ relationship, region, period }: { relationship: WatchedRelationship; region: Region; period: Period }) {
  const choices = insightsChoicesFrom({ region, period });
  return (
    <Link
      to="/insights/$relationship"
      params={{ relationship: relationshipSlug(relationship.number) }}
      search={choices}
      state={{ insights: choices }}
      aria-label={`Expand ${relationship.question}`}
      className={ICON_BUTTON}
    >
      <ArrowsOutSimple size={20} weight="bold" aria-hidden="true" />
    </Link>
  );
}

/** "Worldwide" on W9, since it explains why the Region choice does not change its chart. */
export function WorldwideChip({ relationship }: { relationship: WatchedRelationship }) {
  return isWorldwide(relationship) ? <span className={CHIP}>Worldwide</span> : null;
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
  if (relationship.kind === "divergence") {
    return (
      <DivergenceFiguresView
        relationship={relationship.number}
        question={relationship.question}
        region={region}
        chartRegion={sameInEveryRegion(relationship) ? null : region}
        period={period}
        large={large}
      />
    );
  }
  if (relationship.regionsWithData.includes(region)) {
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
      <p className="text-label-1 text-muted-foreground">No data for {region}</p>
    </div>
  );
}

/** A Watched relationship's status in full: exactly one, or for W8 one for each pair of Regions with an Open Divergence. */
export function FullStatus({ statuses }: { statuses: WatchedRelationshipStatus[] }) {
  return (
    <div className="flex flex-col gap-5">
      {statuses.map((status) => (
        <OneFullStatus key={statusWords(status).pair ?? "only"} status={status} />
      ))}
    </div>
  );
}

/**
 * One status in full: for an Open Divergence or Pattern, its opening date,
 * its factual sentence and, when it was found looking back, when; otherwise one quiet line.
 */
function OneFullStatus({ status }: { status: WatchedRelationshipStatus }) {
  const { words, pair, since } = statusWords(status);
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
        {pair ? `${words} · ${pair}` : words} <span className="text-muted-foreground">· {since}</span>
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
      <DropdownMenuTrigger className="relative hit-area inline-flex w-fit items-center gap-1 text-label-1 text-tertiary-ink underline-offset-4 hover:underline active:text-foreground focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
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
