// Job openings (Indicator 3) as a rate in every Region, so the three are on
// the Same scale (ticket #214, ADR 0008), while W5 keeps the counts. Tested
// as a whole: what a Visitor reads, and nightly runs fed with saved answers.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  EUROSTAT_FULL_HISTORIES,
  FRED_FULL_HISTORIES,
  night,
  owner,
  resetCollectedData,
  runNightAt,
  visitor,
} from "./harness.ts";

const EVERY_PUBLISHER = { fred: FRED_FULL_HISTORIES, eurostat: EUROSTAT_FULL_HISTORIES };

/** Indicator 3's Series with this status, as a Visitor reads them: "US, information: percent". */
async function jobOpenings(status: string, forWatchedRelationshipsOnly: boolean): Promise<string[]> {
  const { data, error } = await visitor.from("series").select("region_code, name, unit, seasonally_adjusted")
    .eq("indicator_number", 3).eq("status", status)
    .eq("for_watched_relationships_only", forWatchedRelationshipsOnly);
  if (error) throw error;
  return data.map((s) =>
    `${s.region_code}, ${s.name ?? "all industries"}: ${s.unit}${s.seasonally_adjusted ? ", adjusted" : ""}`
  ).sort();
}

const PUBLISHING = "publishing, broadcasting and content";
const TELECOMS = "telecoms, IT and information services";
const PROFESSIONAL = "professional, scientific, technical, administrative and support services";

Deno.test("job openings are shown as rates in every Region, the total adjusted and the industries not", async () => {
  assertEquals(
    await jobOpenings("active", false),
    [
      "US, all industries: percent, adjusted",
      "US, information: percent",
      ...["FR", "EU"].flatMap((region) => [
        `${region}, all industries: percent, adjusted`,
        ...[PUBLISHING, TELECOMS, PROFESSIONAL].map((industry) => `${region}, ${industry}: percent`),
      ]),
    ].sort(),
  );
  // The counts W5 divides by the number of unemployed people stay off the Data dashboard.
  assertEquals(await jobOpenings("active", true), [
    "FR, number of job openings: job vacancies",
    "US, number of job openings: thousand job openings, adjusted",
  ]);
});

Deno.test("Series Spock no longer follows are not collected, and the Update log keeps what it said of them", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  const { data: retired, error } = await visitor.from("series").select("id").eq("status", "retired");
  if (error) throw error;
  assertEquals(retired.length, 5);
  const { count } = await visitor.from("series_values").select("*", { count: "exact", head: true })
    .in("series_id", retired.map((s) => s.id));
  assertEquals(count, 0);
});

Deno.test("Unusual values of job openings are judged on the rates shown, in points", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  const { data, error } = await visitor.from("openings").select("region_code, opened_period, direction, sentence")
    .eq("kind", "unusual_value").eq("indicator_number", 3).order("opened_period");
  if (error) throw error;
  assert(
    data.every((o) => o.sentence.startsWith("Job openings, ") && o.sentence.includes(" points over the year to ")),
  );
  assertEquals(new Set(data.map((o) => o.region_code)), new Set(["US", "FR", "EU"]));
});

Deno.test("until the Series now judged has values, the Unusual values recorded before are left as they are", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);
  const recorded = async () => {
    const { data, error } = await visitor.from("openings").select("opened_period, no_longer_met_mark")
      .eq("kind", "unusual_value").eq("indicator_number", 3).eq("region_code", "US").order("opened_period");
    if (error) throw error;
    return data;
  };
  const before = await recorded();
  assert(before.length > 0);

  // As on the night an Indicator moves to a new Series whose Publisher cannot be reached: nothing stored yet.
  const { data: rate } = await visitor.from("series").select("id").eq("publisher_series_code", "JTSJOR").single();
  const { error } = await owner.from("series_values").delete().eq("series_id", rate!.id);
  if (error) throw error;
  await runNightAt(night("12-02"), { ...EVERY_PUBLISHER, fred: { JTSJOR: "unreachable" } });

  assertEquals(await recorded(), before);
});
