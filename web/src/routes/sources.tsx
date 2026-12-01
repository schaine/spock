import { createFileRoute, Link } from "@tanstack/react-router";
import { Page, TextLink } from "@/components/page";
import { FRED_NOTICE, FRED_TERMS_URL } from "@/lib/fred";

export const Route = createFileRoute("/sources")({
  head: () => ({ meta: [{ title: "Sources · Spock" }] }),
  component: SourcesPage,
});

function SourcesPage() {
  return (
    <Page title="Sources">
      <section className="mt-8 max-w-3xl rounded-lg bg-card p-7 shadow-card max-md:p-5">
        <p className="text-p-md">{FRED_NOTICE}</p>
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-label-2">
          <TextLink href={FRED_TERMS_URL}>FRED® API Terms of Use</TextLink>
          <Link
            to="/terms"
            className="text-tertiary-ink underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Spock's terms
          </Link>
        </p>
      </section>
    </Page>
  );
}
