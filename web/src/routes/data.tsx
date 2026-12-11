import { createFileRoute, type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { IndicatorCard } from "@/components/indicator-card";
import { Page } from "@/components/page";
import { Cta } from "@/components/ui/cta";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CORE_FAMILIES, type CoreFamilySlug, isCoreFamily, loadDataDashboardCards } from "@/lib/core-families";
import {
  isPeriod,
  isRegion,
  PERIODS,
  type Period,
  type Region,
  REGION_CHOICES,
  type RegionChoice,
} from "@/lib/indicator-data";

interface DataSearch {
  tab?: CoreFamilySlug;
  region?: Region;
  period?: Period;
}

export const Route = createFileRoute("/data")({
  head: () => ({ meta: [{ title: "Data · Spock" }] }),
  // The open tab, the Region and the period live in the address, so a shared link opens what the
  // Visitor saw (spec #71, story 14); the defaults (Jobs, All regions, 10Y) are left out of it.
  validateSearch: (search: Record<string, unknown>): DataSearch => ({
    ...(isCoreFamily(search.tab) && { tab: search.tab }),
    ...(isRegion(search.region) && { region: search.region }),
    ...(isPeriod(search.period) && search.period !== "10Y" && { period: search.period }),
  }),
  // Which cards each tab shows changes at most once a night: read once per visit, not on every tab change.
  loader: () => loadDataDashboardCards(),
  staleTime: Number.POSITIVE_INFINITY,
  component: DataDashboard,
  errorComponent: DataDashboardError,
});

function DataDashboard() {
  const cards = Route.useLoaderData();
  const { tab = "jobs", region, period = "10Y" } = Route.useSearch();
  const regionChoice: RegionChoice = region ?? "All regions";
  const navigate = Route.useNavigate();
  const choose = (change: DataSearch) => navigate({ search: (previous) => ({ ...previous, ...change }) });
  // One Region and one period for every card in every tab (spec #71, stories 8 and 9).
  const choices = (
      <div className="flex flex-wrap gap-3">
        <ToggleGroup
          type="single"
          aria-label="Region"
          value={regionChoice}
          // Choosing the selected option again keeps it: a choice is never empty.
          onValueChange={(value: string) =>
            value && choose({ region: isRegion(value) ? value : undefined })
          }
        >
          {REGION_CHOICES.map((choice) => (
            <ToggleGroupItem key={choice} value={choice}>
              {choice}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ToggleGroup
          type="single"
          aria-label="Period"
          value={period}
          onValueChange={(value: string) => isPeriod(value) && choose({ period: value === "10Y" ? undefined : value })}
        >
          {PERIODS.map((choice) => (
            <ToggleGroupItem key={choice} value={choice}>
              {choice}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
  );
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
        <p className="text-label-1 text-pretty text-muted-foreground">Couldn't load the Data dashboard</p>
        <Cta variant="secondary" onClick={() => router.invalidate()}>
          Reload data
        </Cta>
      </div>
    </Page>
  );
}
