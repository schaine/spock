# Navigation dock

The floating pill at the bottom centre of every page: the pages (the dashboards and Sources), and for the Owner, Notes and the account. No period selector: Region and period sit at the top of the Data dashboard.

**Base:** shadcn `NavigationMenu` (`NavigationMenuList`, `NavigationMenuItem`, `NavigationMenuLink`), in `web/src/components/ui/navigation-menu.tsx`.

**Placement:** `fixed bottom-6 left-1/2 -translate-x-1/2 z-50` (`dock-offset` 24 px). Pages get `pb-32` so the last card is never hidden behind it.

**Style:** `inline-flex items-center gap-1.5 h-15 px-2.5 rounded-full bg-card shadow-overlay`.

- No wordmark: the dock holds only the pages (Owner, 2026-12-02).
- Items: Phosphor bold icon 20 px (`weight="bold"`) + label, `h-11 px-3.5 rounded-full text-label-1 text-muted-foreground hover:bg-muted hover:text-foreground`; current page `bg-muted text-foreground` with `aria-current="page"`. Insights = `Lightbulb`, Data = `Table`, Sources = `BookOpenText`, Notes = `Notepad`.
- Groups separated by `w-px h-6 bg-hairline`.
- Owner only: a 44 px `rounded-full bg-black text-white` avatar with initials, `aria-label="Account"`.

**Visitor vs Owner:** Visitors see Insights, Data and Sources (Insights joins when its dashboard is built, #60). The login is never linked for Visitors; the Owner reaches it by URL.

**Under 640 px:** labels hide, icons stay (each with `aria-label`); the dock keeps its own width, centred.

**Hit area** (README, Polish): each item is at least 44 × 44 px (`relative hit-area` fills its round corners). **Pressed:** `active:bg-chip`.
