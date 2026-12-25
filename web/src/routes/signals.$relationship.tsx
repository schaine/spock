// The Large view of one Watched relationship (issue #184): a full page at its own short address, /signals/w6,
// opened by its card's Expand button. It starts from the Signals dashboard's Region and period and changes them
// for this page only; its address keeps them.
import { createFileRoute, Link, notFound, useRouterState } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { Page } from "@/components/page";
import { RegionAndPeriod } from "@/components/region-and-period";
import { BackTo, TitleTrail } from "@/components/title-trail";
import { Card } from "@/components/ui/card";
import {
  LinkedIndicators,
  StatusLine,
  WatchedRelationshipChart,
  WorldwideChip,
} from "@/components/watched-relationship-card";
import { type SignalsChoices, signalsChoicesFrom } from "@/lib/dashboard-choices";
import { loadWatchedRelationshipStatuses, statusOf } from "@/lib/watched-relationship-statuses";
import { hasLargeView, loadWatchedRelationships, REGIONS_IN_SIGNALS_ORDER, relationshipSlug } from "@/lib/watched-relationships";

export const Route = createFileRoute("/signals/$relationship")({
  validateSearch: signalsChoicesFrom,
  loader: async ({ params }) => {
    const [relationships, statuses] = await Promise.all([loadWatchedRelationships(), loadWatchedRelationshipStatuses()]);
    const relationship = relationships.find((r) => relationshipSlug(r.number) === params.relationship);
    if (!relationship || !hasLargeView(relationship)) throw notFound();
    return { relationship, statuses };
  },
  staleTime: Number.POSITIVE_INFINITY,
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.relationship.question ?? "Signals"} · Spock` }] }),
  component: LargeView,
});

function LargeView() {
  const { relationship, statuses } = Route.useLoaderData();
  const { region = "US", period = "10Y" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const titleId = useId();
  // Choices replace the address rather than add to the history, so the breadcrumb and the browser's Back both
  // return to the Signals dashboard; the dashboard it came from stays in the history's state.
  const choose = (change: SignalsChoices) =>
    navigate({ search: (previous) => ({ ...previous, ...change }), replace: true, state: true, resetScroll: false });
  return (
    <Page
      title={relationship.question}
      // The status belongs directly under the title, above the choices where they wrap.
      heading={
        <div className="flex min-w-0 flex-col gap-3">
          <TrailFromSignals title={relationship.question} />
          <StatusLine status={statusOf(statuses, relationship.number, region)} />
        </div>
      }
      actions={
        <RegionAndPeriod
          region={region}
          period={period}
          regionChoices={REGIONS_IN_SIGNALS_ORDER}
          defaultRegion="US"
          onChange={choose}
        />
      }
    >
      {/* As tall as an Indicator's Large view; a Pattern with many Indicators grows past it. */}
      <Card role="region" aria-labelledby={titleId} className="mt-8 min-h-[38rem] max-md:min-h-[32rem] max-md:p-5">
        <header className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          {/* The chart's accessible name; the page's title already shows it. */}
          <span id={titleId} className="sr-only">
            {relationship.question}
          </span>
          <LinkedIndicators relationship={relationship} region={region} period={period} />
          <WorldwideChip relationship={relationship} />
        </header>
        <WatchedRelationshipChart relationship={relationship} region={region} period={period} large />
      </Card>
    </Page>
  );
}

/** "← Signals / [question]", back to the Signals dashboard as the Visitor left it, or as it opens from a shared link. */
function TrailFromSignals({ title }: { title: string }) {
  const remembered = useRouterState({ select: (s) => s.location.state.signals });
  // The server cannot see the history: the link reads it once in the browser, so both draw the same page first.
  const [signals, setSignals] = useState<SignalsChoices>({});
  useEffect(() => setSignals(remembered ?? {}), [remembered]);
  return (
    <TitleTrail
      title={title}
      back={
        <Link to="/" search={signals}>
          <BackTo>Signals</BackTo>
        </Link>
      }
    />
  );
}
