-- US unemployment expectations (Indicator 14) from the New York Fed's Survey
-- of Consumer Expectations (SCE) (ticket #31, spec #15, decision 22): the
-- mean probability that the US unemployment rate will be higher one year
-- from now.
--
-- Read at the New York Fed on 2026-12-10:
-- - The figures: the survey's chart data file, frbny-sce-data.xlsx, at
--   www.newyorkfed.org/medialibrary/interactives/sce/sce/downloads/data/,
--   downloaded with no key ("Chart Data" under Downloads on
--   www.newyorkfed.org/microeconomics/sce). Its sheet "Unemployment
--   Expectations" gives one value a month from June 2013, the survey's first
--   month, to November 2026, with no month missing. The New York Fed adds a
--   month each month, with its press release on the survey.
-- - The terms: the New York Fed's Terms of Use (section "Survey of Consumer
--   Expectations") and the file's own License sheet allow free reuse, with an
--   attribution and a disclaimer wherever the figures are shown. Their words
--   are in docs/research/starter-indicators.md, Indicator 14, for the Sources
--   page (issue #84).
--
-- The column's name is checked word for word: a renamed column holds another
-- figure, so it is a missed check until an agent looks at it, never a guess.
-- Decimals: the file gives about 15; the New York Fed's press releases write
-- one ("41.8 percent"). The survey is not seasonally adjusted.
-- No Break: the file's Notes sheet lists the survey's changes since 2013
-- (2016 revision of the uncertainty measures, 2022 revision of commodity
-- prices, 2025 to 2026 commodity respondents), none about this question.
update public.series set
  publisher_options = jsonb_build_object(
    'file', 'frbny-sce-data.xlsx',
    'sheet', 'Unemployment Expectations',
    'column', 'Mean probability that the U.S. unemployment rate will be higher one year from now'
  ),
  status = 'active',
  decimals = 1,
  usual_gap = interval '1 month'
where publisher_code = 'NY_FED' and publisher_series_code = 'SCE';
