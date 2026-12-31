// The Status grid at the top of the Insights dashboard, "What's open now?" (design-system/components/StatusGrid,
// ADR 0009, issue #152): for each Watched relationship and each Region, whether a Divergence or a Pattern is Open,
// and if not, why. The three Regions always show, whatever Region the charts below show.
// W8, which compares Regions in pairs, and W9, worldwide, have one cell across the three columns (#158).
// An Open Pattern shows its latest Breadth as a level, here and nowhere else (#155).
// What is Open carries a marker in its kind's colour (#153); the words always name the kind, so colour is never the only clue.
import { ArrowDown } from "@phosphor-icons/react";
import { Fragment, useId, useState } from "react";
import { Card } from "@/components/ui/card";
import { Cta } from "@/components/ui/cta";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Region } from "@/lib/indicator-data";
import { useIsPhone } from "@/lib/use-is-phone";
import { isWorldwide, REGIONS_IN_INSIGHTS_ORDER, sameInEveryRegion, SECTIONS, type WatchedRelationship } from "@/lib/watched-relationships";
import {
  type Breadth,
  breadthWords,
  checkedDay,
  shortStatusWords,
  statusesOf,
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
  /** Brings a Watched relationship's card into view, and chooses a Region for the charts unless it is null. */
  onChoose: (relationship: number, region: Region | null) => void;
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
            {REGIONS_IN_INSIGHTS_ORDER.map((region) => (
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
                  <span role="rowheader" className="text-body font-medium text-balance max-md:col-span-3">
                    {relationship.question}
                  </span>
                  {sameInEveryRegion(relationship) ? (
                    <span role="cell" aria-colspan={3} className="col-span-3 min-w-0">
                      <WideStatusCell
                        label={isWorldwide(relationship) ? "Worldwide" : undefined}
                        // The same in every Region.
                        statuses={statusesOf(statuses, relationship.number, "US")}
                        onClick={() => onChoose(relationship.number, null)}
                      />
                    </span>
                  ) : (
                    REGIONS_IN_INSIGHTS_ORDER.map((region) => (
                      <span key={region} role="cell" className="min-w-0">
                        <StatusCell
                          status={statusIn(statuses, relationship, region)}
                          onClick={() => (isPhone ? setShownCell({ relationship, region }) : onChoose(relationship.number, region))}
                        />
                      </span>
                    ))
                  )}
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
                <FullWords status={statusIn(statuses, shownCell.relationship, shownCell.region)} />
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

/** The one status of a Watched relationship that has a cell per Region. */
const statusIn = (statuses: WatchedRelationshipStatuses, relationship: WatchedRelationship, region: Region) =>
  statusesOf(statuses, relationship.number, region)[0];

// At least 36 px high, so with the space between two rows their hit areas never overlap.
const CELL_BUTTON =
  "relative hit-area flex min-h-9 w-full flex-col items-start justify-center gap-0.5 rounded-md px-3 py-2 text-left text-label-1 hover:bg-background active:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-md:px-1";
const inkOf = (status: WatchedRelationshipStatus) => (status.status === "open" ? "text-foreground" : "text-muted-foreground");

/**
 * One cell: the full words on a computer, short words on a phone. Its name is always the full words, and holds the
 * words on screen as they are, so a Visitor who speaks to their device can say what they see.
 */
function StatusCell({ status, onClick }: { status: WatchedRelationshipStatus; onClick: () => void }) {
  const { words, since } = statusWords(status);
  const breadth = breadthOf(status);
  const isPhone = useIsPhone();
  const fullWords = [since ? `${words} ${since}` : words, breadth && breadthWords(breadth)].filter(Boolean).join(", ");
  const shortWords = shortStatusWords(status);
  // "—" is not a word to say, and "Divergence" is already in the full words.
  const namesShortWords = isPhone && shortWords !== "—" && !fullWords.includes(shortWords);
  return (
    <button
      type="button"
      aria-label={namesShortWords ? `${fullWords}, ${shortWords}` : fullWords}
      onClick={onClick}
      className={`${CELL_BUTTON} ${inkOf(status)}`}
    >
      <span className="whitespace-nowrap md:hidden">
        <KindMarker status={status} />
        {shortWords}
      </span>
      <span className="flex flex-col gap-0.5 max-md:hidden">
        <FullWords status={status} />
      </span>
    </button>
  );
}

/**
 * The one cell of a row across the three columns: a line per status, in full words on a phone too, since it has the
 * room. Each part of a line stays whole where it wraps, its dot at the end of the line above.
 */
function WideStatusCell({ label, statuses, onClick }: { label?: string; statuses: WatchedRelationshipStatus[]; onClick: () => void }) {
  const lines = statuses.map((status) => {
    const { words, pair, since } = statusWords(status);
    const parts = [label, words, pair, since].filter((part) => part !== undefined);
    return { status, words, since, parts, text: parts.join(" · ") };
  });
  return (
    <button type="button" onClick={onClick} className={`${CELL_BUTTON} gap-1.5`}>
      {lines.map(({ status, words, since, parts, text }) => (
        <span key={text} className={inkOf(status)}>
          {parts.map((part, i) => (
            <Fragment key={part}>
              {i > 0 && " "}
              <span
                className={`whitespace-nowrap ${part === words && status.status === "open" ? "font-medium" : ""} ${part === since ? "text-muted-foreground" : ""}`}
              >
                {part === words && <KindMarker status={status} />}
                {part}
                {i < parts.length - 1 && " ·"}
              </span>
            </Fragment>
          ))}
        </span>
      ))}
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

const breadthOf = (status: WatchedRelationshipStatus) => (status.status === "open" ? status.breadth : null);

/** One part per Indicator the Region has, filled for each that points the same way: filled against outlined, so it reads without colour. */
function BreadthLevel({ breadth }: { breadth: Breadth }) {
  return (
    <span role="img" aria-label={breadthWords(breadth)} className="my-1 flex gap-0.5">
      {Array.from({ length: breadth.outOf }, (_, i) => (
        <span
          key={i}
          className={`h-2 w-4 rounded-full border ${i < breadth.pointing ? "border-foreground bg-foreground" : "border-muted-foreground"}`}
        />
      ))}
    </span>
  );
}

function FullWords({ status }: { status: WatchedRelationshipStatus }) {
  const { words, since } = statusWords(status);
  const breadth = breadthOf(status);
  return (
    <>
      <span className={status.status === "open" ? "font-medium" : undefined}>
        <KindMarker status={status} />
        {words}
      </span>
      {breadth && <BreadthLevel breadth={breadth} />}
      {since && <span className="text-muted-foreground"> {since}</span>}
    </>
  );
}
