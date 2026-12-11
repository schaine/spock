import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { ExternalLink, PageLink } from "@/components/text-link";
import { Card, CardContent } from "@/components/ui/card";
import { CORE_FAMILIES } from "@/lib/core-families";
import { FRED_NOTICE, FRED_TERMS_URL } from "@/lib/fred";
import { INDICATOR_NOTES, sourcesAnchor } from "@/lib/indicator-notes";
import { NY_FED_SCE_INDICATOR, NY_FED_SCE_NOTICE, NY_FED_SCE_URL, NY_FED_TERMS_URL } from "@/lib/ny-fed";
import { visitorDatabase } from "@/lib/supabase";

export const Route = createFileRoute("/sources")({
  head: () => ({ meta: [{ title: "Sources · Spock" }] }),
  // The sections must be on the page before the browser scrolls to the one the address names.
  loader: () => loadIndicators(),
  staleTime: Number.POSITIVE_INFINITY,
  component: SourcesPage,
});

interface IndicatorRow {
  number: number;
  name: string;
  core_family: string;
}

async function loadIndicators(): Promise<IndicatorRow[]> {
  const { data, error } = await visitorDatabase()
    .from("indicators")
    .select("number, name, core_family")
    .order("number")
    .overrideTypes<IndicatorRow[], { merge: false }>();
  // The FRED notice at the top must show whatever happens: without the database, the page shows it alone.
  if (error) {
    console.error("Couldn't load the Indicators of the Sources page:", error);
    return [];
  }
  return data;
}

function SourcesPage() {
  const indicators = Route.useLoaderData();
  return (
    <Page title="Sources">
      <Card className="mt-8 max-w-3xl max-md:p-5">
        <CardContent>
          <p className="text-p-md">{FRED_NOTICE}</p>
          {/* When the links wrap, rows sit 28 px apart, so their 44 px hit areas never overlap (README, Polish). */}
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-7 text-label-2">
            <ExternalLink standalone href={FRED_TERMS_URL}>FRED® API Terms of Use</ExternalLink>
            <PageLink standalone to="/terms">Spock's terms</PageLink>
          </p>
        </CardContent>
      </Card>
      {/* One section per Indicator, in Core family order, each with its own anchor, so an Indicator's "i" panel
          links straight to it (spec #71, story 65). Its Series and methods come with issue #84. */}
      {CORE_FAMILIES.map((family) => (
        <section key={family.slug} aria-labelledby={`${family.slug}-sources`} className="mt-16 max-w-3xl">
          <h2 id={`${family.slug}-sources`} className="font-display text-heading-2">
            {family.name}
          </h2>
          <div className="mt-6 flex flex-col gap-6 max-md:gap-4">
            {indicators
              .filter((indicator) => indicator.core_family === family.name)
              .map((indicator) => {
                const anchor = sourcesAnchor(indicator.name);
                return (
                  <Card
                    key={indicator.number}
                    id={anchor}
                    role="region"
                    aria-labelledby={`${anchor}-title`}
                    className="scroll-mt-8 max-md:p-5"
                  >
                    <h3 id={`${anchor}-title`} className="font-display text-heading-3">
                      {indicator.name}
                    </h3>
                    <p className="text-p-md text-muted-foreground">{INDICATOR_NOTES[indicator.number]?.measures}</p>
                    {/* The New York Fed's terms require its credit wherever its survey's figures are shown (issue #31). */}
                    {indicator.number === NY_FED_SCE_INDICATOR && (
                      <>
                        <p className="mt-4 text-p-md">{NY_FED_SCE_NOTICE}</p>
                        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-7 text-label-2">
                          <ExternalLink standalone href={NY_FED_SCE_URL}>Survey of Consumer Expectations</ExternalLink>
                          <ExternalLink standalone href={NY_FED_TERMS_URL}>New York Fed Terms of Use</ExternalLink>
                        </p>
                      </>
                    )}
                  </Card>
                );
              })}
          </div>
        </section>
      ))}
    </Page>
  );
}
