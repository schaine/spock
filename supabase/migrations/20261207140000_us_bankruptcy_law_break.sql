-- Business failures (Indicator 15) for the United States: a major Break for
-- the 2005 bankruptcy law (ticket #30, ADR 0006). Approved by the Owner on
-- 2026-12-07, after pull request #131 had added the Series. The Bankruptcy Abuse
-- Prevention and Consumer Protection Act (BAPCPA) came into force on
-- 17 October 2005: filers rushed to file before it, then filings fell to a
-- much lower level. US Courts counts the cases the same way before and
-- after, but the law changed which cases are filed, so values before and
-- after are not strictly comparable. Dated 2006 Q1, the first quarter
-- entirely under the new law. US Courts gives no measured effect, so the
-- label comes from the step at the Break: 12,798 business filings in 2005
-- Q4, 4,086 in 2006 Q1, a step of 8,712 against a usual move of 462 (the
-- median move from one quarter to the next, 2001 to 2026): major.
insert into public.breaks (series_id, period, importance, explanation)
select s.id, date '2006-01-01', 'major',
  'The bankruptcy law of 2005 (BAPCPA), in force from 17 October 2005, changed who may file and how; '
    || 'businesses rushed to file before it, then filings fell to a much lower level'
from public.series s
where s.publisher_code = 'US_COURTS' and s.publisher_series_code = 'F-2';
