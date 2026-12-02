import { Link, type LinkComponentProps } from "@tanstack/react-router";
import type { ReactNode } from "react";

// Links in text: tertiary-ink, underlined on hover and focus (design system).
const TEXT_LINK = "text-tertiary-ink underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** A link to another site. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={TEXT_LINK}>
      {children}
    </a>
  );
}

/** A link to a page of Spock. */
export function PageLink(props: LinkComponentProps) {
  return <Link {...props} className={TEXT_LINK} />;
}
