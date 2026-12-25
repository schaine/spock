// The title of a Large view, as breadcrumbs: "← Jobs / Unemployment rate" (Owner, 2026-12-11).
import { ArrowLeft } from "@phosphor-icons/react";
import type { ReactElement, ReactNode } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

/** What the link back holds: the arrow, then the name of the page it leads to. */
export function BackTo({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <ArrowLeft size={14} weight="bold" aria-hidden="true" className="self-center" />
      {children}
    </span>
  );
}

/** `back` is the link to the Dashboard the page was opened from; `title` is the page's h1. */
export function TitleTrail({ back, title }: { back: ReactElement; title: string }) {
  return (
    <Breadcrumb className="font-ui text-label-1">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>{back}</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem className="min-w-0">
          <h1>
            <BreadcrumbPage>{title}</BreadcrumbPage>
          </h1>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
