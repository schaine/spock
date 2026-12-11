import { createFileRoute, type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { IndicatorCard } from "@/components/indicator-card";
import { RegionAndPeriod } from "@/components/region-and-period";
import { Page } from "@/components/page";
import { Cta } from "@/components/ui/cta";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CORE_FAMILIES, type CoreFamilySlug, loadDataDashboardCards } from "@/lib/core-families";
import { type DashboardChoices, dashboardChoicesFrom } from "@/lib/dashboard-choices";
import type { RegionChoice } from "@/lib/indicator-data";

export const Route = createFileRoute("/data")({
  head: () => ({ meta: [{ title: "Data · Spock" }] }),
  // The open tab, the Region and the period live in the address, so a shared link opens what the
  // Visitor saw (spec #71, story 14); the defaults (Jobs, All regions, 10Y) are left out of it.
  validateSearch: dashboardChoicesFrom,
  // Which cards each tab shows changes at most once a night: read once per visit, not on every tab change.
  loader: () => loadDataDashboardCards(),
  staleTime: Number.POSITIVE_INFINITY,
  component: DataDashboard,
  errorComponent: DataDashboardError,
});

function DataDashboard() {
  const cards = Route.useLoaderData();
  const search = Route.useSearch();
  const { tab = "jobs", region, period = "10Y" } = search;
  const regionChoice: RegionChoice = region ?? "All regions";
  const navigate = Route.useNavigate();
  const choose = (change: DashboardChoices) => navigate({ search: (previous) => ({ ...previous, ...change }) });
  // One Region and one period for every card in every tab (spec #71, stories 8 and 9).
  const choices = <RegionAndPeriod region={regionChoice} period={period} onChange={choose} />;
  return (
    <Page title="Data" actions={choices}>
      <Tabs
        value={tab}
        onValueChange={(value) => navigate({ search: (previous) => ({ ...previous, tab: value as CoreFamilySlug }) })}
        className="mt-8 gap-8"
      >
        <TabsList aria-label="Core families">
          {CORE_FAMILIES.map((family) => (
            <TabsTrigger key={family.slug} value={family.slug}>
              {family.tab}
            </TabsTrigger>
          ))}
        </TabsList>
        {CORE_FAMILIES.map((family) => (
          <TabsContent key={family.slug} value={family.slug} aria-labelledby={`${family.slug}-title`}>
            <h2 id={`${family.slug}-title`} className="font-display text-heading-2">
              {family.name}
            </h2>
            <div className="mt-6 grid grid-cols-12 gap-6 max-md:gap-4">
              {cards[family.slug].map((indicator) => (
                <div key={indicator.number} className="col-span-6 min-w-0 max-lg:col-span-12">
                  <IndicatorCard
                    number={indicator.number}
                    name={indicator.name}
                    timing={indicator.timing}
                    seriesIds={indicator.seriesIds}
                    regionChoice={regionChoice}
                    period={period}
                    // The large view starts from the page's Region and period (spec #71, story 45).
                    expandTo={{
                      slug: indicator.slug,
                      search: { region: search.region, period: search.period },
                      dashboard: { ...search, tab: family.slug },
                    }}
                  />
                </div>
              ))}
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </Page>
  );
}

/** When the list of cards cannot be read, the page says so calmly and offers to try again. */
function DataDashboardError({ error }: ErrorComponentProps) {
  const router = useRouter();
  // The reason goes to the browser's console, for diagnosis; the page stays calm.
  useEffect(() => console.error("Couldn't load the Data dashboard:", error), [error]);
  return (
    <Page title="Data">
      <div className="mt-8 flex flex-col items-start gap-4">
        <p className="text-label-1 text-muted-foreground">Couldn't load the Data dashboard</p>
        <Cta variant="secondary" onClick={() => router.invalidate()}>
          Reload data
        </Cta>
      </div>
    </Page>
  );
}
