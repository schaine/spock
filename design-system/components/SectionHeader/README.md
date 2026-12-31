# Section header

The title row that opens each Insights dashboard section: number, question, one-line summary.

**Base:** custom. `grid grid-cols-[64px_1fr] items-baseline gap-6 pt-7 border-t border-hairline` (one column under 900 px), sitting on the page background between card groups.

**Anatomy:** two-digit number `text-label-1 text-muted-foreground`, on the question's baseline; the question as an `h2` in `font-display text-heading-2`; the summary in `text-body text-muted-foreground`, 640 px wide at most (`max-w-160`).

**Sections:** 01 Is AI arriving? · 02 Is AI replacing work? · 03 Who gets the gains? · 04 Are households and firms paying the price? Sections are 64 px apart (`gap-16`).
