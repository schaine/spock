# Login form

Email and password sign-in for the Owner only. Reached by URL; never linked for Visitors.

**Base:** shadcn `Form` + `Input` + `Label` + cta.

**Style:** `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-8 flex flex-col gap-5 max-w-[400px]`, centred on the light-grey page; title `font-display text-heading-3`; labels `text-label-2`; inputs `h-10 bg-white rounded-md shadow-[inset_0_0_0_1px_var(--color-input)] text-p-md`; primary cta "Sign in", full width.

**Errors:** no red, even though `danger` exists: it is kept for destructive actions. The field outline turns `foreground` (black) and one factual line in `text-label-2` sits under it, linked with `aria-describedby`. Never say which of the two was wrong.
