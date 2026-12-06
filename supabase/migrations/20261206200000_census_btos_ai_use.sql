-- Share of firms using AI (Indicator 22) for the United States, from the
-- US Census Bureau's Business Trends and Outlook Survey (BTOS) (ticket #29,
-- spec #15).
--
-- The figures are the share of businesses answering "Yes" to the survey's
-- question on using AI in the last two weeks, nationally, in the files at
-- www.census.gov/hfp/btos/downloads/, downloaded with no key. Checked on
-- 2026-12-06:
-- - "AI Core Questions.xlsx", sheet "National Estimates": the original
--   question ("in producing goods or services"), every two weeks from the
--   cycle of 11 September 2023 to that of 22 September 2025. The Census
--   Bureau keeps it as an archive ("AI Core Questions (Original)").
-- - "National.xlsx", sheet "Response Estimates": the reworded question ("in
--   any of its business functions"), from the cycle of 17 November 2025.
--   The file now calls AI "Super Intelligence or SI (formerly referred to as
--   Artificial Intelligence or AI)". It is updated every two weeks, about
--   two and a half weeks after each cycle's collection starts.
-- No cycle ran from 6 October to 16 November 2025 (US federal shutdown), so
-- the Series has no value there.
--
-- Each value is dated by the first day of its cycle's collection, as the
-- Census Bureau numbers its cycles. The question is checked word for word: a
-- reworded question is another measure, so it is a missed check until an
-- agent looks at it, never a guess.
-- Decimals: the Census Bureau gives one. The estimates are not seasonally
-- adjusted.
update public.series set
  publisher_options = jsonb_build_object(
    'answer', 'Yes',
    'files', jsonb_build_array(
      jsonb_build_object(
        'file', 'AI Core Questions.xlsx',
        'sheet', 'National Estimates',
        'question', 'In the last two weeks, did this business use Artificial Intelligence (AI) in producing goods '
          || 'or services? (Examples of AI: machine learning, natural language processing, virtual agents, voice '
          || 'recognition, etc.)'
      ),
      jsonb_build_object(
        'file', 'National.xlsx',
        'sheet', 'Response Estimates',
        'question', 'In the last two weeks, did this business use Super Intelligence or SI (formerly referred to '
          || 'as Artificial Intelligence or AI) in any of its business functions? (Examples of SI use include: '
          || 'SI-powered data analysis; generative SI for marketing, product design, or coding; virtual SI agents '
          || 'for customer service; SI-powered forecasting or pricing; SI-driven computer vision for quality '
          || 'control, etc.)'
      )
    )
  ),
  status = 'active',
  decimals = 1,
  usual_gap = interval '14 days'
where publisher_code = 'CENSUS' and publisher_series_code = 'BTOS';

-- The Break of the rewording (ADR 0006). The Census Bureau notes a level
-- shift with the new wording but gives no measured effect, so the label
-- comes from the step at the Break: 10.0% on 22 September 2025, 17.3% on
-- 17 November 2025, a step of 7.3 points against a usual move of 0.3 point
-- (the median move from one cycle to the next): major. Source: the Census
-- Bureau's "BTOS AI Core Question Updates" (3 December 2025), in the same
-- downloads folder ("AI Question Wording Updates.pdf").
insert into public.breaks (series_id, period, importance, explanation)
select s.id, date '2025-11-17', 'major',
  'From this date, the survey asks whether a business used AI "in any of its business functions" instead of '
    || '"in producing goods or services"; more businesses answer yes, so the Census Bureau started a new series'
from public.series s
where s.publisher_code = 'CENSUS' and s.publisher_series_code = 'BTOS';
