import { createFileRoute } from "@tanstack/react-router";
import { Page, TextLink } from "@/components/page";
import { FRED_TERMS_URL } from "@/lib/fred";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms · Spock" }] }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <Page title="Terms">
      <section className="mt-8 max-w-3xl rounded-lg bg-card p-7 shadow-card max-md:p-5">
        <p className="text-p-md">
          By using Spock, you agree to be bound by the <TextLink href={FRED_TERMS_URL}>FRED® API Terms of Use</TextLink>.
        </p>
      </section>
    </Page>
  );
}
