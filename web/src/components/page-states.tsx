// What a page shows in place of its content while it loads, or when it cannot load (design-system/README.md, Polish).
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { Page } from "@/components/page";
import { Card } from "@/components/ui/card";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";

/** Says calmly what could not be read, and offers to try again: "Couldn't load the Data dashboard". */
export function LoadFailed({ what }: { what: string }) {
  const router = useRouter();
  return (
    <div className="mt-8 flex flex-col items-start gap-4">
      <p className="text-label-1 text-muted-foreground">Couldn't load {what}</p>
      <Cta variant="secondary" onClick={() => router.invalidate()}>
        Reload data
      </Cta>
    </div>
  );
}

/** A page that could not be read at all. The reason goes to the browser's console, for diagnosis; the page stays calm. */
export function PageFailed({ title, what, error }: { title: string; what: string; error: unknown }) {
  useEffect(() => console.error(`Couldn't load ${what}:`, error), [error, what]);
  return (
    <Page title={title}>
      <LoadFailed what={what} />
    </Page>
  );
}

/** A page opened from another one whose content is slow to come: its title, then cards in the shape of what loads. */
export function PageLoading({ title }: { title: string }) {
  return (
    <Page title={title}>
      <div className="mt-8 flex flex-col gap-6" aria-busy="true">
        <span className="sr-only">Loading {title}</span>
        {[0, 1].map((card) => (
          <Card key={card} className="h-96 max-md:p-5">
            <Skeleton className="h-[22px] w-3/5" />
            <Skeleton className="w-full flex-1 rounded-md" />
          </Card>
        ))}
      </div>
    </Page>
  );
}
