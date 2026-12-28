// The Measure switch of a Chart card (issue #134; ADR 0008; design-system/components/ChartCard): Level, 12-month
// change or Index 100, as a Segmented control.
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { isMeasure, type Measure } from "@/lib/measures";

export function MeasureSwitch({
  offered,
  measure,
  onChoose,
}: {
  /** The Measures this chart offers, in order; with none, there is no switch. */
  offered: Measure[];
  measure: Measure;
  onChoose: (measure: Measure) => void;
}) {
  if (offered.length === 0) return null;
  return (
    <ToggleGroup
      type="single"
      aria-label="Measure"
      value={measure}
      // Choosing the selected option again keeps it: a choice is never empty.
      onValueChange={(value: string) => isMeasure(value) && onChoose(value)}
      className="shrink-0"
    >
      {offered.map((option) => (
        // Narrower on a phone, so the three options fit a 375 px screen without scrolling.
        <ToggleGroupItem key={option} value={option} className="max-md:px-2.5">
          {option}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
