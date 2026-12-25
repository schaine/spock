// The Status grid at the top of the Signals dashboard, "What's open now?" (design-system/components/StatusGrid,
// ADR 0009, issue #152): for each Watched relationship and each Region, whether a Divergence or a Pattern is Open,
// and if not, why. The three Regions always show, whatever Region the charts below show.
// What is Open carries a marker in its kind's colour (#153); the words always name the kind, so colour is never the only clue.
import { ArrowDown } from "@phosphor-icons/react";
import { useId, useState } from "react";
import { Card } from "@/components/ui/card";
import { Cta } from "@/components/ui/cta";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Region } from "@/lib/indicator-data";
import { useIsPhone } from "@/lib/use-is-phone";
import { REGIONS_IN_SIGNALS_ORDER, SECTIONS, type WatchedRelationship } from "@/lib/watched-relationships";
import {
  checkedDay,
  shortStatusWords,
  statusOf,
  statusWords,
  type WatchedRelationshipStatus,
  type WatchedRelationshipStatuses,
} from "@/lib/watched-relationship-statuses";

// The question takes the room left; each Region a fixed share. On a phone, the question goes on its own line above its three cells.
const ROW = "grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,11rem))] items-center gap-x-4 max-md:grid-cols-3 max-md:gap-x-2";

export function StatusGrid({
  relationships,
  statuses,
  onChoose,
}: {
  relationships: WatchedRelationship[];
  statuses: WatchedRelationshipStatuses;
  /** Chooses a Region for the charts and brings a Watched relationship's card into view. */
  onChoose: (relationship: number, region: Region) => void;
}) {
  const titleId = useId();
  const isPhone = useIsPhone();
  // On a phone the cells are too narrow for the full words: a tap opens them, with a way on to the card.
  const [shownCell, setShownCell] = useState<{ relationship: WatchedRelationship; region: Region } | null>(null);
  return (
    <Card className="mt-10 gap-6 max-md:p-5">
      <header className="flex flex-col gap-2">
        <h2 id={titleId} className="font-display text-heading-2">
          What's open now?
        </h2>
        <p className="text-label-2 text-muted-foreground">
          {statuses.checksRanAt ? `Checked ${checkedDay(statuses.checksRanAt)}` : "Not checked yet"}
        </p>
      </header>
      <div role="table" aria-labelledby={titleId} className="flex flex-col">
        <div role="rowgroup">
          <div role="row" className={`${ROW} pb-2`}>
            <span aria-hidden="true" className="max-md:hidden" />
            {REGIONS_IN_SIGNALS_ORDER.map((region) => (
              <span key={region} role="columnheader" className="px-3 text-label-2 text-muted-foreground max-md:px-1">
                {region}
              </span>
            ))}
          </div>
        </div>
        {SECTIONS.map((section) => (
          <div key={section.number} role="rowgroup" className="flex flex-col border-t border-dashed border-hairline pt-4 pb-2">
            <div role="row">
              <span role="cell" aria-colspan={4} className="text-label-2 text-muted-foreground">
                {section.question}
              </span>
            </div>
            {relationships
              .filter((r) => r.section === section.number)
              .map((relationship) => (
                <div key={relationship.number} role="row" className={`${ROW} py-1 max-md:gap-y-1 max-md:pt-3`}>
                  <span role="rowheader" className="text-label-1 max-md:col-span-3">
                    {relationship.question}
                  </span>
                  {REGIONS_IN_SIGNALS_ORDER.map((region) => (
                    <span key={region} role="cell" className="min-w-0">
                      <StatusCell
                        status={statusOf(statuses, relationship.number, region)}
                        onClick={() => (isPhone ? setShownCell({ relationship, region }) : onChoose(relationship.number, region))}
                      />
                    </span>
                  ))}
                </div>
              ))}
          </div>
        ))}
      </div>
      <Sheet open={shownCell !== null} onOpenChange={(open) => !open && setShownCell(null)}>
        {shownCell && (
          <SheetContent side="bottom">
            <SheetTitle>{shownCell.relationship.question}</SheetTitle>
            <SheetDescription asChild>
              <div className="flex flex-col gap-1 text-label-1">
                <span className="text-muted-foreground">{shownCell.region}</span>
                <FullWords status={statusOf(statuses, shownCell.relationship.number, shownCell.region)} />
              </div>
            </SheetDescription>
            <Cta
              variant="secondary"
              icon={ArrowDown}
              className="w-fit"
              onClick={() => {
                setShownCell(null);
                onChoose(shownCell.relationship.number, shownCell.region);
              }}
            >
              Go to its chart for {shownCell.region}
            </Cta>
          </SheetContent>
        )}
      </Sheet>
    </Card>
  );
}

/** One cell: the full words on a computer, short words on a phone; its name is always the full words. */
function StatusCell({ status, onClick }: { status: WatchedRelationshipStatus; onClick: () => void }) {
  const { words, since } = statusWords(status);
  return (
    <button
      type="button"
      aria-label={since ? `${words} ${since}` : words}
      onClick={onClick}
      className={`flex w-full flex-col items-start gap-0.5 rounded-md px-3 py-2 text-left text-label-2 hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-md:px-1 ${status.status === "open" ? "text-foreground" : "text-muted-foreground"}`}
    >
      <span className="whitespace-nowrap md:hidden">
        <KindMarker status={status} />
        {shortStatusWords(status)}
      </span>
      <span className="flex flex-col gap-0.5 max-md:hidden">
        <FullWords status={status} />
      </span>
    </button>
  );
}

// A square and a circle, so the kinds also stand apart without their colours.
const KIND_MARK = { divergence: "rounded-[1px] bg-kind-divergence", pattern: "rounded-full bg-kind-pattern" } as const;

/** A small mark in the kind's colour before the words of what is Open; nothing for a calm status. */
function KindMarker({ status }: { status: WatchedRelationshipStatus }) {
  if (status.status !== "open") return null;
  return <span aria-hidden="true" className={`mr-1.5 inline-block size-2.5 max-md:mr-1 max-md:size-2 ${KIND_MARK[status.kind]}`} />;
}

function FullWords({ status }: { status: WatchedRelationshipStatus }) {
  const { words, since } = statusWords(status);
  return (
    <>
      <span className={status.status === "open" ? "font-medium" : undefined}>
        <KindMarker status={status} />
        {words}
      </span>
      {since && <span className="text-muted-foreground"> {since}</span>}
    </>
  );
}
