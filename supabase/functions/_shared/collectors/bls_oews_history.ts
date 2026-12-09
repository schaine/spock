// Employment in the four AI-exposed occupations from 1999 to 2025, as BLS
// published it in its yearly national OEWS files (May of each year from 2003;
// one estimate a year before). BLS's data service gives only its latest year,
// and BLS's website refuses automated requests, so the past years were read
// once from the files the Owner downloaded (issue #139, ticket #32) and kept
// here. BLS does not revise past OEWS years.
//
// Source: BLS's national files `oes99nat.zip` to `oes02nat.zip` and
// `oesm03nat.zip` to `oesm25nat.zip` (https://www.bls.gov/oes/tables.htm);
// each figure is the `tot_emp` column of the occupation's row (all
// industries, the whole nation). The November 2003 and 2004 files are not
// used: the Series follow May. The May 2025 figures equal those of BLS's data
// service.
//
// Each Series follows BLS's own occupation code through its classification
// changes (the Breaks of the Series). Software developers are, in BLS's codes:
// 15-1031 + 15-1032 (computer software engineers, applications and systems
// software) to 2009; 15-1132 + 15-1133 (software developers, applications and
// systems software) from 2010 to 2018; 15-1256 (software developers and
// software quality assurance analysts and testers) in 2019 and 2020; 15-1252
// from 2021. 1997 and 1998 are left out: BLS's older occupation list has none
// of the four occupations.

/** Total employment by year, by the Series' occupation code (`soc` in its options). */
export const OEWS_HISTORY: Record<string, Record<number, number>> = {
  "43-0000": {
    1999: 22562480,
    2000: 22936140,
    2001: 22798590,
    2002: 22754570,
    2003: 22678010,
    2004: 22649080,
    2005: 22784330,
    2006: 23077190,
    2007: 23270810,
    2008: 23231750,
    2009: 22336450,
    2010: 21503800,
    2011: 21384330,
    2012: 21355350,
    2013: 21442800,
    2014: 21638470,
    2015: 21846420,
    2016: 22026080,
    2017: 21965480,
    2018: 21828990,
    2019: 19528250,
    2020: 18548360,
    2021: 18299380,
    2022: 18674770,
    2023: 18533450,
    2024: 18218070,
    2025: 17753430,
  },
  "43-4051": {
    1999: 1789620,
    2000: 1907890,
    2001: 1875370,
    2002: 1854750,
    2003: 1902850,
    2004: 2021350,
    2005: 2067700,
    2006: 2147770,
    2007: 2193430,
    2008: 2233270,
    2009: 2195860,
    2010: 2146120,
    2011: 2212820,
    2012: 2299750,
    2013: 2389580,
    2014: 2511130,
    2015: 2595990,
    2016: 2707040,
    2017: 2767790,
    2018: 2871400,
    2019: 2919230,
    2020: 2833250,
    2021: 2787070,
    2022: 2879840,
    2023: 2858710,
    2024: 2725930,
    2025: 2595750,
  },
  "27-3091": {
    1999: 13640,
    2000: 16780,
    2001: 18900,
    2002: 18600,
    2003: 21910,
    2004: 25410,
    2005: 29240,
    2006: 30910,
    2007: 33680,
    2008: 36610,
    2009: 40000,
    2010: 44200,
    2011: 47950,
    2012: 50320,
    2013: 49060,
    2014: 49460,
    2015: 49650,
    2016: 51350,
    2017: 53150,
    2018: 57140,
    2019: 58870,
    2020: 56920,
    2021: 52170,
    2022: 52160,
    2023: 51560,
    2024: 53360,
    2025: 52060,
  },
  "15-1252": {
    1999: 496630,
    2000: 639250,
    2001: 623210,
    2002: 611800,
    2003: 677900,
    2004: 743910,
    2005: 776700,
    2006: 801580,
    2007: 844950,
    2008: 875990,
    2009: 880700,
    2010: 878200,
    2011: 926930,
    2012: 978040,
    2013: 1017340,
    2014: 1068870,
    2015: 1138480,
    2016: 1203820,
    2017: 1243820,
    2018: 1308490,
    2019: 1406870,
    2020: 1476800,
    2021: 1364180,
    2022: 1534790,
    2023: 1656880,
    2024: 1654440,
    2025: 1687890,
  },
};
