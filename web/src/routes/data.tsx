import { createFileRoute } from "@tanstack/react-router";
import { IndicatorCard } from "@/components/indicator-card";
import type { Labelling } from "@/components/indicator-chart";
import { Page } from "@/components/page";
import { PrototypeSwitcher } from "@/components/prototype-switcher.prototype";

// PROTOTYPE: three ways to name the chart's lines, switchable via ?variant=A|B|C.
const VARIANTS: { key: Labelling; name: string }[] = [
  { key: "A", name: "Names at line ends" },
  { key: "B", name: "Chips as the key, point to highlight" },
  { key: "C", name: "Names and values at line ends" },
];

export const Route = createFileRoute("/data")({
  head: () => ({ meta: [{ title: "Data · Spock" }] }),
  validateSearch: (search: Record<string, unknown>): { variant?: Labelling } =>
    search.variant === "A" || search.variant === "B" || search.variant === "C" ? { variant: search.variant } : {},
  component: DataDashboard,
});

// The Jobs tab with All regions and 10 years; the other tabs (#78) and the
// Region and period choices (#79) come later.
function DataDashboard() {
  const variant = Route.useSearch().variant ?? "A";
  return (
    <Page title="Data">
      <section aria-labelledby="core-family" className="mt-8">
        <h2 id="core-family" className="font-display text-heading-2">
          Jobs and labour markets
        </h2>
        <div className="mt-6 grid grid-cols-12 gap-6 max-md:gap-4">
          <div className="col-span-6 min-w-0 max-lg:col-span-12">
            <IndicatorCard indicatorNumber={1} name="Unemployment rate" years={10} labelling={variant} />
          </div>
        </div>
      </section>
      <PrototypeSwitcher variants={VARIANTS} current={variant} />
    </Page>
  );
}
