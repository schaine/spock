# Ranked list

Rows ranked by value, each with a pill-shaped bar behind it proportional to its value, like the inspiration's "Active pages" list.

**Base:** custom, inside a `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline).

**Style:** `ol` of rows `relative flex justify-between items-center h-10 px-3.5`; the bar `absolute inset-y-0 left-0 rounded-full bg-muted`, width = value ÷ largest value; label `text-p-md` weight 400 in `foreground`; value `text-label-1 text-muted-foreground`. Rows 6 px apart. A small bar keeps its rounded ends (min width 40 px).

**Uses:** Data dashboard summaries such as "Largest 12-month moves" or Regions ranked on one Indicator. Values carry their unit; the order is the message, so sort descending.
