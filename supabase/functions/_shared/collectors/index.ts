import { amecoCollector } from "./ameco.ts";
import { censusCollector } from "./census.ts";
import type { Collector } from "./collector.ts";
import { ecbCollector } from "./ecb.ts";
import { eurostatCollector } from "./eurostat.ts";
import { fredCollector } from "./fred.ts";
import { secCollector } from "./sec.ts";

/** The collector of each Publisher, by the Publisher's code in the database. */
export const collectors: Record<string, Collector> = {
  FRED: fredCollector,
  EUROSTAT: eurostatCollector,
  ECB: ecbCollector,
  SEC: secCollector,
  AMECO: amecoCollector,
  CENSUS: censusCollector,
};
