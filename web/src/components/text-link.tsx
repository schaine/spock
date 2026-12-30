import { Link, type LinkComponentProps } from "@tanstack/react-router";
import type { ReactNode } from "react";

// A link on its own: tertiary-ink, underlined on hover and focus (design system).
export const TEXT_LINK = "text-tertiary-ink underline-offset-4 hover:underline active:text-foreground focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

// A link on its own is as easy to hit as a button; one inside a sentence is not, or it would cover the lines around it.
// One inside a sentence is always underlined, thicker on hover: its colour is too close to the text's to tell it apart.
const classOf = (alone?: boolean) =>
  alone ? `${TEXT_LINK} relative hit-area inline-block` : `${TEXT_LINK} underline hover:decoration-2`;

/** A link to another site; `alone` when it is not inside a sentence. */
export function ExternalLink({ href, alone, children }: { href: string; alone?: boolean; children: ReactNode }) {
  return (
    <a href={href} className={classOf(alone)}>
      {children}
    </a>
  );
}

/** A link to a page of Spock; `alone` when it is not inside a sentence. */
export function PageLink({ alone, ...props }: LinkComponentProps & { alone?: boolean }) {
  return <Link {...props} className={classOf(alone)} />;
}
