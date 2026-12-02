import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { ExternalLink } from "@/components/text-link";
import { Card, CardContent } from "@/components/ui/card";
import { FRED_TERMS_URL } from "@/lib/fred";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms · Spock" }] }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <Page title="Terms">
      <Card className="mt-8 max-w-3xl max-md:p-5">
        <CardContent>
          <p className="text-p-md">
            By using Spock, you agree to be bound by the{" "}
            <ExternalLink href={FRED_TERMS_URL}>FRED® API Terms of Use</ExternalLink>.
          </p>
        </CardContent>
      </Card>
    </Page>
  );
}
