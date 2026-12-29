import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Page } from "@/components/page";
import { LoadFailed, PageLoading } from "@/components/page-states";
import { ExternalLink, PageLink } from "@/components/text-link";
import { Card, CardContent } from "@/components/ui/card";
import { CORE_FAMILIES } from "@/lib/core-families";
import { FRED_NOTICE, FRED_TERMS_URL } from "@/lib/fred";
import type { Region } from "@/lib/indicator-data";
import { COMPARISON_NOTES, INDICATOR_NOTES, sourcesAnchor } from "@/lib/indicator-notes";
import { NY_FED_SCE_INDICATOR, NY_FED_SCE_NOTICE, NY_FED_SCE_URL, NY_FED_TERMS_URL } from "@/lib/ny-fed";
import { loadSources, type IndicatorSources, type SeriesSource } from "@/lib/sources";

export const Route = createFileRoute("/sources")({
  head: () => ({ meta: [{ title: "Sources · Spock" }] }),
  // The sections must be on the page before the browser scrolls to the one the address names.
  loader: () => loadIndicators(),
  staleTime: Number.POSITIVE_INFINITY,
  pendingComponent: () => <PageLoading title="Sources" />,
  component: SourcesPage,
});

async function loadIndicators(): Promise<IndicatorSources[] | null> {
  try {
    return await loadSources();
  } catch (error) {
    // The FRED notice at the top must show whatever happens: without the database, the page shows it and says what is missing.
    console.error("Couldn't load the Indicators of the Sources page:", error);
    return null;
  }
}

const REGION_NAMES: Record<Region, string> = { US: "the United States", EU: "the European Union", FR: "France" };

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function SourcesPage() {
  const indicators = Route.useLoaderData();
  return (
    <Page title="Sources">
      <Card className="mt-8 max-w-3xl max-md:p-5">
        <CardContent>
          <p className="text-p-md">{FRED_NOTICE}</p>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-7 text-label-2">
            <ExternalLink alone href={FRED_TERMS_URL}>FRED® API Terms of Use</ExternalLink>
            <PageLink alone to="/terms">Spock's terms</PageLink>
          </p>
        </CardContent>
      </Card>
      <HowChartsCompareRegions />
      {/* One section per Indicator, in Core family order, each with its own anchor, so an Indicator's "i" panel
          links straight to it (spec #71, stories 57 and 65). */}
      {!indicators && <LoadFailed what="the Sources" />}
      {indicators && CORE_FAMILIES.map((family) => (
        <section key={family.slug} aria-labelledby={`${family.slug}-sources`} className="mt-16 max-w-3xl">
          <h2 id={`${family.slug}-sources`} className="font-display text-heading-2">
            {family.name}
          </h2>
          <div className="mt-6 flex flex-col gap-6 max-md:gap-4">
            {indicators
              .filter((indicator) => indicator.coreFamily === family.name)
              .map((indicator) => (
                <IndicatorSection key={indicator.number} indicator={indicator} />
              ))}
          </div>
        </section>
      ))}
    </Page>
  );
}

/** How Spock arranges figures to compare Regions, and that the Publishers are not responsible for it (spec #71, story 61). */
function HowChartsCompareRegions() {
  return (
    <section aria-labelledby="how-charts-compare-regions" className="mt-16 max-w-3xl">
      <h2 id="how-charts-compare-regions" className="font-display text-heading-2">
        How charts compare Regions
      </h2>
      <Card className="mt-6 max-md:p-5">
        <CardContent className="flex flex-col gap-4 text-p-md">
          <p>
            <span className="font-medium">Same scale.</span>{" "}
            <span className="text-muted-foreground">
              When every Region's figures are rates, percentages, survey balances or indexes on a fixed range, such as
              0 to 100, a chart with All regions opens on them as they are.
            </span>
          </p>
          <p>
            <span className="font-medium">Rebased to 100.</span>{" "}
            <span className="text-muted-foreground">
              Otherwise, the Regions' figures cannot be compared as they are: different units, base years or sizes.
              Each Region's line is then divided by its own value at the first date all the Regions share, times 100,
              and the axis reads "Index, Jan 2017 = 100". The chart shows how far each Region moved since that date. A
              survey balance is never rebased, because it can fall below zero. Any other chart whose figures stay above
              zero can be rebased by choosing Index 100. One Region on its own opens on its real values, and the
              values next to the Region names are never rebased.
            </span>
          </p>
          <p>
            <span className="font-medium">12-month change.</span>{" "}
            <span className="text-muted-foreground">
              Each point is compared with the same period a year before: in points for rates, percentages and survey
              balances, in per cent for counts, money and indexes. When the Regions' figures cannot be compared as
              they are, every Region changes in per cent. A point with no value a year before, or with a
              method change in between, is left empty.
            </span>
          </p>
          <p>
            <span className="font-medium">MAX.</span>{" "}
            <span className="text-muted-foreground">
              With All regions, MAX starts at the latest of the Regions' first dates, so every line covers the same
              years. A Region with no data is left out of that choice. With one Region, MAX shows its full history.
            </span>
          </p>
          <p>
            <span className="font-medium">Spock's own figures.</span>{" "}
            <span className="text-muted-foreground">
              Rebased lines and the Series computed by Spock are Spock's own work from the Publishers' figures. The
              Publishers, Eurostat included, are not responsible for them.
            </span>
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function IndicatorSection({ indicator }: { indicator: IndicatorSources }) {
  const anchor = sourcesAnchor(indicator.name);
  const missing = indicator.regionsWithoutSeries;
  const comparison = COMPARISON_NOTES[indicator.number];
  return (
    <Card id={anchor} role="region" aria-labelledby={`${anchor}-title`} className="scroll-mt-8 max-md:p-5">
      <h3 id={`${anchor}-title`} className="font-display text-heading-3">
        {indicator.name}
      </h3>
      <p className="text-p-md text-muted-foreground">{INDICATOR_NOTES[indicator.number]?.measures}</p>

      <ul className="mt-2 flex flex-col">
        {indicator.series.map((s) => (
          <SeriesEntry key={s.id} series={s} />
        ))}
      </ul>

      {comparison && (
        <Notices>
          <Notice label="Comparing Regions">{comparison}</Notice>
        </Notices>
      )}

      {/* Known gaps, one line per Region, so a "No data" on a card has its explanation here (spec #71, story 63). */}
      {missing.length > 0 && (
        <Notices>
          {missing.map((region) => (
            <Notice key={region} label="Data coverage">
              {region} · No Publisher gives this figure for {REGION_NAMES[region]}
            </Notice>
          ))}
        </Notices>
      )}

      {indicator.majorBreaks.length > 0 && (
        <div className="mt-2 border-t border-dashed border-hairline pt-4">
          <h4 className="text-label-2 font-medium">Method changes</h4>
          <ul className="mt-3 flex flex-col gap-2 text-label-2">
            {indicator.majorBreaks.map((b) => (
              <li key={`${b.region}-${b.seriesName}-${b.date}`} className="text-pretty">
                <span className="font-medium">
                  {[b.region, b.seriesName && capitalised(b.seriesName), b.date].filter(Boolean).join(" · ")}
                </span>{" "}
                <span className="text-muted-foreground">{b.explanation}.</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* The New York Fed's terms require its credit wherever its survey's figures are shown (issue #31). */}
      {indicator.number === NY_FED_SCE_INDICATOR && (
        <div className="mt-2 border-t border-dashed border-hairline pt-4">
          <p className="text-p-md">{NY_FED_SCE_NOTICE}</p>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-7 text-label-2">
            <ExternalLink alone href={NY_FED_SCE_URL}>Survey of Consumer Expectations</ExternalLink>
            <ExternalLink alone href={NY_FED_TERMS_URL}>New York Fed Terms of Use</ExternalLink>
          </p>
        </div>
      )}
    </Card>
  );
}

/** One Series: which part of the Indicator it is, its unit and frequency, and where to check it. */
function SeriesEntry({ series: s }: { series: SeriesSource }) {
  return (
    <li className="flex flex-col gap-2 border-t border-dashed border-hairline py-4 first:border-t-0">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {s.region && (
          <span className="inline-flex h-7 w-fit items-center rounded-full bg-chip px-3 text-[15px] font-medium text-foreground">
            {s.region}
          </span>
        )}
        {s.name && <span className="text-p-md font-medium">{capitalised(s.name)}</span>}
      </p>
      <p className="text-label-2 text-muted-foreground">{s.details}</p>
      <p className="text-label-2">
        Source: {s.credit}
        {s.links.map((link) => (
          <span key={link.href}>
            , <ExternalLink href={link.href}>{link.text}</ExternalLink>
          </span>
        ))}
        {s.accessed && `, accessed ${s.accessed}`}
      </p>
      <Notices>
        {s.computedBy !== null && <Notice label="Computed by Spock">{s.computedBy}</Notice>}
        {s.multipliedBy !== null && (
          <Notice label="Converted by Spock">
            The Publisher's figure is multiplied by {s.multipliedBy}, to be on the same scale as the other Regions'.
          </Notice>
        )}
        {s.enteredFrom && (
          <Notice label={capitalised(s.enteredFrom.label)}>
            Figures the Publisher does not give yet are entered by hand from{" "}
            <ExternalLink href={s.enteredFrom.link}>{s.enteredFrom.title}</ExternalLink>.
          </Notice>
        )}
        {s.pastYearsFrom && (
          <Notice label={capitalised(s.pastYearsFrom.label)}>
            Past years come from <ExternalLink href={s.pastYearsFrom.link}>{s.pastYearsFrom.title}</ExternalLink>, not from
            the Publisher's data service.
          </Notice>
        )}
        {/* The plain "EU" on the card is not the whole European Union here (spec #71, story 60). */}
        {s.coverage && (
          <Notice label="Data coverage">
            {s.region} · Covers only the {s.coverage}, not all 27 member states
          </Notice>
        )}
        {s.notCollectedYet && <Notice label="Not collected yet">Spock does not collect this Series yet.</Notice>}
      </Notices>
    </li>
  );
}

/** Several notices, a dashed hairline rule between them (Data-coverage notice); nothing when there is none. */
function Notices({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col divide-y divide-dashed divide-hairline empty:hidden [&>*]:py-2 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      {children}
    </div>
  );
}

/** A labelled line (Data-coverage notice): the label, then the detail in muted text. */
function Notice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-label-2">
      <span className="text-foreground">{label}</span>
      <span className="text-muted-foreground">{children}</span>
    </p>
  );
}
