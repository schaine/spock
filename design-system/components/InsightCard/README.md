# Insight card

A read-only past Insight: what it is about, the date, and the Owner's prose.

**Base:** shadcn `Card`, `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7`.

**Anatomy:** header row: linked Indicator or Watched relationship in `font-display text-heading-3 text-foreground`, a link underlined on hover and focus (`hover:underline underline-offset-4`), date right-aligned `text-label-2 text-muted-foreground`; prose `text-p-md`; footer "Insight · Owner" in `text-label-2 text-muted-foreground` above a dashed `hairline` rule.
