/** A date as the Owner reads it, in Paris time: "24 November 2026". Takes a moment, or a day such as "2026-11-24". */
export function parisDate(isoMoment: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", dateStyle: "long" }).format(
    new Date(isoMoment),
  );
}
