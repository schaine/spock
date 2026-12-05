// The test database the browser tests read (seam approved by the Owner in
// spec #71): Supabase's local database, started with `supabase start`,
// loaded once with a few known values before the tests run. Tests only read
// it, so the computer and phone tests can run side by side.
import postgres from "postgres";

const setting = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: start the test database first (see README.md, "Running the tests").`);
  }
  return value;
};

/** The day the browser believes it is in every test. */
export const TODAY = "2026-12-05T10:00:00Z";

/** The unemployment rate's main Series in each Region, as the Publisher names it. */
const UNEMPLOYMENT_SERIES = {
  US: { publisher_series_code: "UNRATE", geo: null },
  FR: { publisher_series_code: "une_rt_m", geo: "FR" },
  EU: { publisher_series_code: "une_rt_m", geo: "EU27_2020" },
} as const;

/** A plausible monthly path, from January 2014, ending on the values the tests name. */
function monthlyValues(region: keyof typeof UNEMPLOYMENT_SERIES, last: string): Map<string, number> {
  const base = { US: 4.5, FR: 8.0, EU: 7.0 }[region];
  const values = new Map<string, number>();
  for (let month = new Date("2014-01-01T00:00:00Z"); month.toISOString() <= last; month.setUTCMonth(month.getUTCMonth() + 1)) {
    const i = values.size;
    values.set(month.toISOString().slice(0, 10), Math.round((base + 0.6 * Math.sin(i / 9)) * 10) / 10);
  }
  return values;
}

export const SAVED_VALUES = {
  // Latest October 2026; a year before, 4.1.
  US: (() => {
    const v = monthlyValues("US", "2026-10-01");
    v.set("2020-04-01", 14.8);
    v.set("2025-10-01", 4.1);
    v.set("2026-10-01", 4.4);
    return v;
  })(),
  // Latest September 2026; a year before, 7.6. Mid-2019 is missing.
  FR: (() => {
    const v = monthlyValues("FR", "2026-09-01");
    v.delete("2019-06-01");
    v.delete("2019-07-01");
    v.set("2025-09-01", 7.6);
    v.set("2026-09-01", 7.7);
    return v;
  })(),
  // Latest September 2026; a year before, 6.0.
  EU: (() => {
    const v = monthlyValues("EU", "2026-09-01");
    v.set("2025-09-01", 6.0);
    v.set("2026-09-01", 5.9);
    return v;
  })(),
};

/** When Spock last checked each Series successfully: 23:30 in Paris. */
export const LAST_CHECKED = {
  US: "2026-11-30T22:30:00Z",
  FR: "2026-11-29T22:30:00Z",
  EU: "2026-11-30T22:30:00Z",
};

export default async function loadTestDatabase(): Promise<void> {
  const sql = postgres(setting("SUPABASE_DB_URL"), { onnotice: () => {} });
  try {
    for (const [region, { publisher_series_code, geo }] of Object.entries(UNEMPLOYMENT_SERIES)) {
      const [{ id }] = await sql<{ id: number }[]>`
        select id from public.series
        where indicator_number = 1 and region_code = ${region} and name is null
          and publisher_series_code = ${publisher_series_code}
          and (${geo}::text is null or publisher_options ->> 'geo' = ${geo})`;
      await sql`delete from public.series_values where series_id = ${id}`;
      await sql`delete from public.series_checks where series_id = ${id}`;
      const values = SAVED_VALUES[region as keyof typeof SAVED_VALUES];
      await sql`insert into public.series_values ${sql(
        [...values].map(([period, value]) => ({ series_id: id, period, value, is_new: false })),
      )}`;
      const checked = LAST_CHECKED[region as keyof typeof LAST_CHECKED];
      await sql`insert into public.series_checks (series_id, last_checked_at, last_success_at, last_new_value_at)
        values (${id}, ${checked}, ${checked}, ${checked})`;
    }
  } finally {
    await sql.end();
  }
}
