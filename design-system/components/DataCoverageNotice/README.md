# Data-coverage notice

A labelled line under a chart that names missing or limited data plainly.

**Base:** custom inline. `flex items-baseline gap-3`: "Data coverage" in `text-label-2 text-foreground`, then the limitation in `text-label-2 text-muted-foreground`, Region first, parts separated by " · ". Several notices are separated by a dashed `hairline` rule.

**Rules:** missing data is labelled, never hidden. One line per Region affected. Use "Computed by Spock" when Spock derives the series.
