import type { ReactNode } from "react";

/** Page frame: content up to 1440 px, 48 px side margins (24 px on phones), room at the bottom for the dock. */
export function Page({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-content px-12 pt-16 pb-32 max-md:px-6 max-md:pt-10">
      <h1 className="font-display text-heading-1">{title}</h1>
      {children}
    </main>
  );
}
