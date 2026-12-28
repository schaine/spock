// The Large view of one Watched relationship (issue #184): a full page at its own short address, /insights/w6,
// opened by its card's Expand button. It starts from the Insights dashboard's Region and period and changes them
// for this page only; its address keeps them.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useId } from "react";
import { Page } from "@/components/page";
import { PageFailed, PageLoading } from "@/components/page-states";
import { RegionAndPeriod } from "@/components/region-and-period";
import { BackTo, TitleTrail } from "@/components/title-trail";
import { Card } from "@/components/ui/card";
import {
  FullStatus,
  LinkedIndicators,
  WatchedRelationshipChart,
  WatchedRelationshipInfo,
  WorldwideChip,
} from "@/components/watched-relationship-card";
import { type InsightsChoices, insightsChoicesFrom } from "@/lib/dashboard-choices";
import { useRememberedChoices } from "@/lib/use-remembered-choices";
import { loadWatchedRelationshipStatuses, pastOf, statusesOf } from "@/lib/watched-relationship-statuses";
import { loadWatchedRelationships, REGIONS_IN_INSIGHTS_ORDER, relationshipSlug } from "@/lib/watched-relationships";

export const Route = createFileRoute("/insights/$relationship")({
  validateSearch: insightsChoicesFrom,
  loader: async ({ params }) => {
    const [relationships, statuses] = await Promise.all([loadWatchedRelationships(), loadWatchedRelationshipStatuses()]);
    const relationship = relationships.find((r) => relationshipSlug(r.number) === params.relationship);
    if (!relationship) throw notFound();
    return { relationship, statuses };
  },
  staleTime: Number.POSITIVE_INFINITY,
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.relationship.question ?? "Insights"} · Spock` }] }),
  pendingComponent: () => <PageLoading title="Insights" />,
  errorComponent: ({ error }) => <PageFailed title="Insights" what="this Watched relationship" error={error} />,
  component: LargeView,
});

function LargeView() {
  const { relationship, statuses } = Route.useLoaderData();
  const { region = "US", period = "10Y" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const titleId = useId();
  const relationshipStatuses = statusesOf(statuses, relationship.number, region);
  // Choices replace the address rather than add to the history, so the breadcrumb and the browser's Back both
  // return to the Insights dashboard; the dashboard it came from stays in the history's state.
  const choose = (change: InsightsChoices) =>
    navigate({ search: (previous) => ({ ...previous, ...change }), replace: true, state: true, resetScroll: false });
  return (
    <Page
      title={relationship.question}
      // The status belongs directly under the title, above the choices where they wrap.
      heading={
        <div className="flex min-w-0 flex-col gap-3">
          <TrailFromInsights title={relationship.question} />
          <FullStatus statuses={relationshipStatuses} />
        </div>
      }
      actions={
        <RegionAndPeriod
          region={region}
          period={period}
          regionChoices={REGIONS_IN_INSIGHTS_ORDER}
          defaultRegion="US"
          onChange={choose}
        />
      }
    >
      {/* As tall as an Indicator's Large view; a Pattern with many Indicators grows past it. */}
      <Card role="region" aria-labelledby={titleId} className="relative mt-8 min-h-[38rem] max-md:min-h-[32rem] max-md:p-5">
        {/* The chart's accessible name; the page's title already shows it. */}
        <span id={titleId} className="sr-only">
          {relationship.question}
        </span>
        {/* On a computer, a Pattern's "i" sits beside its chart's caption rather than alone on a line. */}
        <header
          className={`flex min-h-8 items-center justify-between gap-3 ${relationship.kind === "pattern" ? "md:absolute md:top-7 md:right-7" : ""}`}
        >
          {/* A Pattern's Indicators are linked from the names in its grid. */}
          {relationship.kind === "divergence" && <LinkedIndicators relationship={relationship} region={region} period={period} />}
          <div className="ml-auto flex items-center gap-2">
            <WorldwideChip relationship={relationship} />
            <WatchedRelationshipInfo relationship={relationship} statuses={relationshipStatuses} past={pastOf(statuses, relationship.number, region)} />
          </div>
        </header>
        <WatchedRelationshipChart relationship={relationship} region={region} period={period} large />
      </Card>
    </Page>
  );
}

/** "← Insights / [question]", back to the Insights dashboard as the Visitor left it, or as it opens from a shared link. */
function TrailFromInsights({ title }: { title: string }) {
  const choices = useRememberedChoices("insights") ?? {};
  return (
    <TitleTrail
      title={title}
      back={
        <Link to="/" search={choices}>
          <BackTo>Insights</BackTo>
        </Link>
      }
    />
  );
}
