// Every Eurostat Series of France and the European Union (ticket #21),
// tested as a whole: what a Visitor reads, and nightly runs fed with saved
// Eurostat answers.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  EUROSTAT_FULL_HISTORIES,
  eurostatAnswerName,
  night,
  owner,
  requestOptions,
  resetCollectedData,
  runNightAt,
  type SavedAnswer,
  visitor,
} from "./harness.ts";

/** Every Eurostat Series Spock follows, with the name of its saved answer (dataset, then options in alphabetical order). */
async function eurostatSeries() {
  const { data, error } = await visitor
    .from("series")
    .select("id, indicator_number, publisher_series_code, publisher_options, region_code, label, status, industry_code")
    .eq("publisher_code", "EUROSTAT")
    .neq("status", "retired")
    .order("id");
  if (error) throw error;
  return data.map((s) => ({
    ...s,
    answer: eurostatAnswerName(s.publisher_series_code, s.publisher_options as Record<string, string>),
  }));
}

/** Each Eurostat Series' Update log sentences, by the name of its saved answer. */
async function sentencesByAnswer() {
  const answers = new Map((await eurostatSeries()).map((s) => [s.id, s.answer]));
  // Break lines have their own tests (breaks_test.ts).
  const { data, error } = await visitor.from("update_log").select("sentence, series_id").is("details->break_id", null)
    .order("id");
  if (error) throw error;
  const lines: Record<string, string[]> = {};
  for (const line of data) {
    const answer = answers.get(line.series_id);
    if (answer) (lines[answer] ??= []).push(line.sentence);
  }
  return lines;
}

Deno.test("the first run loads every Eurostat Series' full history and writes one History loaded line for each", async () => {
  await resetCollectedData();

  await runNightAt(night("11-29"), { fred: {}, eurostat: EUROSTAT_FULL_HISTORIES });

  // First and last periods with a value in Eurostat's own answers of 2026-11-29.
  const history = (text: string) => [`History loaded: ${text}`];
  assertEquals(await sentencesByAnswer(), {
    "une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=PC_ACT": history("January 1983 to September 2026"),
    "une_rt_m.age=TOTAL.geo=EU27_2020.s_adj=SA.sex=T.unit=PC_ACT": history("January 2000 to September 2026"),
    "une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=THS_PER": history("January 1983 to September 2026"),
    "une_rt_m.age=TOTAL.geo=EU27_2020.s_adj=SA.sex=T.unit=THS_PER": history("January 2000 to September 2026"),
    "namq_10_pe.geo=FR.na_item=EMP_DC.s_adj=SA.unit=THS_PER": history("1980 Q1 to 2026 Q3"),
    "namq_10_pe.geo=EU27_2020.na_item=EMP_DC.s_adj=SCA.unit=THS_PER": history("1995 Q1 to 2026 Q3"),
    "jvs_q_r21.geo=FR.indic_em=JOBVAC.nace_r2_1=B-T.s_adj=NSA.sizeclas=TOTAL": history("2011 Q2 to 2026 Q3"),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=B-T.s_adj=SA.sizeclas=TOTAL": history("2011 Q2 to 2026 Q3"),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=B-T.s_adj=SA.sizeclas=TOTAL": history("2010 Q1 to 2026 Q3"),
    "une_rt_m.age=Y_LT25.geo=FR.s_adj=SA.sex=T.unit=PC_ACT": history("January 1983 to September 2026"),
    "une_rt_m.age=Y_LT25.geo=EU27_2020.s_adj=SA.sex=T.unit=PC_ACT": history("January 2000 to September 2026"),
    "lfsa_egai2d.age=Y15-74.geo=FR.isco08=OC41.sex=T.unit=THS_PER": history("2011 to 2025"),
    "lfsa_egai2d.age=Y15-74.geo=EU27_2020.isco08=OC41.sex=T.unit=THS_PER": history("2011 to 2025"),
    "lfsa_egai2d.age=Y15-74.geo=FR.isco08=OC42.sex=T.unit=THS_PER": history("2011 to 2025"),
    "lfsa_egai2d.age=Y15-74.geo=EU27_2020.isco08=OC42.sex=T.unit=THS_PER": history("2011 to 2025"),
    "lfsa_egai2d.age=Y15-74.geo=FR.isco08=OC25.sex=T.unit=THS_PER": history("2011 to 2025"),
    "lfsa_egai2d.age=Y15-74.geo=EU27_2020.isco08=OC25.sex=T.unit=THS_PER": history("2011 to 2025"),
    "namq_10_a10_e.geo=FR.na_item=EMP_DC.nace_r2=J.s_adj=SA.unit=THS_PER": history("1980 Q1 to 2026 Q2"),
    "namq_10_a10_e.geo=EU27_2020.na_item=EMP_DC.nace_r2=J.s_adj=SCA.unit=THS_PER": history("1995 Q1 to 2026 Q2"),
    "namq_10_a10_e.geo=FR.na_item=EMP_DC.nace_r2=M_N.s_adj=SA.unit=THS_PER": history("1980 Q1 to 2026 Q2"),
    "namq_10_a10_e.geo=EU27_2020.na_item=EMP_DC.nace_r2=M_N.s_adj=SCA.unit=THS_PER": history("1995 Q1 to 2026 Q2"),
    "namq_10_lp_ulc.geo=FR.na_item=RLPR_HW.s_adj=SCA.unit=I20": history("1980 Q1 to 2026 Q2"),
    "namq_10_lp_ulc.geo=EU27_2020.na_item=RLPR_HW.s_adj=SCA.unit=I20": history("1995 Q1 to 2026 Q2"),
    "ilc_di12.age=TOTAL.geo=FR.statinfo=GINI_HND": history("2004 to 2025"),
    "ilc_di12.age=TOTAL.geo=EU27_2020.statinfo=GINI_HND": history("2010 to 2025"),
    "nasq_10_ki.geo=FR.na_item=B6G_R_HAB_2010.s_adj=SCA.sector=S14_S15.unit=PC": history("1980 Q1 to 2026 Q2"),
    "nasq_10_ki.geo=EU27_2020.na_item=B6G_R_HAB_2010.s_adj=SCA.sector=S14_S15.unit=PC": history("1999 Q1 to 2026 Q2"),
    "namq_10_gdp.geo=FR.na_item=P31_S14.s_adj=SCA.unit=CLV20_MEUR": history("1980 Q1 to 2026 Q3"),
    "namq_10_gdp.geo=EU27_2020.na_item=P31_S14.s_adj=SCA.unit=CLV20_MEUR": history("1995 Q1 to 2026 Q2"),
    "nasq_10_ki.geo=FR.na_item=SRG_S14_S15.s_adj=SCA.sector=S14_S15.unit=PC": history("1980 Q1 to 2026 Q2"),
    "nasq_10_ki.geo=EU27_2020.na_item=SRG_S14_S15.s_adj=SCA.sector=S14_S15.unit=PC": history("1999 Q1 to 2026 Q2"),
    "ei_bsco_m.geo=FR.indic=BS-CSMCI.s_adj=SA.unit=BAL": history("January 1985 to November 2026"),
    "ei_bsco_m.geo=EU27_2020.indic=BS-CSMCI.s_adj=SA.unit=BAL": history("January 1985 to November 2026"),
    "ei_bsco_m.geo=FR.indic=BS-UE-NY.s_adj=SA.unit=BAL": history("January 1985 to November 2026"),
    "ei_bsco_m.geo=EU27_2020.indic=BS-UE-NY.s_adj=SA.unit=BAL": history("January 1985 to November 2026"),
    "sts_rb_q.geo=FR.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_q.geo=EU27_2020.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_m.geo=FR.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history("January 2015 to September 2026"),
    "sts_rb_m.geo=EU27_2020.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history(
      "January 2015 to August 2026",
    ),
    "sts_rb_q.geo=FR.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_q.geo=EU27_2020.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_m.geo=FR.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history("January 2015 to September 2026"),
    "sts_rb_m.geo=EU27_2020.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": history(
      "January 2015 to September 2026",
    ),
    "ilc_mdes08.geo=FR.hhcomp=TOTAL.rskpovth=TOTAL.unit=PC": history("2004 to 2025"),
    "ilc_mdes08.geo=EU27_2020.hhcomp=TOTAL.rskpovth=TOTAL.unit=PC": history("2010 to 2025"),
    "namq_10_an6.asset10=N117G.geo=FR.s_adj=SCA.unit=CLV20_MEUR": history("1980 Q1 to 2026 Q3"),
    "namq_10_an6.asset10=N117G.geo=EU27_2020.s_adj=SCA.unit=CLV20_MEUR": history("1995 Q1 to 2026 Q2"),
    "nama_10_an6.asset10=N1132G.geo=FR.unit=CLV20_MEUR": history("1975 to 2025"),
    "nama_10_an6.asset10=N1132G.geo=EU27_2020.unit=CLV20_MEUR": history("1995 to 2025"),
    "isoc_eb_ai.geo=FR.indic_is=E_AI_TANY.nace_r2=C10-S951_X_K.size_emp=GE10.unit=PC_ENT": history("2021 to 2025"),
    "isoc_eb_ai.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=C10-S951_X_K.size_emp=GE10.unit=PC_ENT": history(
      "2021 to 2025",
    ),
    "namq_10_a10.geo=FR.na_item=B1G.nace_r2=J.s_adj=SCA.unit=CLV20_MEUR": history("1980 Q1 to 2026 Q3"),
    "namq_10_a10.geo=EU27_2020.na_item=B1G.nace_r2=J.s_adj=SCA.unit=CLV20_MEUR": history("1995 Q1 to 2026 Q2"),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=J.s_adj=NSA.sizeclas=TOTAL": history("2011 Q2 to 2026 Q3"),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=K.s_adj=NSA.sizeclas=TOTAL": history("2011 Q2 to 2026 Q3"),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=N_O.s_adj=NSA.sizeclas=TOTAL": history("2011 Q2 to 2026 Q3"),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=J.s_adj=NSA.sizeclas=TOTAL": history("2012 Q1 to 2026 Q3"),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=K.s_adj=NSA.sizeclas=TOTAL": history("2012 Q1 to 2026 Q3"),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=N_O.s_adj=NSA.sizeclas=TOTAL": history("2012 Q1 to 2026 Q3"),
    "sts_rb_q.geo=FR.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_q.geo=EU27_2020.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_m.geo=FR.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": history("January 2015 to September 2026"),
    "sts_rb_m.geo=EU27_2020.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": history("January 2015 to September 2026"),
    "sts_rb_q.geo=FR.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_q.geo=EU27_2020.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": history("2015 Q1 to 2026 Q3"),
    "sts_rb_m.geo=FR.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": history("January 2015 to September 2026"),
    "sts_rb_m.geo=EU27_2020.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": history("January 2015 to September 2026"),
    "isoc_eb_ain2.geo=FR.indic_is=E_AI_TANY.nace_r2=J.size_emp=GE10.unit=PC_ENT": history("2021 to 2025"),
    "isoc_eb_ain2.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=J.size_emp=GE10.unit=PC_ENT": history("2021 to 2025"),
    "isoc_eb_ain2.geo=FR.indic_is=E_AI_TANY.nace_r2=M.size_emp=GE10.unit=PC_ENT": history("2021 to 2025"),
    "isoc_eb_ain2.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=M.size_emp=GE10.unit=PC_ENT": history("2021 to 2025"),
    "isoc_eb_ain2.geo=FR.indic_is=E_AI_TANY.nace_r2=N.size_emp=GE10.unit=PC_ENT": history("2021 to 2025"),
    "isoc_eb_ain2.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=N.size_emp=GE10.unit=PC_ENT": history("2021 to 2025"),
    // Computed by Spock from four Eurostat figures: the quarters that have all four.
    "real_compensation_per_hour.geo=FR": history("1980 Q1 to 2026 Q2"),
    "real_compensation_per_hour.geo=EU27_2020": history("1995 Q1 to 2026 Q2"),
  });
  // France's unemployment rate: 525 months from January 1983 to September 2026, none missing.
  const unemployment = (await eurostatSeries())
    .find((s) => s.answer === "une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=PC_ACT")!;
  const { count } = await visitor.from("series_values").select("*", { count: "exact", head: true })
    .eq("series_id", unemployment.id);
  assertEquals(count, 525);
});

Deno.test("the next night, each Eurostat Series' new value is stored with a line that names it, its period and unit", async () => {
  await resetCollectedData();
  const beforeLatestRelease: Record<string, SavedAnswer> = Object.fromEntries(
    Object.entries(EUROSTAT_FULL_HISTORIES).map(([name, file]) => [name, { withoutLatest: file }]),
  );
  await runNightAt(night("11-28"), { fred: {}, eurostat: beforeLatestRelease });

  await runNightAt(night("11-29"), { fred: {}, eurostat: EUROSTAT_FULL_HISTORIES });

  const newValues = Object.fromEntries(
    Object.entries(await sentencesByAnswer()).map(([name, lines]) => [name, lines.slice(1)]),
  );
  // Latest values of Eurostat's own answers, with the decimals Eurostat writes.
  const line = (text: string) => [`New value from Eurostat: ${text}`];
  assertEquals(newValues, {
    "une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=PC_ACT": line("Unemployment rate, France, September 2026: 8.5%"),
    "une_rt_m.age=TOTAL.geo=EU27_2020.s_adj=SA.sex=T.unit=PC_ACT": line(
      "Unemployment rate, European Union, September 2026: 6.2%",
    ),
    "une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=THS_PER": line(
      "Unemployment rate (number of unemployed people), France, September 2026: 2732 thousand people",
    ),
    "une_rt_m.age=TOTAL.geo=EU27_2020.s_adj=SA.sex=T.unit=THS_PER": line(
      "Unemployment rate (number of unemployed people), European Union, September 2026: 13773 thousand people",
    ),
    "namq_10_pe.geo=FR.na_item=EMP_DC.s_adj=SA.unit=THS_PER": line(
      "Total employment, France, 2026 Q3: 30644.00 thousand people",
    ),
    "namq_10_pe.geo=EU27_2020.na_item=EMP_DC.s_adj=SCA.unit=THS_PER": line(
      "Total employment, European Union, 2026 Q3: 221447.94 thousand people",
    ),
    "jvs_q_r21.geo=FR.indic_em=JOBVAC.nace_r2_1=B-T.s_adj=NSA.sizeclas=TOTAL": line(
      "Job openings (number of job openings), France, 2026 Q3: 449213 job vacancies",
    ),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=B-T.s_adj=SA.sizeclas=TOTAL": line("Job openings, France, 2026 Q3: 2.4%"),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=B-T.s_adj=SA.sizeclas=TOTAL": line(
      "Job openings, European Union, 2026 Q3: 1.9%",
    ),
    "une_rt_m.age=Y_LT25.geo=FR.s_adj=SA.sex=T.unit=PC_ACT": line(
      "Youth unemployment rate, France, September 2026: 21.9%",
    ),
    "une_rt_m.age=Y_LT25.geo=EU27_2020.s_adj=SA.sex=T.unit=PC_ACT": line(
      "Youth unemployment rate, European Union, September 2026: 15.5%",
    ),
    "lfsa_egai2d.age=Y15-74.geo=FR.isco08=OC41.sex=T.unit=THS_PER": line(
      "Employment in AI-exposed occupations (general and keyboard clerks), France, 2025: 954.7 thousand people",
    ),
    "lfsa_egai2d.age=Y15-74.geo=EU27_2020.isco08=OC41.sex=T.unit=THS_PER": line(
      "Employment in AI-exposed occupations (general and keyboard clerks), European Union, 2025: 8151.5 thousand people",
    ),
    "lfsa_egai2d.age=Y15-74.geo=FR.isco08=OC42.sex=T.unit=THS_PER": line(
      "Employment in AI-exposed occupations (customer services clerks), France, 2025: 350.8 thousand people",
    ),
    "lfsa_egai2d.age=Y15-74.geo=EU27_2020.isco08=OC42.sex=T.unit=THS_PER": line(
      "Employment in AI-exposed occupations (customer services clerks), European Union, 2025: 3606.1 thousand people",
    ),
    "lfsa_egai2d.age=Y15-74.geo=FR.isco08=OC25.sex=T.unit=THS_PER": line(
      "Employment in AI-exposed occupations (ICT professionals), France, 2025: 892.8 thousand people",
    ),
    "lfsa_egai2d.age=Y15-74.geo=EU27_2020.isco08=OC25.sex=T.unit=THS_PER": line(
      "Employment in AI-exposed occupations (ICT professionals), European Union, 2025: 5484.6 thousand people",
    ),
    "namq_10_a10_e.geo=FR.na_item=EMP_DC.nace_r2=J.s_adj=SA.unit=THS_PER": line(
      "Employment in the information and professional-services industries (information and communication), France, 2026 Q2: 1138.30 thousand people",
    ),
    "namq_10_a10_e.geo=EU27_2020.na_item=EMP_DC.nace_r2=J.s_adj=SCA.unit=THS_PER": line(
      "Employment in the information and professional-services industries (information and communication), European Union, 2026 Q2: 7541.88 thousand people",
    ),
    "namq_10_a10_e.geo=FR.na_item=EMP_DC.nace_r2=M_N.s_adj=SA.unit=THS_PER": line(
      "Employment in the information and professional-services industries (professional, scientific, technical, administrative and support services), France, 2026 Q2: 4863.70 thousand people",
    ),
    "namq_10_a10_e.geo=EU27_2020.na_item=EMP_DC.nace_r2=M_N.s_adj=SCA.unit=THS_PER": line(
      "Employment in the information and professional-services industries (professional, scientific, technical, administrative and support services), European Union, 2026 Q2: 28977.71 thousand people",
    ),
    "namq_10_lp_ulc.geo=FR.na_item=RLPR_HW.s_adj=SCA.unit=I20": line(
      "Labour productivity per hour, France, 2026 Q2: 98.813 index (2020 = 100)",
    ),
    "namq_10_lp_ulc.geo=EU27_2020.na_item=RLPR_HW.s_adj=SCA.unit=I20": line(
      "Labour productivity per hour, European Union, 2026 Q2: 102.629 index (2020 = 100)",
    ),
    "ilc_di12.age=TOTAL.geo=FR.statinfo=GINI_HND": line(
      "Income inequality, France, 2025: 30.4 Gini coefficient (0 to 100)",
    ),
    "ilc_di12.age=TOTAL.geo=EU27_2020.statinfo=GINI_HND": line(
      "Income inequality, European Union, 2025: 29.2 Gini coefficient (0 to 100)",
    ),
    "nasq_10_ki.geo=FR.na_item=B6G_R_HAB_2010.s_adj=SCA.sector=S14_S15.unit=PC": line(
      "Real household disposable income, France, 2026 Q2: 108.72 index (2010 = 100), per person",
    ),
    "nasq_10_ki.geo=EU27_2020.na_item=B6G_R_HAB_2010.s_adj=SCA.sector=S14_S15.unit=PC": line(
      "Real household disposable income, European Union, 2026 Q2: 117.35 index (2010 = 100), per person",
    ),
    "namq_10_gdp.geo=FR.na_item=P31_S14.s_adj=SCA.unit=CLV20_MEUR": line(
      "Real household consumption, France, 2026 Q3: 331473.2 million euros at 2020 prices",
    ),
    "namq_10_gdp.geo=EU27_2020.na_item=P31_S14.s_adj=SCA.unit=CLV20_MEUR": line(
      "Real household consumption, European Union, 2026 Q2: 1989647.5 million euros at 2020 prices",
    ),
    "nasq_10_ki.geo=FR.na_item=SRG_S14_S15.s_adj=SCA.sector=S14_S15.unit=PC": line(
      "Household saving rate, France, 2026 Q2: 16.85%",
    ),
    "nasq_10_ki.geo=EU27_2020.na_item=SRG_S14_S15.s_adj=SCA.sector=S14_S15.unit=PC": line(
      "Household saving rate, European Union, 2026 Q2: 13.87%",
    ),
    "ei_bsco_m.geo=FR.indic=BS-CSMCI.s_adj=SA.unit=BAL": line(
      "Consumer confidence and unemployment fears (confidence), France, November 2026: -20.2 balance of answers",
    ),
    "ei_bsco_m.geo=EU27_2020.indic=BS-CSMCI.s_adj=SA.unit=BAL": line(
      "Consumer confidence and unemployment fears (confidence), European Union, November 2026: -16.5 balance of answers",
    ),
    "ei_bsco_m.geo=FR.indic=BS-UE-NY.s_adj=SA.unit=BAL": line(
      "Consumer confidence and unemployment fears (unemployment expectations), France, November 2026: 35.4 balance of answers",
    ),
    "ei_bsco_m.geo=EU27_2020.indic=BS-UE-NY.s_adj=SA.unit=BAL": line(
      "Consumer confidence and unemployment fears (unemployment expectations), European Union, November 2026: 25.8 balance of answers",
    ),
    "sts_rb_q.geo=FR.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "Business failures (quarterly), France, 2026 Q3: 263.9 index (2021 = 100)",
    ),
    "sts_rb_q.geo=EU27_2020.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "Business failures (quarterly), European Union, 2026 Q3: 193.7 index (2021 = 100)",
    ),
    "sts_rb_m.geo=FR.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "Business failures (monthly), France, September 2026: 272.0 index (2021 = 100)",
    ),
    "sts_rb_m.geo=EU27_2020.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "Business failures (monthly), European Union, August 2026: 175.6 index (2021 = 100)",
    ),
    "sts_rb_q.geo=FR.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "New business creations (quarterly), France, 2026 Q3: 132.7 index (2021 = 100)",
    ),
    "sts_rb_q.geo=EU27_2020.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "New business creations (quarterly), European Union, 2026 Q3: 114.1 index (2021 = 100)",
    ),
    "sts_rb_m.geo=FR.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "New business creations (monthly), France, September 2026: 138.7 index (2021 = 100)",
    ),
    "sts_rb_m.geo=EU27_2020.indic_bt=REG.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21": line(
      "New business creations (monthly), European Union, September 2026: 120.3 index (2021 = 100)",
    ),
    "ilc_mdes08.geo=FR.hhcomp=TOTAL.rskpovth=TOTAL.unit=PC": line(
      "Household loan arrears, France, 2025: 2.1 percent of the population",
    ),
    "ilc_mdes08.geo=EU27_2020.hhcomp=TOTAL.rskpovth=TOTAL.unit=PC": line(
      "Household loan arrears, European Union, 2025: 2.8 percent of the population",
    ),
    "namq_10_an6.asset10=N117G.geo=FR.s_adj=SCA.unit=CLV20_MEUR": line(
      "Business investment in IT equipment and software (intellectual property products), France, 2026 Q3: 37001.2 million euros at 2020 prices",
    ),
    "namq_10_an6.asset10=N117G.geo=EU27_2020.s_adj=SCA.unit=CLV20_MEUR": line(
      "Business investment in IT equipment and software (intellectual property products), European Union, 2026 Q2: 183955.2 million euros at 2020 prices",
    ),
    "nama_10_an6.asset10=N1132G.geo=FR.unit=CLV20_MEUR": line(
      "Business investment in IT equipment and software (ICT equipment), France, 2025: 13218.5 million euros at 2020 prices",
    ),
    "nama_10_an6.asset10=N1132G.geo=EU27_2020.unit=CLV20_MEUR": line(
      "Business investment in IT equipment and software (ICT equipment), European Union, 2025: 127507.2 million euros at 2020 prices",
    ),
    "isoc_eb_ai.geo=FR.indic_is=E_AI_TANY.nace_r2=C10-S951_X_K.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI, France, 2025: 18.16 percent of firms",
    ),
    "isoc_eb_ai.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=C10-S951_X_K.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI, European Union, 2025: 19.95 percent of firms",
    ),
    "namq_10_a10.geo=FR.na_item=B1G.nace_r2=J.s_adj=SCA.unit=CLV20_MEUR": line(
      "Output of the information and communication industry, France, 2026 Q3: 38572.8 million euros at 2020 prices",
    ),
    "namq_10_a10.geo=EU27_2020.na_item=B1G.nace_r2=J.s_adj=SCA.unit=CLV20_MEUR": line(
      "Output of the information and communication industry, European Union, 2026 Q2: 225382.9 million euros at 2020 prices",
    ),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=J.s_adj=NSA.sizeclas=TOTAL": line(
      "Job openings (publishing, broadcasting and content), France, 2026 Q3: 1.6%",
    ),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=K.s_adj=NSA.sizeclas=TOTAL": line(
      "Job openings (telecoms, IT and information services), France, 2026 Q3: 2.5%",
    ),
    "jvs_q_r21.geo=FR.indic_em=JVR.nace_r2_1=N_O.s_adj=NSA.sizeclas=TOTAL": line(
      "Job openings (professional, scientific, technical, administrative and support services), France, 2026 Q3: 2.0%",
    ),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=J.s_adj=NSA.sizeclas=TOTAL": line(
      "Job openings (publishing, broadcasting and content), European Union, 2026 Q3: 1.2%",
    ),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=K.s_adj=NSA.sizeclas=TOTAL": line(
      "Job openings (telecoms, IT and information services), European Union, 2026 Q3: 2.3%",
    ),
    "jvs_q_r21.geo=EU27_2020.indic_em=JVR.nace_r2_1=N_O.s_adj=NSA.sizeclas=TOTAL": line(
      "Job openings (professional, scientific, technical, administrative and support services), European Union, 2026 Q3: 2.5%",
    ),
    "sts_rb_q.geo=FR.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": line(
      "Business failures (information and communication, quarterly), France, 2026 Q3: 240.7 index (2021 = 100)",
    ),
    "sts_rb_q.geo=EU27_2020.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": line(
      "Business failures (information and communication, quarterly), European Union, 2026 Q3: 219.7 index (2021 = 100)",
    ),
    "sts_rb_m.geo=FR.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": line(
      "Business failures (information and communication, monthly), France, September 2026: 274.8 index (2021 = 100)",
    ),
    "sts_rb_m.geo=EU27_2020.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21": line(
      "Business failures (information and communication, monthly), European Union, September 2026: 237.7 index (2021 = 100)",
    ),
    "sts_rb_q.geo=FR.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": line(
      "New business creations (information and communication, quarterly), France, 2026 Q3: 231.8 index (2021 = 100)",
    ),
    "sts_rb_q.geo=EU27_2020.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": line(
      "New business creations (information and communication, quarterly), European Union, 2026 Q3: 156.7 index (2021 = 100)",
    ),
    "sts_rb_m.geo=FR.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": line(
      "New business creations (information and communication, monthly), France, September 2026: 233.1 index (2021 = 100)",
    ),
    "sts_rb_m.geo=EU27_2020.indic_bt=REG.nace_r2=J.s_adj=SCA.unit=I21": line(
      "New business creations (information and communication, monthly), European Union, September 2026: 168.5 index (2021 = 100)",
    ),
    "isoc_eb_ain2.geo=FR.indic_is=E_AI_TANY.nace_r2=J.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI (information and communication), France, 2025: 58.98 percent of firms",
    ),
    "isoc_eb_ain2.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=J.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI (information and communication), European Union, 2025: 62.52 percent of firms",
    ),
    "isoc_eb_ain2.geo=FR.indic_is=E_AI_TANY.nace_r2=M.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI (professional, scientific and technical activities), France, 2025: 32.50 percent of firms",
    ),
    "isoc_eb_ain2.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=M.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI (professional, scientific and technical activities), European Union, 2025: 40.43 percent of firms",
    ),
    "isoc_eb_ain2.geo=FR.indic_is=E_AI_TANY.nace_r2=N.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI (administrative and support services), France, 2025: 19.32 percent of firms",
    ),
    "isoc_eb_ain2.geo=EU27_2020.indic_is=E_AI_TANY.nace_r2=N.size_emp=GE10.unit=PC_ENT": line(
      "Share of firms using AI (administrative and support services), European Union, 2025: 19.86 percent of firms",
    ),
    // Computed by Spock: see real_pay_per_hour_test.ts for the hand calculation.
    "real_compensation_per_hour.geo=FR": line(
      "Real compensation per hour (computed by Spock), France, 2026 Q2: 28.35 euros per hour at 2020 prices",
    ),
    "real_compensation_per_hour.geo=EU27_2020": line(
      "Real compensation per hour (computed by Spock), European Union, 2026 Q2: 20.73 euros per hour at 2020 prices",
    ),
  });
});

/** France's unemployment rate, the Eurostat Series the failure tests are about. */
const FRANCE_UNEMPLOYMENT = "une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=PC_ACT";

async function checkOf(answer: string) {
  const series = (await eurostatSeries()).find((s) => s.answer === answer)!;
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", series.id).single();
  if (error) throw error;
  const { count } = await visitor.from("series_values").select("*", { count: "exact", head: true })
    .eq("series_id", series.id);
  return { ...data, values: count };
}

Deno.test("Eurostat answering an error status is a failed check, with Eurostat's own explanation kept for the Owner", async () => {
  await resetCollectedData();

  await runNightAt(night("11-29"), {
    fred: {},
    eurostat: {
      [FRANCE_UNEMPLOYMENT]: {
        status: 400,
        body: '{ "error": [{"status": 400,"id": 150,"label": "INVALID_QUERY_DIMENSION: Dimension \\"AGE\\" ' +
          'is not defined"}]}',
      },
    },
  });

  const check = await checkOf(FRANCE_UNEMPLOYMENT);
  assertEquals([check.failure_reason, check.consecutive_failed_nights, check.values], ["Eurostat answered 400", 1, 0]);
  assert(check.last_error?.includes("INVALID_QUERY_DIMENSION"), `Not kept for the Owner: ${check.last_error}`);
});

Deno.test("Eurostat out of reach is a failed check that says so", async () => {
  await resetCollectedData();

  await runNightAt(night("11-29"), { fred: {}, eurostat: { [FRANCE_UNEMPLOYMENT]: "unreachable" } });

  assertEquals((await checkOf(FRANCE_UNEMPLOYMENT)).failure_reason, "Eurostat could not be reached");
});

Deno.test("a code Eurostat no longer knows is a failed check, not a quiet night without values", async () => {
  await resetCollectedData();

  // Eurostat answers "200 OK" with no Series at all for a code it does not know.
  await runNightAt(night("11-29"), {
    fred: {},
    eurostat: { [FRANCE_UNEMPLOYMENT]: "other/une_rt_m_geo_unknown.json" },
  });

  const check = await checkOf(FRANCE_UNEMPLOYMENT);
  assertEquals([check.failure_reason, check.values], ["Eurostat's answer had an unexpected shape", 0]);
  assert(check.last_error?.includes("0 geo"), `The Owner is not told which option: ${check.last_error}`);
});

Deno.test("an answer holding several Series is refused, so each night reads one small Series per request", async () => {
  await resetCollectedData();

  const { requests } = await runNightAt(night("11-29"), {
    fred: {},
    eurostat: { [FRANCE_UNEMPLOYMENT]: "other/une_rt_m_two_regions.json" },
  });

  const check = await checkOf(FRANCE_UNEMPLOYMENT);
  assertEquals([check.failure_reason, check.values], ["Eurostat's answer had an unexpected shape", 0]);
  assert(check.last_error?.includes("2 geo"), `The Owner is not told which option: ${check.last_error}`);
  // Every request names one value for each of its Series' options, never a whole dataset.
  const series = await eurostatSeries();
  const asked = requests.filter((r) => r.url.hostname === "ec.europa.eu");
  // One request per Series, and one per input of real pay per hour (four, in France and in the EU).
  assertEquals(asked.length, series.length - 2 + 2 * 4);
  for (const r of asked) {
    const options = requestOptions(r.url).map(([k]) => k);
    assertEquals(options.length, new Set(options).size, `A request asks for several values: ${r.url}`);
  }
});

Deno.test("every Eurostat Series is collected, real pay per hour included, which Spock computes from Eurostat's figures", async () => {
  const series = await eurostatSeries();

  assertEquals(series.filter((s) => s.status !== "active").map((s) => s.label), []);
  assertEquals(series.length, 75);
  assert(series.every((s) => s.region_code === "FR" || s.region_code === "EU"));
  assert(
    series.every((s) =>
      (s.publisher_options as Record<string, string>).geo === (
        s.region_code === "FR" ? "FR" : "EU27_2020"
      )
    ),
    "The European Union is the 27 member states (EU27_2020)",
  );
});

/** The industry each NACE code belongs to, by NACE version, as a Visitor reads it. */
async function naceCodes() {
  const { data, error } = await visitor.from("industry_nace_codes").select("industry_code, nace_version, nace_code");
  if (error) throw error;
  return new Map(data.map((c) => [`${c.nace_version} ${c.nace_code}`, c.industry_code]));
}

Deno.test("industries are matched explicitly between NACE 2 and 2.1, never by letter", async () => {
  const codes = await naceCodes();

  // In NACE 2.1, K is telecoms and IT, part of information and communication;
  // in NACE 2, K is finance, which Spock does not follow.
  assertEquals(codes.get("2.1 K"), "information_and_communication");
  assertEquals(codes.get("2 K"), undefined);
  assertEquals(codes.get("2 J"), "information_and_communication");
  assertEquals(codes.get("2.1 J"), "information_and_communication");
  // Professional and support services: M and N in NACE 2, N and O in 2.1.
  assertEquals(codes.get("2 M_N"), "professional_and_support_services");
  assertEquals(codes.get("2.1 N_O"), "professional_and_support_services");
  assertEquals(codes.get("2.1 M"), undefined, "In NACE 2.1, M is real estate");
});

Deno.test("each industry Series takes its NACE code from the mapping of its own NACE version", async () => {
  const codes = await naceCodes();
  const series = await eurostatSeries();

  const byIndustry: Record<string, Set<number>> = {};
  let count = 0;
  for (const s of series.filter((s) => s.industry_code !== null)) {
    const options = s.publisher_options as Record<string, string>;
    // Eurostat names the option after the version: nace_r2 (2), nace_r2_1 (2.1).
    const nace = options.nace_r2_1 !== undefined ? `2.1 ${options.nace_r2_1}` : `2 ${options.nace_r2}`;
    assertEquals(codes.get(nace), s.industry_code, `${s.label} is NACE ${nace}`);
    (byIndustry[s.industry_code] ??= new Set()).add(s.indicator_number);
    count++;
  }
  // The breakdowns the Owner chose on 2026-11-29: the two industry groups of
  // Indicator 6, wherever Eurostat gives them: job openings (3), failures
  // (15), creations (16) and firms using AI (22); 6 and 24 are industry
  // figures themselves.
  const sorted = (numbers: Set<number>) => [...numbers].sort((a, b) => a - b);
  assertEquals(sorted(byIndustry.information_and_communication), [3, 6, 15, 16, 22, 24]);
  assertEquals(sorted(byIndustry.professional_and_support_services), [3, 6, 22]);
  assertEquals(count, 26);
});
