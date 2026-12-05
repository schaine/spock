# Data-coverage notice

A labelled line that names missing or limited data plainly. It is never drawn under a chart: cards and panels carry no "Source", "Computed by Spock" or "Data coverage" line (spec #71, grill decision). It belongs on the Sources page, in an Indicator's section, for its known gaps.

**Base:** custom inline. `flex items-baseline gap-3`: "Data coverage" in `text-label-2 text-foreground`, then the limitation in `text-label-2 text-muted-foreground`, Region first, parts separated by " · ". Several notices are separated by a dashed `hairline` rule.

**Rules:** missing data is labelled, never hidden. One line per Region affected. On a card, a Region with no data reads "No data for FR"; the reason is on the Sources page.
