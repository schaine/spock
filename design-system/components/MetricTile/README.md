# Metric tile

At-a-glance values for the Data dashboard: label, value, change and a six-bar sparkline. Several metrics share one card, like the inspiration's "Pageviews · Bounce rate · Avg. time" row.

**Base:** shadcn `Card`, `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7 grid grid-cols-3 gap-6` (two per row under 768 px). A single metric can sit alone in a 4-column card.

**Anatomy:** label `text-label-2 text-muted-foreground` ("Household saving rate · FR"); value `font-display text-metric-1` with the change beside it in `text-label-2 text-muted-foreground`; sparkline of the last six periods as 14 px bars, `silver` with the latest in `black`; frequency in `text-label-2 text-muted-foreground`.

**Rules:** changes carry their unit (pt, %, M) and are never coloured good or bad.
