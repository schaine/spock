// The Detection banner (design-system/components/FlagBanner, issue #199): a quiet strip above an Indicator's chart
// while an Unusual value is Open in a Region shown. It opens the factual sentences, so the card never changes height.
import { DetailsPanel } from "@/components/info-panel";
import type { RegionChoice } from "@/lib/indicator-data";
import type { UnusualValue } from "@/lib/unusual-values";

const WORDS = "Unusual value detected";
const placeOf = ({ region }: UnusualValue) => region ?? "Worldwide";

export function DetectionBanner({ unusualValues, regionChoice }: { unusualValues: UnusualValue[]; regionChoice: RegionChoice }) {
  if (unusualValues.length === 0) return null;
  // With one Region chosen, the page already names it.
  const places = unusualValues.filter((v) => v.region !== regionChoice).map(placeOf);
  return (
    <DetailsPanel
      title={WORDS}
      align="start"
      trigger={
        <button
          type="button"
          className="flex w-full shrink-0 cursor-pointer items-baseline gap-3 rounded-md bg-background px-4 py-3 text-left text-label-2 text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {/* A diamond: each kind has its own shape, so it stands apart without its colour. */}
          <span aria-hidden="true" className="size-2.5 shrink-0 rotate-45 rounded-[1px] bg-kind-unusual-value max-md:size-2" />
          <span>{places.length > 0 ? `${WORDS} · ${places.join(", ")}` : WORDS}</span>
        </button>
      }
    >
      <ul className="flex flex-col gap-5">
        {unusualValues.map((value) => (
          <li key={placeOf(value)} className="flex flex-col gap-2">
            <p className="text-label-2">
              {placeOf(value)} <span className="text-muted-foreground">· since {value.opened}</span>
            </p>
            <p className="text-label-1 leading-[1.3]">{value.sentence}</p>
            {value.foundLabel && <p className="text-label-2 text-muted-foreground">{value.foundLabel}</p>}
          </li>
        ))}
      </ul>
    </DetailsPanel>
  );
}
