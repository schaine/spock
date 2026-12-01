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

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-tertiary-ink underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {children}
    </a>
  );
}
