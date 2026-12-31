// The title row that opens each Insights dashboard section (design-system/components/SectionHeader):
// its number, its question and its fixed one-line summary.
export function SectionHeader({ id, number, question, summary }: { id: string; number: number; question: string; summary: string }) {
  return (
    <header className="grid grid-cols-[64px_1fr] items-baseline gap-6 border-t border-hairline pt-7 max-[900px]:grid-cols-1 max-[900px]:gap-3">
      <p className="text-label-1 text-muted-foreground">{String(number).padStart(2, "0")}</p>
      <div className="flex flex-col gap-3">
        <h2 id={id} className="font-display text-heading-2">
          {question}
        </h2>
        <p className="max-w-160 text-body text-muted-foreground">{summary}</p>
      </div>
    </header>
  );
}
