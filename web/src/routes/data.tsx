import { createFileRoute, type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { IndicatorCard } from "@/components/indicator-card";
import { Page } from "@/components/page";
import { Cta } from "@/components/ui/cta";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CORE_FAMILIES, type CoreFamilySlug, isCoreFamily, loadDataDashboardCards } from "@/lib/core-families";

export const Route = createFileRoute("/data")({
  head: () => ({ meta: [{ title: "Data · Spock" }] }),
  // The open tab lives in the address, so a shared link opens it (spec #71, story 14); Jobs by default.
  validateSearch: (search: Record<string, unknown>): { tab?: CoreFamilySlug } =>
    isCoreFamily(search.tab) ? { tab: search.tab } : {},
  // Which cards each tab shows changes at most once a night: read once per visit, not on every tab change.
  loader: () => loadDataDashboardCards(),
  staleTime: Number.POSITIVE_INFINITY,
  component: DataDashboard,
  errorComponent: DataDashboardError,
});

// All regions and 10 years; the Region and period choices come with #79.
function DataDashboard() {
  const cards = Route.useLoaderData();
  const { tab = "jobs" } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Page title="Data">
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
                  <IndicatorCard name={indicator.name} seriesIds={indicator.seriesIds} years={10} />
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
