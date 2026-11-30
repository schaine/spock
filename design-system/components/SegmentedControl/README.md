# Segmented control

A pill of two to four options, like the inspiration's "Visitors · Purchases · Revenue": switches Region or measure inside a card.

**Base:** shadcn `ToggleGroup` (type="single") for filters, or `Tabs` (`TabsList`, `TabsTrigger`) when it swaps content.

**Style:** track `inline-flex p-[3px] gap-0.5 rounded-full bg-muted`; option `h-[30px] px-3.5 rounded-full text-[15px] font-medium text-foreground`; selected `bg-white shadow-tab`. Focus ring 2 px `ring`, offset 2 px.

**Uses:** Region (US · FR · EU) on a Watched relationship panel; measure (Level · 12-month change · Index 100) on a Chart card.
