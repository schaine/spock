# Insight composer

Where the Owner writes an interpretation of an Unusual value, a Divergence or a Pattern. Private: never rendered for Visitors.

**Base:** shadcn `Card` + `Textarea` + `Label` + cta, `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7`.

**Anatomy:** linked Watched relationship or Indicator as a heading in `font-display text-heading-3 text-foreground`; today's date filled in automatically, `text-label-2 text-muted-foreground`; label "Your Insight"; plain-text `Textarea` (`bg-white rounded-md shadow-[inset_0_0_0_1px_var(--color-input)] text-p-md`, 5 rows, resizes vertically; no rich text); actions right-aligned: secondary cta Cancel (`showIcon={false}`), primary cta Save Insight.
