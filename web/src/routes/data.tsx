import { createFileRoute } from "@tanstack/react-router";
import { IndicatorCard } from "@/components/indicator-card";
import { Page } from "@/components/page";

export const Route = createFileRoute("/data")({
  head: () => ({ meta: [{ title: "Data · Spock" }] }),
  component: DataDashboard,
});

// The Jobs tab with All regions and 10 years; the other tabs (#78) and the
// Region and period choices (#79) come later.
function DataDashboard() {
  return (
    <Page title="Data">
      <section aria-labelledby="core-family" className="mt-8">
        <h2 id="core-family" className="font-display text-heading-2">
          Jobs and labour markets
        </h2>
        <div className="mt-6 grid grid-cols-12 gap-6 max-md:gap-4">
          <div className="col-span-6 min-w-0 max-lg:col-span-12">
            <IndicatorCard indicatorNumber={1} name="Unemployment rate" years={10} />
          </div>
        </div>
      </section>
    </Page>
  );
}
