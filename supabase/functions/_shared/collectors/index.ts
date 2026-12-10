import { amecoCollector } from "./ameco.ts";
import { blsCollector } from "./bls.ts";
import { censusCollector } from "./census.ts";
import type { Collector } from "./collector.ts";
import { ecbCollector } from "./ecb.ts";
import { eurostatCollector } from "./eurostat.ts";
import { fredCollector } from "./fred.ts";
import { nyFedCollector } from "./ny_fed.ts";
import { secCollector } from "./sec.ts";
import { usCourtsCollector } from "./us_courts.ts";

/** The collector of each Publisher, by the Publisher's code in the database. */
export const collectors: Record<string, Collector> = {
  FRED: fredCollector,
  EUROSTAT: eurostatCollector,
  ECB: ecbCollector,
  SEC: secCollector,
  AMECO: amecoCollector,
  CENSUS: censusCollector,
  US_COURTS: usCourtsCollector,
  BLS: blsCollector,
  NY_FED: nyFedCollector,
};
