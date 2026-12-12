import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { RegionAndPeriod } from "@/components/region-and-period";
import { SectionHeader } from "@/components/section-header";
import { Cta } from "@/components/ui/cta";
import { WatchedRelationshipCard } from "@/components/watched-relationship-card";
import { signalsChoicesFrom } from "@/lib/dashboard-choices";
import { loadWatchedRelationships, REGIONS_IN_SIGNALS_ORDER, SECTIONS } from "@/lib/watched-relationships";

// The Signals dashboard, Spock's home page (spec #149, issue #151).
export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Signals · Spock" }] }),
  // The Region and period live in the address, so a shared link opens what the Visitor saw;
  // the defaults (US, 10Y) are left out of it.
  validateSearch: signalsChoicesFrom,
  // The Watched relationships change only with a migration: read once per visit, not on every choice.
  // When they cannot be read, the page keeps its title, choices and sections, and says so calmly in place
  // of the cards (null); the reason goes to the console, for diagnosis.
  loader: () =>
    loadWatchedRelationships().catch((error: unknown) => {
      console.error("Couldn't load the Watched relationships:", error);
      return null;
    }),
  staleTime: Number.POSITIVE_INFINITY,
  component: SignalsDashboard,
});

function SignalsDashboard() {
  const relationships = Route.useLoaderData();
  const { region = "US", period = "10Y" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  return (
    <Page title="Signals">
      {/* Under the Status grid (#152) and above the charts, so the choices clearly change the charts only (ADR 0009).
          The row stays at the top of the screen while the charts scroll. */}
      <div className="sticky top-0 z-30 -mx-3 mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 bg-background px-3 py-4">
        <h2 className="font-display text-heading-2">Over time</h2>
        <RegionAndPeriod
          region={region}
          period={period}
          regionChoices={REGIONS_IN_SIGNALS_ORDER}
          defaultRegion="US"
          onChange={(change) => navigate({ search: (previous) => ({ ...previous, ...change }) })}
        />
      </div>
      {!relationships && (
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
              {(relationships ?? [])
                .filter((r) => r.section === section.number)
                .map((relationship) => (
                  // W1, the headline relationship, spans the full width; the others share a row, but not under 1024 px.
                  <div
                    key={relationship.number}
                    className={relationship.number === 1 ? "col-span-12 min-w-0" : "col-span-6 min-w-0 max-lg:col-span-12"}
                  >
                    <WatchedRelationshipCard relationship={relationship} region={region} period={period} />
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}

