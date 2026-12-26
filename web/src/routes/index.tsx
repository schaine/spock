import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { RegionAndPeriod } from "@/components/region-and-period";
import { SectionHeader } from "@/components/section-header";
import { StatusGrid } from "@/components/status-grid";
import { Cta } from "@/components/ui/cta";
import { WatchedRelationshipCard } from "@/components/watched-relationship-card";
import { insightsChoicesFrom } from "@/lib/dashboard-choices";
import type { Region } from "@/lib/indicator-data";
import { loadWatchedRelationshipStatuses, pastOf, statusesOf } from "@/lib/watched-relationship-statuses";
import { loadWatchedRelationships, REGIONS_IN_INSIGHTS_ORDER, relationshipSlug, SECTIONS } from "@/lib/watched-relationships";

// The Insights dashboard, Spock's home page (spec #149, issue #151).
export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Insights · Spock" }] }),
  // The Region and period live in the address, so a shared link opens what the Visitor saw;
  // the defaults (US, 10Y) are left out of it.
  validateSearch: insightsChoicesFrom,
  // The Watched relationships change only with a migration, and what the checks found only once a night:
  // both are read once per visit, not on every choice. When they cannot be read, the page keeps its title,
  // choices and sections, and says so calmly in place of the grid and the cards (null); the reason goes to the
  // console, for diagnosis.
  loader: () =>
    Promise.all([loadWatchedRelationships(), loadWatchedRelationshipStatuses()])
      .then(([relationships, statuses]) => ({ relationships, statuses }))
      .catch((error: unknown) => {
        console.error("Couldn't load the Watched relationships:", error);
        return null;
      }),
  staleTime: Number.POSITIVE_INFINITY,
  component: InsightsDashboard,
});

function InsightsDashboard() {
  const loaded = Route.useLoaderData();
  const { region = "US", period = "10Y" } = Route.useSearch();
  // Each Watched relationship with its status and its past in the Region chosen for the charts.
  const cards = loaded
    ? loaded.relationships.map((relationship) => ({
        relationship,
        statuses: statusesOf(loaded.statuses, relationship.number, region),
        past: pastOf(loaded.statuses, relationship.number, region),
      }))
    : [];
  const navigate = Route.useNavigate();
  const router = useRouter();
  // A cell of the Status grid chooses its Region for the charts, kept in the address, then brings its card into view.
  // W8's and W9's cell covers every Region, so it leaves the Region alone (null).
  const choose = async (relationship: number, chosen: Region | null) => {
    if (chosen) {
      await navigate({
        search: (previous) => ({ ...previous, region: chosen === "US" ? undefined : chosen }),
        resetScroll: false,
      });
    }
    document.getElementById(relationshipSlug(relationship))?.scrollIntoView({ block: "start" });
  };
  return (
    <Page title="Insights">
      {loaded && <StatusGrid relationships={loaded.relationships} statuses={loaded.statuses} onChoose={choose} />}
      {/* Under the Status grid and above the charts, so the choices clearly change the charts only (ADR 0009).
          The row stays at the top of the screen while the charts scroll. */}
      <div className="sticky top-0 z-30 -mx-3 mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 bg-background px-3 py-4">
        <h2 className="font-display text-heading-2">Over time</h2>
        <RegionAndPeriod
          region={region}
          period={period}
          regionChoices={REGIONS_IN_INSIGHTS_ORDER}
          defaultRegion="US"
          onChange={(change) => navigate({ search: (previous) => ({ ...previous, ...change }) })}
        />
      </div>
      {!loaded && (
        <div className="mt-8 flex flex-col items-start gap-4">
          <p className="text-label-1 text-muted-foreground">Couldn't load the Watched relationships</p>
          <Cta variant="secondary" onClick={() => router.invalidate()}>
            Reload data
          </Cta>
        </div>
      )}
      <div className="mt-8 flex flex-col gap-16">
        {SECTIONS.map((section) => (
          <section key={section.number} aria-labelledby={`section-${section.number}`} className="flex flex-col gap-8">
            <SectionHeader id={`section-${section.number}`} {...section} />
            <div className="grid grid-cols-12 gap-6 max-md:gap-4">
              {cards
                .filter(({ relationship }) => relationship.section === section.number)
                .map(({ relationship, statuses, past }) => (
                  // W1, the headline relationship, spans the full width; the others share a row, but not under 1024 px.
                  // Its top stays clear of the pinned Over time row when a Status grid cell brings it into view.
                  <div
                    key={relationship.number}
                    id={relationshipSlug(relationship.number)}
                    className={`min-w-0 scroll-mt-28 max-md:scroll-mt-44 ${relationship.number === 1 ? "col-span-12" : "col-span-6 max-lg:col-span-12"}`}
                  >
                    <WatchedRelationshipCard
                      relationship={relationship}
                      region={region}
                      period={period}
                      statuses={statuses}
                      past={past}
                    />
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
