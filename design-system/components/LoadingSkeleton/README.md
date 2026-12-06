# Loading skeleton

A placeholder in the shape of a Chart card while its data loads.

**Base:** shadcn `Skeleton`, restyled `bg-muted`, inside a `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline) with the Chart card's padding (pulse allowed, subtle; respect `prefers-reduced-motion`).

**Shape:** title bar 60% × 22 px (`rounded-sm`); three 52 × 28 px `rounded-full` chips; the chart area filling the rest (`rounded-md`). The same height as the loaded card. No source line: cards have none.
