import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { ExternalLink, PageLink } from "@/components/text-link";
import { Card, CardContent } from "@/components/ui/card";
import { FRED_NOTICE, FRED_TERMS_URL } from "@/lib/fred";

export const Route = createFileRoute("/sources")({
  head: () => ({ meta: [{ title: "Sources · Spock" }] }),
  component: SourcesPage,
});

function SourcesPage() {
  return (
    <Page title="Sources">
      <Card className="mt-8 max-w-3xl max-md:p-5">
        <CardContent>
          <p className="text-p-md">{FRED_NOTICE}</p>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-label-2">
            <ExternalLink href={FRED_TERMS_URL}>FRED® API Terms of Use</ExternalLink>
            <PageLink to="/terms">Spock's terms</PageLink>
          </p>
        </CardContent>
      </Card>
    </Page>
  );
}
