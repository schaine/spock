# Spock

Spock is a macroeconomic intelligence platform. It follows official indicators for the United States, France and the European Union and arranges them so that early signs of AI-driven disruption show up without noise. Its character is **analytical rigour with quiet confidence**: hard numbers from official sources, never alarming, always precise.

Two public screens: the **Signals dashboard** (main; nine Watched relationships in four sections) and the **Data dashboard** (secondary; 26 Indicators by family). One private screen lets the Owner write Insights.

## Building Spock with this system (Claude Code)

Stack: React 19 + TanStack Start, Tailwind CSS 4, shadcn/ui (fully restyled, same component API), TanStack React Charts.

1. The web app's CSS entry file (`web/src/styles/app.css`) imports `code/app.css` right after `@import "tailwindcss";`, so there is one copy only. It holds the Tailwind 4 `@theme` tokens, the shadcn/ui `:root` slots and the `@theme inline` mapping. It is the code twin of `tokens.json`; change both together.
2. The fonts load from Google Fonts in the root route's `<head>` (`web/src/routes/__root.tsx`): Newsreader (optical size, 400 and 600) and Urbanist (300, 500 and 600). There are no font files to ship.
3. Install shadcn/ui components as usual, then restyle them with the classes in each component's guidelines (`components/<Name>/README.md`). Keep shadcn's props and slot names; do not invent a new API.
4. Never write a hex value in a component. Use the Tailwind classes the tokens generate: `bg-background`, `bg-card`, `bg-chip`, `text-muted-foreground`, `bg-accent`, `text-tertiary-ink`, `font-display text-heading-2`, `text-label-2`, `rounded-lg`, `shadow-card`, `shadow-overlay`.
5. Charts read `--color-series-us|fr|eu|highlight`, `--color-heat-1…5` and `--color-episode` from CSS (`getComputedStyle(document.documentElement)`), so a token change restyles them. Rules in `data-visualisation.md`.

The previews in this system are plain HTML renderings for reference. Build the real components from shadcn/ui.

## Content fundamentals

- **Factual, not alarming.** An Unusual value, a Divergence or a Pattern is stated in one factual sentence, never an interpretation: what moved, by how much, over what period, compared with what. "Youth unemployment in France rose [X.X] points in 3 months while the overall rate held at [X.X]%." Not "Warning: young workers hit hard".
- **Questions as titles.** Each Watched relationship is a plain-language question: "Are workers getting their share of AI's gains?" Sections too: "Is AI arriving?", "Is AI replacing work?", "Who gets the gains?", "Are households and firms paying the price?"
- **Glossary words, exactly, capitalised:** Indicator, Unusual value, Divergence, Pattern, Watched relationship, Insight, Owner, Visitor, Signals dashboard, Data dashboard, Region.
- **Frequencies:** Monthly · Quarterly · Yearly, capitalised, separated by middle dots, in `label-2`.
- **Sources live on the Sources page,** not under charts: cards carry no "Source", "Computed by Spock" or "Data coverage" line (spec #71, grill decision). The Sources page says where each Series comes from, which values Spock computes, and what coverage is missing.
- **Missing data is labelled, not hidden:** "No data for FR" on the card; the reason on the Sources page.
- **FRED attribution** sits at the top of the Sources page, with a link to FRED's terms of use and to Spock's Terms page: "This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis." No page has a footer or a FRED line at the bottom (Owner, 2026-12-01).
- **Other Publishers' required credits** sit in their Indicator's section of the Sources page, word for word, with links to the Publisher's page and terms: the New York Fed's credit and disclaimer in "Consumer confidence and unemployment fears" (issue #31).
- Interpretation belongs only in an Insight, written by the Owner.

## Visual foundations

**Colour.** Cool and almost colourless. The neutrals follow the Owner's reference dashboard step for step in lightness, but share the cyan's hue (195°), so the accent belongs to the palette instead of fighting it. A cool off-white page (`light-grey`, #F2F7F7 from the Figma brand page) holds near-white cards (`paper`); the greys do the rest: `soft-grey` for row pills and segmented tracks, `chip` for filter chips and Region tags, `hairline` for outlines, `silver` for light chart fills, `grey` for muted text, `dark-grey` and `black` (#121717) for ink. `tertiary` (#17E5E5) is the only hue in the interface, apart from the three kind colours below, and is spent sparingly: the one value a chart puts forward, a live marker. It is a **fill only** (1.5:1 on paper): cyan text, links and the focus ring use `tertiary-ink` (#0B7A7A, 5.1:1).

Two semantic colours, never decoration: `danger` (#CA2347, with `danger-hover`, `danger-subtle`, `danger-foreground`) for destructive actions only; `warning` (#DE9866), a fill that always carries `warning-foreground` (black) text, since white on it is 2.4:1. Neither appears in charts or detection banners; form errors stay black and factual.

Three **kind colours** mark the kind of a detection: one for Unusual value, one for Divergence, one for Pattern (Owner, 2026-12-10, grill #60). Calm, of the same lightness, none red, orange or yellow; used only as a small marker on the Detection banner and in the Status grid, never in charts and never as the only clue, since the words always name the kind. Not chosen yet: the ticket that builds the banner proposes them in `tokens.json` and `code/app.css` for the Owner to approve in its pull request. Light theme only for the first build.

**Type.** Newsreader (display) speaks for the numbers and the questions, like a financial paper; Urbanist (UI) runs the interface and stays out of the way. Newsreader tracks −2%, Urbanist −1%. Headings and labels sit at line-height 1; prose at 1.35. Metric values always use Newsreader 600 (`metric-0`, `metric-1`, `metric-2`).

**Cards.** Everything sits in cards: `paper`, `radius-lg` (24 px), `shadow-card` (an opaque 1 px outline, a tight contact shadow and a short drop below, nothing above), padding 28 px (`p-7`). No borders between header, chart and footer: space separates them. Inside cards, dividers are dashed `hairline`. Inner blocks (banners, inputs, empty states) use `radius-md` (12 px); chips, row pills and segmented controls are fully rounded.

**Space and layout.** 8-point grid on Tailwind's 4 px unit. Cards sit 16–24 px apart on the page background in a 12-column fluid grid (24 px gutters, 48 px side margins, content up to 1440 px); they span 4, 6 or 12 columns. Under 1024 px 6-column cards go full width; under 768 px margins drop to 24 px. Sections are 64 px apart and open with a Section header on a `hairline` rule. Pages keep 128 px free at the bottom for the floating dock.

**Navigation.** A floating pill dock at the bottom centre (see Navigation dock), not a top bar. It holds the pages (Signals, Data, Sources), never the period: Region and period sit side by side at the top of the Data dashboard, on the line of the "Data" title, at the right (under the title on a phone; Owner, 2026-12-06). On the Signals dashboard they sit the same way on the line of the "Over time" heading, under the Status grid, so they do not seem to filter it (ADR 0009).

**Controls.** Every button is the **cta** component: 32 px, `radius-button`, four types, pressed shrinks to 90%. Switches between two to four options are Segmented controls (the five Core family tabs too, scrolling sideways on a phone); filters are chips. Inputs are 40 px, white, `radius-md`. Focus ring 2 px `ring` (tertiary-ink), offset 2 px (inside the option in a track that scrolls).

**Charts.** Monochrome: black, grey and silver, dashed gridlines, pale episode bands. Cyan only for the one value put forward. Details in `data-visualisation.md`.

## Polish

Small details, right on every screen (issue #160). `code/app.css` carries the global part, so most of it needs no class.

- **Tabular numbers.** A number that changes or sits in a column uses fixed-width digits (`tabular-nums`, `font-variant-numeric: tabular-nums`), so it does not jiggle when it changes. The metric text styles (`metric-0`, `metric-1`, `metric-2`) carry it. Newsreader has fixed-width digits; **Urbanist has none** (no `tnum` feature), so numbers set in Urbanist stay as they are: chart axis labels and tooltips, dates in lists, periods and changes in `label-2`, and the Ranked list and Status grid values while their guidelines set them in Urbanist. Do not add `tabular-nums` to them: it does nothing.
- **Text wrapping.** Headings and Watched relationship questions break into lines of even length (`text-wrap: balance`, carried by `heading-1`, `heading-2`, `heading-3`). Prose avoids a lone last word (`text-wrap: pretty`, carried by `p-xl` and `p-md`); add `text-pretty` to a one-line factual sentence set in a label style ("Couldn't load this chart", "No data for FR"). Never on metric values.
- **Hit areas.** Every control can be clicked or tapped over at least 40 × 40 px, 44 × 44 on a phone, without changing how it looks. Add `hit-area relative` (or `hit-area` on a control already `absolute`) to a control smaller than that: an invisible, square area centred on it (a click outside a rounded corner would miss). A control with a hit area must not clip its overflow (`overflow-hidden`), and neither may the box around it: a row that scrolls leaves room above and below its options (Segmented control). Two hit areas never overlap: two 32 px buttons sit 8 px apart (12 px on a phone), rows of links 28 px apart when they wrap. A link inside a sentence keeps the sentence's line, as WCAG allows; a link on its own gets the hit area. Break ticks on a chart get 40 × 40 px, or the space up to halfway to a closer tick.
- **States are not optional.** Every interactive element has default, hover, pressed, focus and, where it can be disabled, disabled; each component's guidelines say how they look. Every block that shows data has a loading (Loading skeleton), an empty ("No data for FR", Empty state) and an error state ("Couldn't load this chart" with a "Reload data" cta).
- **Reduced motion.** When the device asks to reduce motion (`prefers-reduced-motion: reduce`), nothing slides, grows or shrinks: the cta's press scale, sliding sheets and popovers, chart animations. Colour and opacity still change, but at once, with no fade (`data-visualisation.md`, Reduced motion). Components say `motion-reduce:` where they move (`motion-reduce:transition-none`, `motion-reduce:enabled:active:scale-100`); `code/app.css` stops any movement they miss.

## Iconography

Almost none. Spock speaks in numbers and words. Icons come from Phosphor (`@phosphor-icons/react`), always `currentColor` so they match their label: bold 14 px in a cta (default `ArrowClockwise`, swappable, can be hidden); bold 20 px in the navigation dock (`Pulse` Signals, `Table` Data, `BookOpenText` Sources, `Notepad` Insights). No emoji, no warning icons, and the detection banner never carries an icon. No logo file yet: the wordmark is "Spock" set in Newsreader 600 at `heading-2` size. The navigation dock does not carry it.

## Components

| Component | shadcn base | Group |
| --- | --- | --- |
| Chart card | `Card` | Data display |
| Metric tile | `Card` | Data display |
| Watched relationship panel | `Card` + `DropdownMenu` | Data display |
| Detection banner (folder `FlagBanner`) | custom | Data display |
| Status grid | custom | Data display |
| Region tag | `Badge` / `Toggle` (chip) | Data display |
| Ranked list | custom | Data display |
| Data-coverage notice | custom inline | Data display |
| Historical episode band | chart layer | Data display |
| Navigation dock | `NavigationMenu` | Navigation |
| Section header | custom | Navigation |
| Segmented control | `ToggleGroup` / `Tabs` | Navigation |
| cta | `Button` | Actions |
| Insight composer | `Card` + `Textarea` | Insight |
| Insight card | `Card` | Insight |
| Login form | `Form` + `Input` + `Button` | Forms and feedback |
| Empty state | custom | Forms and feedback |
| Loading skeleton | `Skeleton` | Forms and feedback |

## Sources

- Figma `RMfWqX2QRar4hRMv9ymVWO` (spock), page `brand`: sections `colors` and `typescale`. Spacing, radius, shadow, the derived colours and the cta palette were added here. Restyled on 2026-11-30 after the Owner's reference dashboard (cards, chips, monochrome charts, floating dock). Its warm greys clashed with the cyan, so the neutrals were rebuilt at its lightness steps on the cyan's hue; #F2F7F7 (light-grey) is unchanged from Figma. The Figma gradient (`bg-gradient`) is no longer used.
- Repository `schaine/spock`: `GLOSSARY.md`, `docs/adr/0002–0004`, `docs/research/starter-indicators.md`.
