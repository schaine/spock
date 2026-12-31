# Spock

Spock is a macroeconomic intelligence platform. It follows official indicators for the United States, France and the European Union and arranges them so that early signs of AI-driven disruption show up without noise. Its character is **analytical rigour with quiet confidence**: hard numbers from official sources, never alarming, always precise.

Two public screens: the **Insights dashboard** (main; nine Watched relationships in four sections) and the **Data dashboard** (secondary; 26 Indicators by family). One private screen lets the Owner write Notes.

## Building Spock with this system (Claude Code)

Stack: React 19 + TanStack Start, Tailwind CSS 4, shadcn/ui (fully restyled, same component API), TanStack React Charts.

1. The web app's CSS entry file (`web/src/styles/app.css`) imports `code/app.css` right after `@import "tailwindcss";`, so there is one copy only. It holds the Tailwind 4 `@theme` tokens, the shadcn/ui `:root` slots and the `@theme inline` mapping. It is the code twin of `tokens.json`; change both together.
2. The fonts load from Google Fonts in the root route's `<head>` (`web/src/routes/__root.tsx`): Newsreader (optical size, 600) and Urbanist (400, 500 and 600). There are no font files to ship.
3. Install shadcn/ui components as usual, then restyle them with the classes in each component's guidelines (`components/<Name>/README.md`). Keep shadcn's props and slot names; do not invent a new API.
4. Never write a hex value in a component. Use the Tailwind classes the tokens generate: `bg-background`, `bg-card`, `bg-chip`, `text-muted-foreground`, `bg-accent`, `text-tertiary-ink`, `font-display text-heading-2`, `text-label-2`, `rounded-lg`, `shadow-card`, `shadow-overlay`.
5. Charts read `--color-series-us|fr|eu|highlight`, `--color-heat-1…5` and `--color-episode` from CSS (`getComputedStyle(document.documentElement)`), so a token change restyles them. Rules in `data-visualisation.md`.

The previews in this system are plain HTML renderings for reference. Build the real components from shadcn/ui.

## Content fundamentals

- **Factual, not alarming.** An Unusual value, a Divergence or a Pattern is stated in one factual sentence, never an interpretation: what moved, by how much, over what period, compared with what. "Youth unemployment in France rose [X.X] points in 3 months while the overall rate held at [X.X]%." Not "Warning: young workers hit hard".
- **Questions as titles.** Each Watched relationship is a plain-language question: "Are workers getting their share of AI's gains?" Sections too: "Is AI arriving?", "Is AI replacing work?", "Who gets the gains?", "Are households and firms paying the price?"
- **Glossary words, exactly, capitalised:** Indicator, Unusual value, Divergence, Pattern, Watched relationship, Note, Owner, Visitor, Insights dashboard, Data dashboard, Region.
- **Frequencies:** Monthly · Quarterly · Yearly, capitalised, separated by middle dots, in `label-2`.
- **Sources live on the Sources page,** not under charts: cards carry no "Source", "Computed by Spock" or "Data coverage" line (spec #71, grill decision). The Sources page says where each Series comes from, which values Spock computes, and what coverage is missing.
- **Missing data is labelled, not hidden:** "No data for FR" on the card; the reason on the Sources page.
- **FRED attribution** sits at the top of the Sources page, with a link to FRED's terms of use and to Spock's Terms page: "This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis." No page has a footer or a FRED line at the bottom (Owner, 2026-12-01).
- **Other Publishers' required credits** sit in their Indicator's section of the Sources page, word for word, with links to the Publisher's page and terms: the New York Fed's credit and disclaimer in "Consumer confidence and unemployment fears" (issue #31).
- Interpretation belongs only in a Note, written by the Owner.

## Visual foundations

**Colour.** Cool and almost colourless. The neutrals follow the Owner's reference dashboard step for step in lightness, but share the cyan's hue (195°), so the accent belongs to the palette instead of fighting it. A cool off-white page (`light-grey`, #F2F7F7 from the Figma brand page) holds near-white cards (`paper`); the greys do the rest: `soft-grey` for row pills and segmented tracks, `chip` for filter chips and Region tags, `hairline` for outlines, `silver` for light chart fills, `grey` for muted text, `dark-grey` and `black` (#121717) for ink. `tertiary` (#17E5E5) is the only hue in the interface, apart from the three kind colours below, and is spent sparingly: the one value a chart puts forward and a live marker. It is a **fill only** (1.5:1 on paper): cyan text, links and the focus ring use `tertiary-ink` (#0B7A7A, 5.1:1).

Two semantic colours, never decoration: `danger` (#CA2347, with `danger-hover`, `danger-subtle`, `danger-foreground`) for destructive actions only; `warning` (#DE9866), a fill that always carries `warning-foreground` (black) text, since white on it is 2.4:1. Neither appears in charts or detection banners; form errors stay black and factual.

Three **kind colours** mark the kind of a detection: one for Unusual value, one for Divergence, one for Pattern (Owner, 2026-12-10, grill #60). Calm, none red, orange or yellow; used only as a small marker, on the Detection banner for an Unusual value and in the Status grid for a Divergence or a Pattern, never in charts and never as the only clue, since the words always name the kind. They are `kind-divergence` (light blue, #288DD4, a square), `kind-pattern` (green, #226929, a circle) and `kind-unusual-value` (dark plum, #612665, a diamond), chosen by the Owner on 2026-12-25 (issue #153). Their lightness differs on purpose, and each has its own shape: a first set of the same lightness was refused because colour-blind Visitors could not tell it apart (Owner, 2026-12-25). Light theme only for the first build.

**Type.** The sizes follow a known typescale, the **Minor Third**, from a 16 px base: each step is 1.2 times the one below (Owner, 2026-12-31). Five sizes, the same on a computer and on a phone; never write another one.

| Style | Size | Weight | Used for |
| --- | --- | --- | --- |
| `heading-1` | 23.04 px | Newsreader 600 | Page title, one per page, the largest text |
| `heading-2` | 19.2 px | Newsreader 600 | Section titles, "What's open now?", Core family names |
| `metric` | 19.2 px | Newsreader 600 | Latest values on tiles, numbers only |
| `heading-3` | 16 px | Urbanist 600 | Card titles, "i" panel titles, "Over time" |
| `body` | 16 px | Urbanist 400 | The default: summaries, Notes, sentences, form fields; 500 for the questions in the Status grid and a detection's sentence |
| `label-1` | 13.33 px | Urbanist 500 | Links, buttons, navigation, chips, statuses, tooltips, section numbers, names on a chart |
| `label-2` | 11.11 px | Urbanist 500 | Captions only: axis labels, units, dates, column headers |

Newsreader (display) speaks for the page, its sections and the numbers, like a financial paper; Urbanist (UI) says everything else, card questions included, so a card never competes with its section. The sizes are close together, so the change of font does part of the work: do not set a card title in Newsreader. **Links** are Urbanist in `label-1` (13.33 px, 500) and `tertiary-ink`, underlined on hover and focus when they stand alone, and always when they sit inside other text, thicker on hover: there, their colour alone is too close to the grey around it for a colour-blind Visitor (Owner, 2026-12-29); inside smaller text (a caption in `label-2`) they take that text's size. Breadcrumbs always use the link style, never a heading size, even where they stand for the page title (Owner, 2026-12-11).

**Cards.** Everything sits in cards: `paper`, `radius-lg` (24 px), `shadow-card` (an opaque 1 px outline, a tight contact shadow and a short drop below, nothing above), padding 28 px (`p-7`). No borders between header, chart and footer: space separates them. Inside cards, dividers are dashed `hairline`. Inner blocks (banners, inputs, empty states) use `radius-md` (12 px); chips, row pills and segmented controls are fully rounded.

**Space and layout.** 8-point grid on Tailwind's 4 px unit. Cards sit 16–24 px apart on the page background in a 12-column fluid grid (24 px gutters, 48 px side margins, content up to 1440 px); they span 4, 6 or 12 columns. Under 1024 px 6-column cards go full width; on the Data dashboard, under 1280 px, so the Region tiles keep room for their one-line descriptions (Owner, 2026-12-14); under 768 px margins drop to 24 px. Sections are 64 px apart and open with a Section header on a `hairline` rule. Pages keep 128 px free at the bottom for the floating dock.

**Navigation.** A floating pill dock at the bottom centre (see Navigation dock), not a top bar. It holds the pages (Insights, Data, Sources), never the period: Region and period sit side by side at the top of the Data dashboard, on the line of the "Data" title, at the right (under the title on a phone; Owner, 2026-12-06). On the Insights dashboard they sit the same way on the line of the "Over time" heading, under the Status grid, so they do not seem to filter it (ADR 0009).

**Controls.** Every button is the **cta** component: 32 px, `radius-button`, four types, pressed shrinks to 90%. Switches between two to four options are Segmented controls (the five Core family tabs too, scrolling sideways on a phone); filters are chips. Inputs are 40 px, white, `radius-md`. Focus ring 2 px `ring` (tertiary-ink), offset 2 px (inside the option in a track that scrolls).

**Charts.** Monochrome: black, grey and silver, dashed gridlines, pale episode bands. Cyan only for the one value put forward. Details in `data-visualisation.md`.

## Polish

Small details that hold on every screen (Owner, 2026-12-11, issue #160). The global part is in `code/app.css`.

1. **Tabular numbers.** The metric text style (`text-metric`) carries `tabular-nums`: digits of one width, so a value does not jiggle when it changes. They are in Newsreader, which has such digits. **Urbanist has none**, so its numbers (axis labels, tooltips, Status grid, dates) keep their natural widths; do not add `tabular-nums` to them, it would do nothing.
2. **Text wrapping.** Headings break evenly (`text-wrap: balance` on `h1` to `h6`; `text-balance` on a question that is not a heading, as in the Status grid). Paragraphs avoid a lone last word (`text-wrap: pretty` on `p`; `text-pretty` on prose in another element). Never on metric values.
3. **Hit areas.** Every control answers over at least 40 × 40 px, 44 × 44 px on a phone where the layout allows. When it looks smaller, add `relative hit-area`: an invisible area around it, `--hit-area` wide and high. Nothing around the control may cut what overflows it (`overflow-hidden`, `overflow-x-auto`). Two hit areas never overlap: leave 8 px between two 32 px buttons (`gap-2`); in a card's header on a phone, where the title needs the room, 4 px (`gap-1`), each hit area leaning 4 px away from the other button. Three exceptions: a link inside a sentence keeps its line's height; Break ticks close together share the room between them; a name in a Pattern's grid answers over its row and the gap beside it only (36 px, 32 px on a phone), so the grid keeps its spacing (Owner, 2026-12-29).
4. **States are not optional.** Every control has default, hover, pressed and focus, and disabled where it can be disabled. On a grey or white fill, hover is one step darker and pressed one more (`muted`, `chip`, `hairline`); a chip and a tile fade to 70% while pressed (a hidden tile, from 55% to 40%); a link is underlined on hover (inside other text it already is: its underline thickens) and turns `foreground` while pressed (`muted-foreground` where it is black already). Every block that shows data has a loading state (Loading skeleton), an empty one ("No data for FR") and an error one ("Couldn't load [what]" with a secondary cta "Reload data").
5. **Reduced motion.** When the device asks for it (`prefers-reduced-motion: reduce`), `code/app.css` stops every animation and transition. A change of size or place on press is written with `motion-safe:`, as the cta's 90%, so it does not happen at all. Colour and opacity may still change, at once.

## Iconography

Almost none. Spock speaks in numbers and words. Icons come from Phosphor (`@phosphor-icons/react`), always `currentColor` so they match their label: bold 14 px in a cta (default `ArrowClockwise`, swappable, can be hidden); bold 20 px in the navigation dock (`Lightbulb` Insights, `Table` Data, `BookOpenText` Sources, `Notepad` Notes). No emoji, no warning icons, and the detection banner never carries an icon. No logo file yet: the wordmark is "Spock" set in Newsreader 600 at `heading-2` size. The navigation dock does not carry it.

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
| Tooltip (see Chart card, Region tiles) | `Tooltip` | Data display |
| Historical episode band | chart layer | Data display |
| Navigation dock | `NavigationMenu` | Navigation |
| Section header | custom | Navigation |
| Segmented control | `ToggleGroup` / `Tabs` | Navigation |
| Breakdown dropdown (see Chart card, Large view) | `Select` | Navigation |
| Breadcrumbs (see Chart card, Large view) | `Breadcrumb` | Navigation |
| cta | `Button` | Actions |
| Note composer | `Card` + `Textarea` | Note |
| Note card | `Card` | Note |
| Login form | `Form` + `Input` + `Button` | Forms and feedback |
| Empty state | custom | Forms and feedback |
| Loading skeleton | `Skeleton` | Forms and feedback |

## Sources

- Figma `RMfWqX2QRar4hRMv9ymVWO` (spock), page `brand`: sections `colors` and `typescale`. Spacing, radius, shadow, the derived colours and the cta palette were added here. Restyled on 2026-11-30 after the Owner's reference dashboard (cards, chips, monochrome charts, floating dock). Its warm greys clashed with the cyan, so the neutrals were rebuilt at its lightness steps on the cyan's hue; #F2F7F7 (light-grey) is unchanged from Figma. The Figma gradient (`bg-gradient`) is no longer used.
- Repository `schaine/spock`: `GLOSSARY.md`, `docs/adr/0002–0004`, `docs/research/starter-indicators.md`.
