# Historical episode band

A shaded vertical region inside a chart marking a named historical episode.

**Base:** a chart layer, not a UI component. With TanStack React Charts, draw it as a background rect per episode in the chart's SVG, under the series and the gridlines.

**Episodes:** Internet wave 1995–2005 · Global financial crisis 2008–2010 · Covid shock 2020–2021.

**Style:** fill `--color-episode` (chip grey at 55%), no stroke; label at the top-left of the band in `text-label-2`, `muted-foreground` ("GFC", "Covid" when narrow). Shown in every chart whose series reaches the episode.
