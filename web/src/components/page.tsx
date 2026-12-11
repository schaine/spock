import type { ReactNode } from "react";

/** Page frame: content up to 1440 px, 48 px side margins (24 px on phones), room at the bottom for the dock. */
export function Page({
  title,
  back,
  actions,
  children,
}: {
  title: string;
  /** A link back to the page this one was opened from, above the title. */
  back?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-content px-12 pt-16 pb-32 max-md:px-6 max-md:pt-10">
      {back && <div className="mb-6 text-label-1">{back}</div>}
      {/* Page-wide choices sit on the title's line, at the right; they go under the title when there is no room. */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-6">
        <h1 className="font-display text-heading-1">{title}</h1>
        {actions}
      </div>
      {children}
    </main>
  );
}
