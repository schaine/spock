import { Link, type LinkComponentProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Links in text: tertiary-ink, underlined on hover and focus (design system).
const TEXT_LINK = "text-tertiary-ink underline-offset-4 hover:underline active:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

// A link on its own line, not inside a sentence, gets a control's 40 px hit area (README, Polish).
// A link inside a sentence keeps the sentence's line, as WCAG allows.
const STANDALONE = "hit-area relative";

interface LinkStyle {
  /** The link stands on its own (a row of links), not inside a sentence. */
  standalone?: boolean;
}

/** A link to another site. */
export function ExternalLink({ href, standalone, children }: { href: string; children: ReactNode } & LinkStyle) {
  return (
    <a href={href} className={cn(TEXT_LINK, standalone && STANDALONE)}>
      {children}
    </a>
  );
}

/** A link to a page of Spock. */
export function PageLink({ standalone, ...props }: LinkComponentProps & LinkStyle) {
  return <Link {...props} className={cn(TEXT_LINK, standalone && STANDALONE)} />;
}
